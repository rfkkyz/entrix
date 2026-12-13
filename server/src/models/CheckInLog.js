import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { registerTenantScope } from '../utils/tenantContext.js';

export const CheckInLog = sequelize.define(
  'CheckInLog',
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
    event_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    ticket_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    ticket_code: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    gate_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    staff_user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    scanner_device_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    action: {
      type: DataTypes.ENUM('checkin', 'wristband_redeem', 'reentry_in', 'reentry_out'),
      allowNull: false,
      defaultValue: 'checkin',
    },
    result: {
      type: DataTypes.ENUM(
        'valid',
        'already_used',
        'invalid',
        'wrong_event',
        'wrong_gate',
        'wrong_day',
        'conflict'
      ),
      allowNull: false,
    },
    client_scan_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
      unique: true,
    },
    is_offline_scan: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    scanned_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    synced_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    notes: {
      type: DataTypes.STRING(300),
      allowNull: true,
    },
  },
  {
    tableName: 'check_in_logs',
  }
);

registerTenantScope(CheckInLog);
