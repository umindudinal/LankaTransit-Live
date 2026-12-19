const crypto = require('crypto');
const supabase = require('../config/supabase');
const { enrichTripWithDirection } = require('./directionHelper');
const { purgePingsForTrips } = require('./telemetryAggregator');
const { encodeIncidentTag, setCachedTripIncident } = require('./incidentHelper');
const { registerDriverBus } = require('./driverService');

const ADMIN_MAX_FAILURES = 5;
const ADMIN_LOCKOUT_MS = 15 * 60 * 1000;
const adminAuthFailures = new Map();

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest();
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function verifyAdminSecret(req, res, next) {
  const expected = process.env.ADMIN_SECRET;
  if (!expected) {
    return res.status(503).json({
      error: 'ADMIN_SECRET is not configured on the backend server.',
      code: 'ADMIN_NOT_CONFIGURED',
    });
  }

  const clientIp = getClientIp(req);
  const nowMs = Date.now();
  const failRecord = adminAuthFailures.get(clientIp);
  if (failRecord?.lockUntilMs && nowMs < failRecord.lockUntilMs) {
    const mins = Math.max(1, Math.ceil((failRecord.lockUntilMs - nowMs) / 60000));
    return res.status(429).json({
      error: `Too many invalid admin attempts. Try again in ${mins} minute(s).`,
      code: 'ADMIN_RATE_LIMITED',
    });
  }

  const provided = String(req.headers['x-admin-secret'] || '');
  const matches =
    provided.length > 0 &&
    crypto.timingSafeEqual(sha256Buffer(provided), sha256Buffer(expected));

  if (!matches) {
    const nextCount = (failRecord?.count || 0) + 1;
    adminAuthFailures.set(clientIp, {
      count: nextCount,
      lockUntilMs: nextCount >= ADMIN_MAX_FAILURES ? nowMs + ADMIN_LOCKOUT_MS : 0,
    });
    return res.status(401).json({
      error: 'Invalid admin passkey.',
      code: 'INVALID_ADMIN_SECRET',
    });
  }

  adminAuthFailures.delete(clientIp);
  return next();
}

async function getAdminOverview() {
  const since24hIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [busesRes, tripsRes, votesCountRes, routesRes] = await Promise.all([
    supabase
      .from('registered_buses')
      .select('*, routes(route_code, name, origin, destination)')
      .order('created_at', { ascending: false }),
    supabase
      .from('active_trips')
      .select('*, routes(route_code, name, origin, destination)')
      .eq('status', 'ACTIVE')
      .order('last_updated', { ascending: false }),
    supabase
      .from('crowd_votes')
      .select('id', { count: 'exact', head: true })
      .gte('voted_at', since24hIso),
    supabase
      .from('routes')
      .select('id, route_code, name, origin, destination')
      .order('route_code', { ascending: true }),
  ]);

  if (busesRes.error) throw new Error(busesRes.error.message);
  if (tripsRes.error) throw new Error(tripsRes.error.message);
  if (routesRes.error) throw new Error(routesRes.error.message);

  const buses = (busesRes.data || []).map(({ pin_hash: _ignored, ...rest }) => rest);
  const activeTrips = (tripsRes.data || []).map(enrichTripWithDirection);
  const verifiedCount = buses.filter((b) => b.is_verified).length;
  const pendingCount = buses.length - verifiedCount;

  return {
    stats: {
      totalBuses: buses.length,
      verifiedBuses: verifiedCount,
      pendingBuses: pendingCount,
      activeTrips: activeTrips.length,
      votesLast24h: votesCountRes.count || 0,
    },
    buses,
    activeTrips,
    routes: routesRes.data || [],
  };
}

async function createVerifiedBusByAdmin(payload) {
  return registerDriverBus({ ...payload, autoVerify: true });
}

async function setBusVerificationStatus(busId, isVerified) {
  const verifiedBool = Boolean(isVerified);
  const { data: updatedBus, error } = await supabase
    .from('registered_buses')
    .update({ is_verified: verifiedBool, updated_at: new Date().toISOString() })
    .eq('id', busId)
    .select('*, routes(route_code, name, origin, destination)')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!updatedBus) {
    const err = new Error('Registered bus not found.');
    err.statusCode = 404;
    throw err;
  }

  // Sync currently active trip verification badge cleanly (ignore if column missing)
  await supabase
    .from('active_trips')
    .update({ is_driver_trip: verifiedBool })
    .eq('registered_bus_id', busId)
    .eq('status', 'ACTIVE')
    .then(() => {});

  const { pin_hash: _ignored, ...publicBus } = updatedBus;
  return { bus: publicBus };
}

async function deleteRegisteredBus(busId) {
  const { data: deleted, error } = await supabase
    .from('registered_buses')
    .delete()
    .eq('id', busId)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!deleted) {
    const err = new Error('Registered bus not found.');
    err.statusCode = 404;
    throw err;
  }
  return { ok: true, id: busId };
}

async function forceEndTrip(tripId) {
  const { data: updated, error } = await supabase
    .from('active_trips')
    .update({ status: 'COMPLETED', active_commuters_count: 0 })
    .eq('id', tripId)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!updated) {
    const err = new Error('Trip not found.');
    err.statusCode = 404;
    throw err;
  }

  await purgePingsForTrips([tripId]);
  return { ok: true, tripId };
}

async function clearTripIncidentAdmin(tripId) {
  const { data: tripRow, error: fetchErr } = await supabase
    .from('active_trips')
    .select('id, vehicle_identifier')
    .eq('id', tripId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!tripRow) {
    const err = new Error('Trip not found.');
    err.statusCode = 404;
    throw err;
  }

  let { error: updateErr } = await supabase
    .from('active_trips')
    .update({ incident_type: null, incident_reported_at: null })
    .eq('id', tripId);

  if (updateErr) {
    const cleanedId = encodeIncidentTag(tripRow.vehicle_identifier, null);
    ({ error: updateErr } = await supabase
      .from('active_trips')
      .update({ vehicle_identifier: cleanedId })
      .eq('id', tripId));
  }

  if (updateErr) throw new Error(updateErr.message);

  setCachedTripIncident(tripId, null);
  return { tripId, incident: null };
}

module.exports = {
  verifyAdminSecret,
  getAdminOverview,
  createVerifiedBusByAdmin,
  setBusVerificationStatus,
  deleteRegisteredBus,
  forceEndTrip,
  clearTripIncidentAdmin,
};
