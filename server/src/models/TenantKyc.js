import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { registerTenantScope } from '../utils/tenantContext.js';

export const TenantKyc = sequelize.define(
  'TenantKyc',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    tenant_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      unique: true,
    },
    legal_type: {
      type: DataTypes.ENUM('individual', 'company'),
      allowNull: false,
      defaultValue: 'individual',
    },
    owner_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    id_number_masked: {
      type: DataTypes.STRING(32),
      allowNull: false,
    },
    id_card_url: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    npwp_number: {
      type: DataTypes.STRING(40),
      allowNull: true,
    },
    npwp_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    nib_or_deed_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('pending', 'verified', 'rejected'),
      allowNull: false,
      defaultValue: 'pending',
    },
    rejection_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    reviewed_by: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    reviewed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'tenant_kycs',
  }
);

registerTenantScope(TenantKyc);
