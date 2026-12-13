import { sequelize } from '../config/db.js';
import { SubscriptionPlan } from './SubscriptionPlan.js';
import { Tenant } from './Tenant.js';
import { TenantDomain } from './TenantDomain.js';
import { TenantKyc } from './TenantKyc.js';
import { User } from './User.js';
import { Role, Permission, RolePermission } from './Role.js';
import { Membership } from './Membership.js';
import { RefreshToken, OtpCode } from './AuthToken.js';
import { AuditLog } from './AuditLog.js';
import { Venue } from './Venue.js';
import { Event } from './Event.js';
import { EventSession } from './EventSession.js';
import { TicketType } from './TicketType.js';
import { PromoCode } from './PromoCode.js';
import { Order } from './Order.js';
import { OrderItem } from './OrderItem.js';
import { Payment } from './Payment.js';
import { Ticket } from './Ticket.js';
import { Notification } from './Notification.js';
import { CheckInGate } from './CheckInGate.js';
import { GateAssignment, ScannerDevice } from './GateAssignment.js';
import { CheckInLog } from './CheckInLog.js';

// Relasi Paket Langganan <-> Tenant
SubscriptionPlan.hasMany(Tenant, { foreignKey: 'subscription_plan_id', as: 'tenants' });
Tenant.belongsTo(SubscriptionPlan, { foreignKey: 'subscription_plan_id', as: 'plan' });

// Relasi Tenant <-> Domain & KYC
Tenant.hasMany(TenantDomain, { foreignKey: 'tenant_id', as: 'domains' });
TenantDomain.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

Tenant.hasOne(TenantKyc, { foreignKey: 'tenant_id', as: 'kyc' });
TenantKyc.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });
User.hasMany(TenantKyc, { foreignKey: 'reviewed_by', as: 'reviewedKycs' });
TenantKyc.belongsTo(User, { foreignKey: 'reviewed_by', as: 'reviewer' });

// Relasi Role <-> Permission (Many-to-Many)
Role.belongsToMany(Permission, {
  through: RolePermission,
  foreignKey: 'role_id',
  otherKey: 'permission_id',
  as: 'permissions',
});
Permission.belongsToMany(Role, {
  through: RolePermission,
  foreignKey: 'permission_id',
  otherKey: 'role_id',
  as: 'roles',
});

// Relasi User <-> Membership <-> Role & Tenant
User.hasMany(Membership, { foreignKey: 'user_id', as: 'memberships' });
Membership.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Role.hasMany(Membership, { foreignKey: 'role_id', as: 'memberships' });
Membership.belongsTo(Role, { foreignKey: 'role_id', as: 'role' });

Tenant.hasMany(Membership, { foreignKey: 'tenant_id', as: 'memberships' });
Membership.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

// Relasi RefreshToken & AuditLog
User.hasMany(RefreshToken, { foreignKey: 'user_id', as: 'refreshTokens' });
RefreshToken.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

User.hasMany(AuditLog, { foreignKey: 'actor_user_id', as: 'auditLogs' });
AuditLog.belongsTo(User, { foreignKey: 'actor_user_id', as: 'actor' });
Tenant.hasMany(AuditLog, { foreignKey: 'tenant_id', as: 'auditLogs' });
AuditLog.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

// Relasi Fase 2: Venue, Event, EventSession, TicketType
Tenant.hasMany(Venue, { foreignKey: 'tenant_id', as: 'venues' });
Venue.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

Tenant.hasMany(Event, { foreignKey: 'tenant_id', as: 'events' });
Event.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

Venue.hasMany(Event, { foreignKey: 'venue_id', as: 'events' });
Event.belongsTo(Venue, { foreignKey: 'venue_id', as: 'venue' });

Event.hasMany(EventSession, { foreignKey: 'event_id', as: 'sessions' });
EventSession.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });

Event.hasMany(TicketType, { foreignKey: 'event_id', as: 'ticketTypes' });
TicketType.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });

EventSession.hasMany(TicketType, { foreignKey: 'event_session_id', as: 'ticketTypes' });
TicketType.belongsTo(EventSession, { foreignKey: 'event_session_id', as: 'session' });

// Relasi Fase 3: PromoCode, Order, OrderItem, Payment, Ticket, Notification
Tenant.hasMany(PromoCode, { foreignKey: 'tenant_id', as: 'promoCodes' });
PromoCode.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });
Event.hasMany(PromoCode, { foreignKey: 'event_id', as: 'promoCodes' });
PromoCode.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });

Tenant.hasMany(Order, { foreignKey: 'tenant_id', as: 'orders' });
Order.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });
Event.hasMany(Order, { foreignKey: 'event_id', as: 'orders' });
Order.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });
User.hasMany(Order, { foreignKey: 'user_id', as: 'orders' });
Order.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
PromoCode.hasMany(Order, { foreignKey: 'promo_code_id', as: 'orders' });
Order.belongsTo(PromoCode, { foreignKey: 'promo_code_id', as: 'promoCode' });

Order.hasMany(OrderItem, { foreignKey: 'order_id', as: 'items' });
OrderItem.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
TicketType.hasMany(OrderItem, { foreignKey: 'ticket_type_id', as: 'orderItems' });
OrderItem.belongsTo(TicketType, { foreignKey: 'ticket_type_id', as: 'ticketType' });

Order.hasMany(Payment, { foreignKey: 'order_id', as: 'payments' });
Payment.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

Order.hasMany(Ticket, { foreignKey: 'order_id', as: 'tickets' });
Ticket.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
OrderItem.hasMany(Ticket, { foreignKey: 'order_item_id', as: 'tickets' });
Ticket.belongsTo(OrderItem, { foreignKey: 'order_item_id', as: 'orderItem' });
Event.hasMany(Ticket, { foreignKey: 'event_id', as: 'tickets' });
Ticket.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });
TicketType.hasMany(Ticket, { foreignKey: 'ticket_type_id', as: 'tickets' });
Ticket.belongsTo(TicketType, { foreignKey: 'ticket_type_id', as: 'ticketType' });
User.hasMany(Ticket, { foreignKey: 'owner_user_id', as: 'ownedTickets' });
Ticket.belongsTo(User, { foreignKey: 'owner_user_id', as: 'owner' });

Order.hasMany(Notification, { foreignKey: 'order_id', as: 'notifications' });
Notification.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });

// Relasi Fase 4: CheckInGate, GateAssignment, ScannerDevice, CheckInLog
Event.hasMany(CheckInGate, { foreignKey: 'event_id', as: 'gates' });
CheckInGate.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });

Event.hasMany(GateAssignment, { foreignKey: 'event_id', as: 'gateAssignments' });
GateAssignment.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });
CheckInGate.hasMany(GateAssignment, { foreignKey: 'gate_id', as: 'assignments' });
GateAssignment.belongsTo(CheckInGate, { foreignKey: 'gate_id', as: 'gate' });
User.hasMany(GateAssignment, { foreignKey: 'user_id', as: 'gateAssignments' });
GateAssignment.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

Event.hasMany(ScannerDevice, { foreignKey: 'event_id', as: 'scannerDevices' });
ScannerDevice.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });
CheckInGate.hasMany(ScannerDevice, { foreignKey: 'gate_id', as: 'scannerDevices' });
ScannerDevice.belongsTo(CheckInGate, { foreignKey: 'gate_id', as: 'gate' });

Event.hasMany(CheckInLog, { foreignKey: 'event_id', as: 'checkInLogs' });
CheckInLog.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });
Ticket.hasMany(CheckInLog, { foreignKey: 'ticket_id', as: 'checkInLogs' });
CheckInLog.belongsTo(Ticket, { foreignKey: 'ticket_id', as: 'ticket' });
CheckInGate.hasMany(CheckInLog, { foreignKey: 'gate_id', as: 'checkInLogs' });
CheckInLog.belongsTo(CheckInGate, { foreignKey: 'gate_id', as: 'gate' });
User.hasMany(CheckInLog, { foreignKey: 'staff_user_id', as: 'checkInScans' });
CheckInLog.belongsTo(User, { foreignKey: 'staff_user_id', as: 'staff' });

Ticket.belongsTo(CheckInGate, { foreignKey: 'last_checkin_gate_id', as: 'lastCheckInGate' });
Ticket.belongsTo(CheckInGate, { foreignKey: 'wristband_redeemed_gate_id', as: 'wristbandGate' });

export {
  sequelize,
  SubscriptionPlan,
  Tenant,
  TenantDomain,
  TenantKyc,
  User,
  Role,
  Permission,
  RolePermission,
  Membership,
  RefreshToken,
  OtpCode,
  AuditLog,
  Venue,
  Event,
  EventSession,
  TicketType,
  PromoCode,
  Order,
  OrderItem,
  Payment,
  Ticket,
  Notification,
  CheckInGate,
  GateAssignment,
  ScannerDevice,
  CheckInLog,
};
