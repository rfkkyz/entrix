import * as gateService from '../services/gateService.js';
import * as checkInService from '../services/checkInService.js';
import { setAuthCookies } from '../utils/jwt.js';

export async function getScannerStatus(req, res) {
  const membership = req.user.memberships.find(
    (m) => Number(m.tenantId) === Number(req.tenant.id)
  );

  return res.json({
    success: true,
    data: {
      staff: {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
        roleCode: membership?.roleCode || null,
        roleName: membership?.roleName || null,
      },
      tenant: {
        id: req.tenant.id,
        name: req.tenant.name,
        slug: req.tenant.slug,
        primary_color: req.tenant.primary_color,
      },
      scannerReady: true,
      offlineModeSupported: true,
    },
  });
}

export async function acceptInvite(req, res, next) {
  try {
    const result = await gateService.acceptGateStaffInvite({
      rawToken: req.body.token,
      staffName: req.body.staff_name,
      req,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return res.json({
      success: true,
      message: 'Undangan Gate Staff berhasil diterima. Anda siap melakukan scan!',
      data: {
        user: result.user,
        assignment: result.assignment,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function listEvents(req, res, next) {
  try {
    const events = await checkInService.listScannerEvents(req.tenant, req.user);
    return res.json({ success: true, data: events });
  } catch (error) {
    return next(error);
  }
}

export async function scanTicket(req, res, next) {
  try {
    const outcome = await checkInService.processCheckInScan({
      tenant: req.tenant,
      eventId: req.body.event_id,
      gateId: req.body.gate_id,
      qrString: req.body.qr_string || null,
      ticketCode: req.body.ticket_code || null,
      action: req.body.action || null,
      activeSessionId: req.body.active_session_id || null,
      strictDayCheck: Boolean(req.body.strict_day_check),
      manualLookup: Boolean(req.body.manual_lookup),
      clientScanId: req.body.client_scan_id || null,
      staffUserId: req.user.id,
      req,
    });
    return res.json({ success: true, data: outcome });
  } catch (error) {
    return next(error);
  }
}

export async function searchManual(req, res, next) {
  try {
    const tickets = await checkInService.searchTicketsManual(
      req.params.eventId,
      req.query.q || ''
    );
    return res.json({ success: true, data: tickets });
  } catch (error) {
    return next(error);
  }
}

export async function downloadOfflineBundle(req, res, next) {
  try {
    const bundle = await checkInService.getOfflineTicketBundle(
      req.tenant,
      req.params.eventId
    );
    return res.json({ success: true, data: bundle });
  } catch (error) {
    return next(error);
  }
}

export async function syncOfflineScans(req, res, next) {
  try {
    const result = await checkInService.syncOfflineScans(
      req.tenant,
      {
        eventId: req.body.event_id,
        gateId: req.body.gate_id,
        deviceUid: req.body.device_uid,
        deviceName: req.body.device_name,
        scans: req.body.scans || [],
      },
      req.user.id,
      req
    );
    return res.json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
}
