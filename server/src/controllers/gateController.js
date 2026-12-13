import * as gateService from '../services/gateService.js';
import * as checkInService from '../services/checkInService.js';

export async function listEventGates(req, res, next) {
  try {
    const data = await gateService.listEventGatesAndStaff(req.params.eventId);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createGate(req, res, next) {
  try {
    const gate = await gateService.createGate(
      req.tenant,
      req.params.eventId,
      req.body,
      req.user.id,
      req
    );
    return res.status(201).json({
      success: true,
      message: 'Gerbang check-in berhasil dibuat.',
      data: gate,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateGate(req, res, next) {
  try {
    const gate = await gateService.updateGate(
      req.tenant,
      req.params.gateId,
      req.body,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Gerbang check-in berhasil diperbarui.',
      data: gate,
    });
  } catch (error) {
    return next(error);
  }
}

export async function inviteGateStaff(req, res, next) {
  try {
    const data = await gateService.createGateStaffInvite(
      req.tenant,
      req.params.eventId,
      req.body,
      req.user.id,
      req
    );
    return res.status(201).json({
      success: true,
      message: 'Link undangan Gate Staff berhasil dibuat.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function revokeAssignment(req, res, next) {
  try {
    const data = await gateService.revokeGateAssignment(
      req.tenant,
      req.params.assignmentId,
      req.user.id,
      req
    );
    return res.json({
      success: true,
      message: 'Akses Gate Staff telah dicabut.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getLiveCheckInStats(req, res, next) {
  try {
    const data = await checkInService.getLiveCheckInStats(req.params.eventId);
    return res.json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}
