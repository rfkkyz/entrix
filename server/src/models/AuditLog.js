import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';

export const AuditLog = sequelize.define(
  'AuditLog',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    actor_user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    tenant_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    action: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    target_type: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    target_id: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    metadata_json: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    old_values_json: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    new_values_json: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    severity: {
      type: DataTypes.ENUM('info', 'warning', 'critical'),
      allowNull: false,
      defaultValue: 'info',
    },
    prev_hash: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    curr_hash: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    user_agent: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: 'audit_logs',
  }
);
