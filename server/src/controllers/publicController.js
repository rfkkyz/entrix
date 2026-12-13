import * as tenantService from '../services/tenantService.js';
import * as eventService from '../services/eventService.js';
import { env } from '../config/env.js';
import { isGoogleOAuthEnabled } from '../config/passport.js';
import { isRedisEnabled } from '../config/redis.js';

export async function getPublicConfig(req, res) {
  return res.json({
    success: true,
    data: {
      appName: env.appName,
      appSlogan: env.appSlogan,
      appPublicUrl: env.appPublicUrl,
      defaultCurrency: env.defaultCurrency,
      defaultTimezone: env.defaultTimezone,
      googleOAuthEnabled: isGoogleOAuthEnabled(),
      redisEnabled: isRedisEnabled(),
      activeTenant: req.tenant
        ? {
            id: req.tenant.id,
            name: req.tenant.name,
            slug: req.tenant.slug,
            primary_color: req.tenant.primary_color,
          }
        : null,
    },
  });
}

export async function listTenants(req, res, next) {
  try {
    const tenants = await tenantService.listPublicTenants();
    return res.json({
      success: true,
      data: tenants,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getTenantStorefront(req, res, next) {
  try {
    const tenant = await tenantService.getPublicTenantBySlug(req.params.tenantSlug);
    return res.json({
      success: true,
      data: tenant,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listEvents(req, res, next) {
  try {
    const result = await eventService.listPublicEvents(req.query);
    return res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getEventDetail(req, res, next) {
  try {
    const event = await eventService.getPublicEventBySlug(req.params.slug);
    return res.json({
      success: true,
      data: event,
    });
  } catch (error) {
    return next(error);
  }
}
