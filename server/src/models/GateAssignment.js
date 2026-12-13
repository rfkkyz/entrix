import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { registerTenantScope } from '../utils/tenantContext.js';

export const GateAssignment = sequelize.define(
  'GateAssignment',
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
    gate_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    staff_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    invite_token_hash: {
      type: DataTypes.STRING(128),
      allowNull: false,
      unique: true,
    },
    status: {
      type: DataTypes.ENUM('invited', 'active', 'revoked', 'expired'),
      allowNull: false,
      defaultValue: 'invited',
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    tableName: 'gate_assignments',
  }
);

registerTenantScope(GateAssignment);

export const ScannerDevice = sequelize.define(
  'ScannerDevice',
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
    gate_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    device_uid: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    device_name: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    last_sync_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'scanner_devices',
  }
);

registerTenantScope(ScannerDevice);
