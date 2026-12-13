import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { registerTenantScope } from '../utils/tenantContext.js';

export const Ticket = sequelize.define(
  'Ticket',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    tenant_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    order_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    order_item_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    event_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    ticket_type_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    owner_user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    ticket_code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    qr_secret_encrypted: {
      type: DataTypes.STRING(300),
      allowNull: false,
    },
    static_qr_signature: {
      type: DataTypes.STRING(128),
      allowNull: false,
    },
    holder_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    holder_email: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    holder_phone: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    holder_id_number_masked: {
      type: DataTypes.STRING(32),
      allowNull: true,
    },
    custom_answers_json: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('active', 'checked_in', 'transferred', 'cancelled', 'refunded'),
      allowNull: false,
      defaultValue: 'active',
    },
    checked_in_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    wristband_redeemed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    wristband_redeemed_gate_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    reentry_state: {
      type: DataTypes.ENUM('outside', 'inside'),
      allowNull: false,
      defaultValue: 'outside',
    },
    last_checkin_gate_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
  },
  {
    tableName: 'tickets',
    defaultScope: {
      // Jangan kirim secret QR terenkripsi kecuali melalui endpoint pemilik tiket
      attributes: { exclude: ['qr_secret_encrypted'] },
    },
    scopes: {
      withSecret: {
        attributes: { include: ['qr_secret_encrypted'] },
      },
    },
  }
);

registerTenantScope(Ticket);
