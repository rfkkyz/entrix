import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';
import { registerTenantScope } from '../utils/tenantContext.js';

export const Event = sequelize.define(
  'Event',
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
    venue_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING(220),
      allowNull: false,
      unique: true,
    },
    category: {
      type: DataTypes.ENUM('concert', 'festival', 'seminar', 'sports', 'exhibition', 'online'),
      allowNull: false,
      defaultValue: 'concert',
    },
    event_format: {
      type: DataTypes.ENUM('offline', 'online', 'hybrid'),
      allowNull: false,
      defaultValue: 'offline',
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    terms_and_conditions: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    min_age: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
    },
    refund_policy_type: {
      type: DataTypes.ENUM(
        'non_refundable',
        'refund_h_minus_7',
        'partial_refund',
        'organizer_cancel_only'
      ),
      allowNull: false,
      defaultValue: 'organizer_cancel_only',
    },
    refund_policy_notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    timezone: {
      type: DataTypes.STRING(60),
      allowNull: false,
      defaultValue: 'Asia/Jakarta',
    },
    poster_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    og_image_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    banner_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    streaming_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    custom_form_schema: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    fee_payer: {
      type: DataTypes.ENUM('buyer', 'organizer'),
      allowNull: false,
      defaultValue: 'buyer',
    },
    is_featured: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    status: {
      type: DataTypes.ENUM(
        'draft',
        'pending_review',
        'published',
        'sales_closed',
        'completed',
        'cancelled'
      ),
      allowNull: false,
      defaultValue: 'draft',
    },
    rejection_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    published_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    qr_mode: {
      type: DataTypes.ENUM('dynamic_only', 'dynamic_with_pdf_fallback'),
      allowNull: false,
      defaultValue: 'dynamic_with_pdf_fallback',
    },
    allow_reentry: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    tableName: 'events',
    paranoid: true,
  }
);

registerTenantScope(Event);
