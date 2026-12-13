-- ============================================================================
-- ENTRIX PBD: Stored Functions, Stored Procedures, Triggers, Events, Views
-- Kompatibel dengan MariaDB 10.4+ / MySQL 8+
-- ============================================================================

DELIMITER $$

DROP FUNCTION IF EXISTS fn_valid_phone_id$$
CREATE FUNCTION fn_valid_phone_id(p_phone VARCHAR(40))
RETURNS VARCHAR(25)
DETERMINISTIC
BEGIN
  DECLARE v_clean VARCHAR(40);
  SET v_clean = REGEXP_REPLACE(IFNULL(p_phone, ''), '[^0-9]', '');
  IF LEFT(v_clean, 1) = '0' THEN
    SET v_clean = CONCAT('62', SUBSTRING(v_clean, 2));
  ELSEIF LEFT(v_clean, 1) = '8' THEN
    SET v_clean = CONCAT('62', v_clean);
  END IF;
  RETURN LEFT(v_clean, 25);
END$$

DROP FUNCTION IF EXISTS fn_promo_discount$$
CREATE FUNCTION fn_promo_discount(
  p_subtotal DECIMAL(14,2),
  p_type VARCHAR(20),
  p_val DECIMAL(14,2)
)
RETURNS DECIMAL(14,2)
DETERMINISTIC
BEGIN
  DECLARE v_disc DECIMAL(14,2) DEFAULT 0;
  IF p_subtotal <= 0 OR p_val <= 0 THEN
    RETURN 0;
  END IF;
  IF p_type = 'percentage' THEN
    SET v_disc = ROUND(p_subtotal * (p_val / 100), 2);
  ELSE
    SET v_disc = p_val;
  END IF;
  IF v_disc > p_subtotal THEN
    SET v_disc = p_subtotal;
  END IF;
  RETURN v_disc;
END$$

DROP TRIGGER IF EXISTS trg_ticket_types_quota_guard$$
CREATE TRIGGER trg_ticket_types_quota_guard
BEFORE UPDATE ON ticket_types
FOR EACH ROW
BEGIN
  IF (NEW.reserved_count + NEW.sold_count) > NEW.quota THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Kuota tiket terlampaui: reserved_count + sold_count melebihi quota.';
  END IF;
END$$

DROP TRIGGER IF EXISTS trg_orders_period_lock$$
CREATE TRIGGER trg_orders_period_lock
BEFORE UPDATE ON orders
FOR EACH ROW
BEGIN
  DECLARE v_locked INT DEFAULT 0;
  IF OLD.period_month IS NOT NULL THEN
    SELECT COUNT(*) INTO v_locked
    FROM closed_periods
    WHERE period_month = OLD.period_month
      AND (tenant_id IS NULL OR tenant_id = OLD.tenant_id);
    IF v_locked > 0 THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Periode akuntansi sudah ditutup, perubahan transaksi ditolak.';
    END IF;
  END IF;
END$$

DROP TRIGGER IF EXISTS trg_orders_audit_update$$
CREATE TRIGGER trg_orders_audit_update
AFTER UPDATE ON orders
FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status THEN
    INSERT INTO audit_logs (
      actor_user_id, tenant_id, action, target_type, target_id,
      old_values_json, new_values_json, severity, created_at, updated_at
    ) VALUES (
      NEW.user_id, NEW.tenant_id, 'DB_TRIGGER_ORDER_STATUS', 'orders', CAST(NEW.id AS CHAR),
      CONCAT('{"status":"', OLD.status, '"}'),
      CONCAT('{"status":"', NEW.status, '"}'),
      'info', NOW(), NOW()
    );
  END IF;
END$$

DROP PROCEDURE IF EXISTS sp_reserve_ticket_stock$$
CREATE PROCEDURE sp_reserve_ticket_stock(
  IN p_ticket_type_id INT UNSIGNED,
  IN p_order_id INT UNSIGNED,
  IN p_qty INT UNSIGNED,
  OUT p_code VARCHAR(30),
  OUT p_message VARCHAR(255)
)
BEGIN
  DECLARE v_tenant_id INT UNSIGNED;
  DECLARE v_quota INT UNSIGNED;
  DECLARE v_reserved INT UNSIGNED;
  DECLARE v_sold INT UNSIGNED;
  DECLARE v_avail INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    SET p_code = 'ERR_SQL';
    SET p_message = 'Gagal menahan stok tiket secara atomik.';
  END;

  START TRANSACTION;
  SELECT tenant_id, quota, reserved_count, sold_count
    INTO v_tenant_id, v_quota, v_reserved, v_sold
  FROM ticket_types
  WHERE id = p_ticket_type_id
  FOR UPDATE;

  SET v_avail = CAST(v_quota AS SIGNED) - CAST(v_reserved AS SIGNED) - CAST(v_sold AS SIGNED);
  IF v_avail < CAST(p_qty AS SIGNED) THEN
    ROLLBACK;
    SET p_code = 'OUT_OF_STOCK';
    SET p_message = 'Stok tiket tidak mencukupi.';
  ELSE
    UPDATE ticket_types
    SET reserved_count = reserved_count + p_qty, updated_at = NOW()
    WHERE id = p_ticket_type_id;

    INSERT INTO stock_mutations (
      tenant_id, ticket_type_id, order_id, mutation_type, qty_change, balance_after, notes, created_at
    ) VALUES (
      v_tenant_id, p_ticket_type_id, p_order_id, 'reserve', -CAST(p_qty AS SIGNED),
      v_avail - CAST(p_qty AS SIGNED), 'Hold stok via sp_reserve_ticket_stock', NOW()
    );
    COMMIT;
    SET p_code = 'OK';
    SET p_message = 'Stok berhasil ditahan.';
  END IF;
END$$

DROP PROCEDURE IF EXISTS sp_release_expired_orders$$
CREATE PROCEDURE sp_release_expired_orders(OUT p_released_count INT)
BEGIN
  DECLARE v_done INT DEFAULT 0;
  DECLARE v_order_id INT UNSIGNED;
  DECLARE v_tenant_id INT UNSIGNED;
  DECLARE cur_expired CURSOR FOR
    SELECT id, tenant_id FROM orders
    WHERE status = 'pending_payment' AND expires_at <= NOW();
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;

  SET p_released_count = 0;
  OPEN cur_expired;
  read_loop: LOOP
    FETCH cur_expired INTO v_order_id, v_tenant_id;
    IF v_done = 1 THEN
      LEAVE read_loop;
    END IF;

    UPDATE ticket_types tt
    INNER JOIN order_items oi ON oi.ticket_type_id = tt.id
    SET tt.reserved_count = GREATEST(0, CAST(tt.reserved_count AS SIGNED) - CAST(oi.quantity AS SIGNED)),
        tt.updated_at = NOW()
    WHERE oi.order_id = v_order_id;

    UPDATE orders SET status = 'expired', updated_at = NOW() WHERE id = v_order_id;
    SET p_released_count = p_released_count + 1;
  END LOOP;
  CLOSE cur_expired;
END$$

DROP PROCEDURE IF EXISTS sp_anonymize_user_pii$$
CREATE PROCEDURE sp_anonymize_user_pii(
  IN p_user_id INT UNSIGNED,
  OUT p_status VARCHAR(30)
)
BEGIN
  UPDATE users
  SET name = CONCAT('Anonim-', p_user_id),
      email = CONCAT('deleted_', p_user_id, '@anon.entrix.local'),
      phone = NULL,
      encrypted_phone = NULL,
      google_id = NULL,
      status = 'suspended',
      updated_at = NOW()
  WHERE id = p_user_id;
  SET p_status = 'ANONYMIZED';
END$$

DELIMITER ;

DROP VIEW IF EXISTS v_daily_sales;
CREATE VIEW v_daily_sales AS
SELECT
  o.tenant_id,
  DATE(o.created_at) AS sale_date,
  COUNT(DISTINCT o.id) AS total_orders,
  COALESCE(SUM(o.total_amount), 0) AS total_revenue,
  COALESCE(SUM(oi.quantity), 0) AS tickets_sold
FROM orders o
LEFT JOIN order_items oi ON oi.order_id = o.id
WHERE o.status = 'paid'
GROUP BY o.tenant_id, DATE(o.created_at);

DROP VIEW IF EXISTS v_popular_events;
CREATE VIEW v_popular_events AS
SELECT
  e.id AS event_id,
  e.tenant_id,
  e.title,
  e.status,
  COALESCE(SUM(tt.sold_count), 0) AS total_sold,
  COALESCE(SUM(tt.quota), 0) AS total_quota
FROM events e
LEFT JOIN ticket_types tt ON tt.event_id = e.id
GROUP BY e.id, e.tenant_id, e.title, e.status;

DROP VIEW IF EXISTS v_tenant_sales_masked;
CREATE VIEW v_tenant_sales_masked AS
SELECT
  o.id AS order_id,
  o.tenant_id,
  o.order_number,
  e.title AS event_title,
  CONCAT(LEFT(o.buyer_email, 2), '***@***') AS buyer_email_masked,
  CONCAT(LEFT(o.buyer_phone, 4), '****', RIGHT(o.buyer_phone, 3)) AS buyer_phone_masked,
  o.total_amount,
  o.status,
  o.created_at
FROM orders o
INNER JOIN events e ON e.id = o.event_id;

DROP VIEW IF EXISTS v_role_hierarchy;
CREATE VIEW v_role_hierarchy AS
WITH RECURSIVE role_tree AS (
  SELECT id, code, name, scope, parent_role_id, 0 AS depth, CAST(code AS CHAR(255)) AS path
  FROM roles
  WHERE parent_role_id IS NULL
  UNION ALL
  SELECT r.id, r.code, r.name, r.scope, r.parent_role_id, rt.depth + 1, CONCAT(rt.path, ' -> ', r.code)
  FROM roles r
  INNER JOIN role_tree rt ON r.parent_role_id = rt.id
)
SELECT * FROM role_tree;
