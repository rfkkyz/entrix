import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { registerTenantScope } from '../utils/tenantContext.js';

export const Payment = sequelize.define(
  'Payment',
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
    provider: {
      type: DataTypes.ENUM('sandbox', 'midtrans', 'xendit'),
      allowNull: false,
      defaultValue: 'sandbox',
    },
    payment_method: {
      type: DataTypes.ENUM(
        'qris',
        'va_bca',
        'va_bni',
        'va_bri',
        'va_mandiri',
        'gopay',
        'ovo',
        'dana',
        'shopeepay',
        'credit_card',
        'free'
      ),
      allowNull: false,
      defaultValue: 'qris',
    },
    external_reference: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    idempotency_key: {
      type: DataTypes.STRING(120),
      allowNull: true,
      unique: true,
    },
    amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('pending', 'paid', 'failed', 'expired'),
      allowNull: false,
      defaultValue: 'pending',
    },
    payment_instruction_json: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    raw_webhook_json: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'payments',
  }
);

registerTenantScope(Payment);
