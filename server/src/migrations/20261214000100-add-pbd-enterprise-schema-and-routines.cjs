'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Tambah kolom keamanan, enkripsi PII, API key, privasi, dan lokalisasi pada users
    await queryInterface.addColumn('users', 'failed_login_attempts', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    });
    await queryInterface.addColumn('users', 'locked_until', {
      type: Sequelize.DATE,
      allowNull: true,
    });
    await queryInterface.addColumn('users', 'encrypted_phone', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.addColumn('users', 'api_key_hash', {
      type: Sequelize.STRING(64),
      allowNull: true,
      unique: true,
    });
    await queryInterface.addColumn('users', 'privacy_accepted_at', {
      type: Sequelize.DATE,
      allowNull: true,
    });
    await queryInterface.addColumn('users', 'preferred_locale', {
      type: Sequelize.STRING(5),
      allowNull: false,
      defaultValue: 'id',
    });
    await queryInterface.addColumn('users', 'notification_prefs_json', {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    // 2. Hierarki role (CTE rekursif) — memberships sudah memiliki expires_at
    await queryInterface.addColumn('roles', 'parent_role_id', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'roles', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });

    // 3. Audit log hash-chain SHA-256 & diff JSON
    await queryInterface.addColumn('audit_logs', 'prev_hash', {
      type: Sequelize.STRING(64),
      allowNull: true,
    });
    await queryInterface.addColumn('audit_logs', 'curr_hash', {
      type: Sequelize.STRING(64),
      allowNull: true,
    });
    await queryInterface.addColumn('audit_logs', 'old_values_json', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.addColumn('audit_logs', 'new_values_json', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.addColumn('audit_logs', 'severity', {
      type: Sequelize.ENUM('info', 'warning', 'critical'),
      allowNull: false,
      defaultValue: 'info',
    });

    // 4. Retur sebagian & periode akuntansi pada orders/order_items, serta revisi versi pada events
    await queryInterface.addColumn('orders', 'refunded_amount', {
      type: Sequelize.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    });
    await queryInterface.addColumn('orders', 'period_month', {
      type: Sequelize.STRING(7),
      allowNull: true,
    });
    await queryInterface.addColumn('order_items', 'returned_qty', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    });
    await queryInterface.addColumn('order_items', 'refund_amount', {
      type: Sequelize.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    });
    await queryInterface.addColumn('events', 'version', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    });
    await queryInterface.addColumn('events', 'revision_history_json', {
      type: Sequelize.TEXT('long'),
      allowNull: true,
    });

    // 5. Tabel baru: login_histories
    await queryInterface.createTable('login_histories', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      email_attempted: { type: Sequelize.STRING(180), allowNull: false },
      ip_address: { type: Sequelize.STRING(64), allowNull: true },
      user_agent: { type: Sequelize.STRING(255), allowNull: true },
      success: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      failure_reason: { type: Sequelize.STRING(120), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('login_histories', ['user_id', 'created_at']);

    // 6. Tabel baru: stock_mutations
    await queryInterface.createTable('stock_mutations', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      tenant_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'tenants', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      ticket_type_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'ticket_types', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      order_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'orders', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      mutation_type: {
        type: Sequelize.ENUM('reserve', 'release', 'sold', 'refund', 'adjust'),
        allowNull: false,
      },
      qty_change: { type: Sequelize.INTEGER, allowNull: false },
      balance_after: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false },
      notes: { type: Sequelize.STRING(255), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('stock_mutations', ['ticket_type_id', 'created_at']);

    // 7. Tabel baru: closed_periods
    await queryInterface.createTable('closed_periods', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      tenant_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'tenants', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      period_month: { type: Sequelize.STRING(7), allowNull: false },
      closed_by_user_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      notes: { type: Sequelize.STRING(255), allowNull: true },
      closed_at: { type: Sequelize.DATE, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('closed_periods', ['tenant_id', 'period_month'], { unique: true });

    // 8. Tabel baru: event_comments
    await queryInterface.createTable('event_comments', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      tenant_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'tenants', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      event_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'events', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      parent_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'event_comments', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      content: { type: Sequelize.TEXT, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
    });

    // 9. Tabel baru: email_outbox
    await queryInterface.createTable('email_outbox', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      tenant_id: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
      to_email: { type: Sequelize.STRING(180), allowNull: false },
      subject: { type: Sequelize.STRING(255), allowNull: false },
      body_html: { type: Sequelize.TEXT, allowNull: false },
      status: { type: Sequelize.ENUM('pending', 'sent', 'failed'), allowNull: false, defaultValue: 'pending' },
      attempts: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      last_error: { type: Sequelize.STRING(255), allowNull: true },
      sent_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    // 10. Tabel baru: background_jobs
    await queryInterface.createTable('background_jobs', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      tenant_id: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
      user_id: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
      job_type: { type: Sequelize.STRING(80), allowNull: false },
      payload_json: { type: Sequelize.TEXT('long'), allowNull: true },
      status: { type: Sequelize.ENUM('queued', 'processing', 'completed', 'failed'), allowNull: false, defaultValue: 'queued' },
      result_json: { type: Sequelize.TEXT('long'), allowNull: true },
      error_message: { type: Sequelize.TEXT, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    // 11. Tabel baru: webhook_deliveries
    await queryInterface.createTable('webhook_deliveries', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      tenant_id: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false },
      event_type: { type: Sequelize.STRING(80), allowNull: false },
      target_url: { type: Sequelize.STRING(500), allowNull: false },
      payload_json: { type: Sequelize.TEXT, allowNull: false },
      signature_hmac: { type: Sequelize.STRING(128), allowNull: false },
      status: { type: Sequelize.ENUM('pending', 'delivered', 'failed'), allowNull: false, defaultValue: 'pending' },
      attempts: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      next_retry_at: { type: Sequelize.DATE, allowNull: true },
      last_status_code: { type: Sequelize.INTEGER, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    // 12. Tabel baru: ai_chat_logs
    await queryInterface.createTable('ai_chat_logs', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
      tenant_id: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
      role_code: { type: Sequelize.STRING(60), allowNull: false },
      mode: { type: Sequelize.ENUM('qa', 'text_to_sql', 'semantic', 'summary'), allowNull: false, defaultValue: 'qa' },
      masked_prompt: { type: Sequelize.TEXT, allowNull: false },
      response_text: { type: Sequelize.TEXT('long'), allowNull: true },
      sql_executed: { type: Sequelize.TEXT, allowNull: true },
      sources_json: { type: Sequelize.TEXT, allowNull: true },
      approval_status: { type: Sequelize.ENUM('auto', 'pending', 'approved', 'rejected'), allowNull: false, defaultValue: 'auto' },
      approved_by: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });

    // 13. Tabel baru: i18n_translations
    await queryInterface.createTable('i18n_translations', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      lang: { type: Sequelize.STRING(5), allowNull: false },
      t_key: { type: Sequelize.STRING(100), allowNull: false },
      t_value: { type: Sequelize.TEXT, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('i18n_translations', ['lang', 't_key'], { unique: true });

    // 14. Stored Functions, Stored Procedures, Triggers, Views (MariaDB/MySQL Native)
    const sq = queryInterface.sequelize;
    await sq.query(
      `ALTER TABLE otp_codes MODIFY COLUMN purpose ENUM('login', 'verify_contact', 'password_reset') NOT NULL DEFAULT 'login'`
    );

    await sq.query('DROP FUNCTION IF EXISTS fn_valid_phone_id');
    await sq.query(`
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
      END
    `);

    await sq.query('DROP FUNCTION IF EXISTS fn_promo_discount');
    await sq.query(`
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
      END
    `);

    await sq.query('DROP TRIGGER IF EXISTS trg_ticket_types_quota_guard');
    await sq.query(`
      CREATE TRIGGER trg_ticket_types_quota_guard
      BEFORE UPDATE ON ticket_types
      FOR EACH ROW
      BEGIN
        IF (NEW.reserved_count + NEW.sold_count) > NEW.quota THEN
          SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Kuota tiket terlampaui: reserved_count + sold_count melebihi quota.';
        END IF;
      END
    `);

    await sq.query('DROP TRIGGER IF EXISTS trg_orders_period_lock');
    await sq.query(`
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
      END
    `);

    await sq.query('DROP TRIGGER IF EXISTS trg_orders_audit_update');
    await sq.query(`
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
      END
    `);

    await sq.query('DROP PROCEDURE IF EXISTS sp_reserve_ticket_stock');
    await sq.query(`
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
      END
    `);

    await sq.query('DROP PROCEDURE IF EXISTS sp_release_expired_orders');
    await sq.query(`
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
      END
    `);

    await sq.query('DROP PROCEDURE IF EXISTS sp_anonymize_user_pii');
    await sq.query(`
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
      END
    `);

    await sq.query('DROP VIEW IF EXISTS v_daily_sales');
    await sq.query(`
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
      GROUP BY o.tenant_id, DATE(o.created_at)
    `);

    await sq.query('DROP VIEW IF EXISTS v_popular_events');
    await sq.query(`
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
      GROUP BY e.id, e.tenant_id, e.title, e.status
    `);

    await sq.query('DROP VIEW IF EXISTS v_tenant_sales_masked');
    await sq.query(`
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
      INNER JOIN events e ON e.id = o.event_id
    `);

    await sq.query('DROP VIEW IF EXISTS v_role_hierarchy');
    await sq.query(`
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
      SELECT * FROM role_tree
    `);

    // 15. Event Scheduler (best-effort jika user punya privilege EVENT)
    try {
      await sq.query('DROP EVENT IF EXISTS ev_release_expired_orders');
      await sq.query(`
        CREATE EVENT ev_release_expired_orders
        ON SCHEDULE EVERY 5 MINUTE
        DO CALL sp_release_expired_orders(@rel_cnt)
      `);
      await sq.query('DROP EVENT IF EXISTS ev_daily_sales_summary');
      await sq.query(`
        CREATE EVENT ev_daily_sales_summary
        ON SCHEDULE EVERY 1 DAY
        DO
          INSERT INTO audit_logs (action, target_type, metadata_json, severity, created_at, updated_at)
          SELECT 'DAILY_SALES_SUMMARY', 'orders',
            CONCAT('{"paid_orders":', COUNT(*), ',"revenue":', COALESCE(SUM(total_amount),0), '}'),
            'info', NOW(), NOW()
          FROM orders WHERE status = 'paid' AND DATE(created_at) = CURDATE()
      `);
    } catch {
      // Abaikan jika environment test/shared DB tidak mengizinkan CREATE EVENT
    }
  },

  async down(queryInterface) {
    const sq = queryInterface.sequelize;
    await sq.query(
      `ALTER TABLE otp_codes MODIFY COLUMN purpose ENUM('login', 'verify_contact', 'password_reset') NOT NULL DEFAULT 'login'`
    );
    await sq.query('DROP EVENT IF EXISTS ev_daily_sales_summary');
    await sq.query('DROP EVENT IF EXISTS ev_release_expired_orders');
    await sq.query('DROP VIEW IF EXISTS v_role_hierarchy');
    await sq.query('DROP VIEW IF EXISTS v_tenant_sales_masked');
    await sq.query('DROP VIEW IF EXISTS v_popular_events');
    await sq.query('DROP VIEW IF EXISTS v_daily_sales');
    await sq.query('DROP PROCEDURE IF EXISTS sp_anonymize_user_pii');
    await sq.query('DROP PROCEDURE IF EXISTS sp_release_expired_orders');
    await sq.query('DROP PROCEDURE IF EXISTS sp_reserve_ticket_stock');
    await sq.query('DROP TRIGGER IF EXISTS trg_orders_audit_update');
    await sq.query('DROP TRIGGER IF EXISTS trg_orders_period_lock');
    await sq.query('DROP TRIGGER IF EXISTS trg_ticket_types_quota_guard');
    await sq.query('DROP FUNCTION IF EXISTS fn_promo_discount');
    await sq.query('DROP FUNCTION IF EXISTS fn_valid_phone_id');

    await queryInterface.dropTable('i18n_translations');
    await queryInterface.dropTable('ai_chat_logs');
    await queryInterface.dropTable('webhook_deliveries');
    await queryInterface.dropTable('background_jobs');
    await queryInterface.dropTable('email_outbox');
    await queryInterface.dropTable('event_comments');
    await queryInterface.dropTable('closed_periods');
    await queryInterface.dropTable('stock_mutations');
    await queryInterface.dropTable('login_histories');

    await queryInterface.removeColumn('events', 'revision_history_json');
    await queryInterface.removeColumn('events', 'version');
    await queryInterface.removeColumn('order_items', 'refund_amount');
    await queryInterface.removeColumn('order_items', 'returned_qty');
    await queryInterface.removeColumn('orders', 'period_month');
    await queryInterface.removeColumn('orders', 'refunded_amount');
    await queryInterface.removeColumn('audit_logs', 'severity');
    await queryInterface.removeColumn('audit_logs', 'new_values_json');
    await queryInterface.removeColumn('audit_logs', 'old_values_json');
    await queryInterface.removeColumn('audit_logs', 'curr_hash');
    await queryInterface.removeColumn('audit_logs', 'prev_hash');
    await queryInterface.removeColumn('roles', 'parent_role_id');
    await queryInterface.removeColumn('users', 'notification_prefs_json');
    await queryInterface.removeColumn('users', 'preferred_locale');
    await queryInterface.removeColumn('users', 'privacy_accepted_at');
    await queryInterface.removeColumn('users', 'api_key_hash');
    await queryInterface.removeColumn('users', 'encrypted_phone');
    await queryInterface.removeColumn('users', 'locked_until');
    await queryInterface.removeColumn('users', 'failed_login_attempts');
  },
};
