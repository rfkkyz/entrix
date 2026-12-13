import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';

export const Tenant = sequelize.define(
  'Tenant',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    subscription_plan_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    logo_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    banner_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    primary_color: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: '#4F46E5',
    },
    city: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    instagram_url: {
      type: DataTypes.STRING(300),
      allowNull: true,
    },
    tiktok_url: {
      type: DataTypes.STRING(300),
      allowNull: true,
    },
    website_url: {
      type: DataTypes.STRING(300),
      allowNull: true,
    },
    whatsapp_contact: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('pending_kyc', 'active', 'suspended'),
      allowNull: false,
      defaultValue: 'pending_kyc',
    },
    kyc_status: {
      type: DataTypes.ENUM('unsubmitted', 'pending', 'verified', 'rejected'),
      allowNull: false,
      defaultValue: 'unsubmitted',
    },
  },
  {
    tableName: 'tenants',
    paranoid: true,
  }
);
