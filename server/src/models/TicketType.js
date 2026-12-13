import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { registerTenantScope } from '../utils/tenantContext.js';

export const TicketType = sequelize.define(
  'TicketType',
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
    event_session_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(300),
      allowNull: true,
    },
    pricing_type: {
      type: DataTypes.ENUM('free', 'paid', 'pay_what_you_want'),
      allowNull: false,
      defaultValue: 'paid',
    },
    price: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    },
    min_pwyw_price: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0,
    },
    quota: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
    },
    sold_count: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    reserved_count: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    bundle_size: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    max_per_order: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 5,
    },
    max_per_user: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 10,
    },
    sale_stage: {
      type: DataTypes.ENUM('early_bird', 'presale', 'normal', 'on_the_spot'),
      allowNull: false,
      defaultValue: 'normal',
    },
    sales_start_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    sales_end_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },
  {
    tableName: 'ticket_types',
  }
);

registerTenantScope(TicketType);
