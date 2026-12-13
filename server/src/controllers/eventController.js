import * as eventService from '../services/eventService.js';

export async function listVenues(req, res, next) {
  try {
    const venues = await eventService.listTenantVenues();
    return res.json({ success: true, data: venues });
  } catch (error) {
    return next(error);
  }
}

export async function createVenue(req, res, next) {
  try {
    const venue = await eventService.createTenantVenue(req.tenant, req.body, req.user.id, req);
    return res.status(201).json({
      success: true,
      message: 'Venue berhasil ditambahkan.',
      data: venue,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listTenantEvents(req, res, next) {
  try {
    const events = await eventService.listTenantEvents({ status: req.query.status });
    return res.json({ success: true, data: events });
  } catch (error) {
    return next(error);
  }
}

export async function getTenantEvent(req, res, next) {
  try {
    const event = await eventService.getTenantEventById(req.params.eventId);
    return res.json({ success: true, data: event });
  } catch (error) {
    return next(error);
  }
}

export async function createTenantEvent(req, res, next) {
  try {
    const event = await eventService.createTenantEvent(req.tenant, req.body, req.user.id, req);
    return res.status(201).json({
      success: true,
      message: 'Draft event berhasil dibuat.',
      data: event,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateTenantEvent(req, res, next) {
  try {
    const event = await eventService.updateTenantEvent(
      req.tenant,
      req.params.eventId,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Data event berhasil diperbarui.',
      data: event,
    });
  } catch (error) {
    return next(error);
  }
}

export async function uploadEventPoster(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'File poster wajib diunggah.' });
    }
    const event = await eventService.uploadTenantEventPoster(
      req.tenant,
      req.params.eventId,
      req.file.buffer,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Poster event & thumbnail Open Graph 1200x630 berhasil disimpan.',
      data: event,
    });
  } catch (error) {
    return next(error);
  }
}

export async function addTicketType(req, res, next) {
  try {
    const ticket = await eventService.addTicketTypeToEvent(
      req.tenant,
      req.params.eventId,
      req.body,
      req.user.id,
      req
    );
    return res.status(201).json({
      success: true,
      message: 'Kategori tiket berhasil ditambahkan.',
      data: ticket,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateTicketType(req, res, next) {
  try {
    const ticket = await eventService.updateTicketType(
      req.tenant,
      req.params.eventId,
      req.params.ticketTypeId,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Kategori tiket berhasil diperbarui.',
      data: ticket,
    });
  } catch (error) {
    return next(error);
  }
}

export async function submitEventReview(req, res, next) {
  try {
    const event = await eventService.submitEventForReview(
      req.tenant,
      req.params.eventId,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Event berhasil diajukan ke antrean moderasi platform.',
      data: event,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listAdminEvents(req, res, next) {
  try {
    const events = await eventService.listAdminEvents({ status: req.query.status });
    return res.json({ success: true, data: events });
  } catch (error) {
    return next(error);
  }
}

export async function moderateAdminEvent(req, res, next) {
  try {
    const event = await eventService.moderateAdminEvent(
      req.params.eventId,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message:
        req.body.decision === 'approve'
          ? 'Event disetujui dan resmi tayang di marketplace.'
          : 'Event dikembalikan ke draft beserta catatan revisi.',
      data: event,
    });
  } catch (error) {
    return next(error);
  }
}
