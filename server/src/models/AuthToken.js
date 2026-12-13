import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';

export const RefreshToken = sequelize.define(
  'RefreshToken',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    token_hash: {
      type: DataTypes.STRING(128),
      allowNull: false,
      unique: true,
    },
    user_agent: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    revoked_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'refresh_tokens',
  }
);

export const OtpCode = sequelize.define(
  'OtpCode',
  {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      autoIncrement: true,
      primaryKey: true,
    },
    identifier: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    channel: {
      type: DataTypes.ENUM('email', 'whatsapp'),
      allowNull: false,
      defaultValue: 'email',
    },
    code_hash: {
      type: DataTypes.STRING(128),
      allowNull: false,
    },
    purpose: {
      type: DataTypes.ENUM('login', 'verify_contact', 'password_reset'),
      allowNull: false,
      defaultValue: 'login',
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    consumed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'otp_codes',
  }
);
