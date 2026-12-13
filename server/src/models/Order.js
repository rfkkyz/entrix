import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { registerTenantScope } from '../utils/tenantContext.js';

export const Order = sequelize.define(
  'Order',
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
    user_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    promo_code_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    order_number: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    access_token_hash: {
      type: DataTypes.STRING(128),
      allowNull: false,
    },
    buyer_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    buyer_email: {
      type: DataTypes.STRING(180),
      allowNull: false,
    },
    buyer_phone: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    subtotal_amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    },
    discount_amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    },
    platform_fee_amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    },
    total_amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    },
    fee_payer: {
      type: DataTypes.ENUM('buyer', 'organizer'),
      allowNull: false,
      defaultValue: 'buyer',
    },
    currency: {
      type: DataTypes.STRING(10),
      allowNull: false,
      defaultValue: 'IDR',
    },
    status: {
      type: DataTypes.ENUM('pending_payment', 'paid', 'expired', 'cancelled', 'refunded'),
      allowNull: false,
      defaultValue: 'pending_payment',
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'orders',
    defaultScope: {
      attributes: { exclude: ['access_token_hash'] },
    },
    scopes: {
      withToken: {
        attributes: { include: ['access_token_hash'] },
      },
    },
  }
);

registerTenantScope(Order);
