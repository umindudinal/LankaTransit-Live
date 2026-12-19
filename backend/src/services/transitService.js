const geolib = require('geolib');
const supabase = require('../config/supabase');
const {
  recordAndAggregateTelemetry,
  getRemainingAggregatedTelemetry,
  removeCommuterFromTrip,
} = require('./telemetryAggregator');
const { calculateNextStationETA } = require('./etaCalculator');
const { getRouteGeometry } = require('./routeGeometryService');
const { getTripDirection } = require('./directionHelper');
const {
  INCIDENT_TYPES,
  normalizeIncidentType,
  encodeIncidentTag,
  setCachedTripIncident,
} = require('./incidentHelper');

const VALID_CROWD_LEVELS = new Set(['LOW', 'MODERATE', 'HIGH', 'PACKED']);
const MAX_VOTE_PROXIMITY_METERS = 500;
const AUTO_CHECKOUT_GEOFENCE_METERS = 250;
const VOTE_RATE_LIMIT_MINUTES = 15;
const VOTE_RATE_LIMIT_MS = VOTE_RATE_LIMIT_MINUTES * 60 * 1000;
const INCIDENT_RATE_LIMIT_MS = 2 * 60 * 1000; // 2 min cooldown per session per incident type
const tripMetaCache = new Map();
const incidentSessionCooldowns = new Map();

function toGeolibPoint(pt) {
  if (Array.isArray(pt) && pt.length >= 2) {
    const [latitude, longitude] = pt;
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      return { latitude, longitude };
    }
    return null;
  }
  if (pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lng)) {
    return { latitude: pt.lat, longitude: pt.lng };
  }
  return null;
}

function getDistanceToPolylineMeters(lat, lng, points) {
  if (!Array.isArray(points) || points.length < 2) return null;

  const target = { latitude: lat, longitude: lng };
  let minDistance = Infinity;

  for (let i = 0; i < points.length - 1; i++) {
    const startPt = toGeolibPoint(points[i]);
    const endPt = toGeolibPoint(points[i + 1]);
    if (!startPt || !endPt) continue;

    const segDist = geolib.getDistanceFromLine(target, startPt, endPt);
    if (Number.isFinite(segDist) && segDist < minDistance) {
      minDistance = segDist;
    }
  }

  return Number.isFinite(minDistance) ? Math.round(minDistance) : null;
}

async function getDistanceToRouteMeters(routeId, lat, lng) {
  if (!routeId) return null;
  try {
    const geom = await getRouteGeometry(routeId);
    if (!geom) return null;
    const points =
      Array.isArray(geom.roadGeometry) && geom.roadGeometry.length >= 2
        ? geom.roadGeometry
        : geom.stations || [];
    return getDistanceToPolylineMeters(lat, lng, points);
  } catch (err) {
    console.warn(`Route geofence lookup failed for route ${routeId}:`, err.message);
    return null;
  }
}

async function syncTripAfterCheckout(tripId) {
  const remaining = await getRemainingAggregatedTelemetry(tripId);
  const updatePayload =
    remaining.commuterCount > 0 && remaining.lat != null && remaining.lng != null
      ? {
          current_lat: remaining.lat,
          current_lng: remaining.lng,
          current_speed_kmh: remaining.speed,
          active_commuters_count: remaining.commuterCount,
          last_updated: new Date().toISOString(),
        }
      : {
          active_commuters_count: 0,
        };

  await supabase.from('active_trips').update(updatePayload).eq('id', tripId);

  const meta = await getTripMeta(tripId);
  let eta = null;
  if (
    meta?.routeId &&
    remaining.commuterCount > 0 &&
    remaining.lat != null &&
    remaining.lng != null
  ) {
    eta = await calculateNextStationETA(
      meta.routeId,
      remaining.lat,
      remaining.lng,
      remaining.speed,
      meta.direction
    );
  }

  return {
    tripId,
    commuterCount: remaining.commuterCount,
    lat: remaining.lat,
    lng: remaining.lng,
    speed: remaining.speed,
    eta,
  };
}

function createValidationError(message, statusCode, code, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

async function getTripMeta(tripId) {
  const cached = tripMetaCache.get(tripId);
  if (cached) return cached;

  const { data: tripData } = await supabase
    .from('active_trips')
    .select('*')
    .eq('id', tripId)
    .single();

  if (tripData?.route_id) {
    const meta = {
      routeId: tripData.route_id,
      direction: getTripDirection(tripData),
    };
    tripMetaCache.set(tripId, meta);
    return meta;
  }
  return null;
}

async function processTelemetryPing({ tripId, sessionId, lat, lng, speed = 0 }) {
  const safeSession = sessionId || 'web';
  const meta = await getTripMeta(tripId);

  if (meta?.routeId) {
    const distanceFromRouteMeters = await getDistanceToRouteMeters(meta.routeId, lat, lng);
    if (
      distanceFromRouteMeters !== null &&
      distanceFromRouteMeters > AUTO_CHECKOUT_GEOFENCE_METERS
    ) {
      await removeCommuterFromTrip(tripId, safeSession);
      const remainingState = await syncTripAfterCheckout(tripId);
      return {
        ...remainingState,
        autoCheckedOut: true,
        reason: 'OFF_ROUTE',
        distanceFromRouteMeters,
        maxRouteDistanceMeters: AUTO_CHECKOUT_GEOFENCE_METERS,
      };
    }
  }

  const aggregated = await recordAndAggregateTelemetry({
    tripId,
    sessionId: safeSession,
    lat,
    lng,
    speed,
  });
  if (!aggregated) return null;

  let etaInfo = null;
  if (meta?.routeId) {
    etaInfo = await calculateNextStationETA(
      meta.routeId,
      aggregated.lat,
      aggregated.lng,
      aggregated.speed,
      meta.direction
    );
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('active_trips')
    .update({
      current_lat: aggregated.lat,
      current_lng: aggregated.lng,
      current_speed_kmh: aggregated.speed,
      active_commuters_count: aggregated.commuterCount,
      last_updated: nowIso,
    })
    .eq('id', tripId);

  if (error) {
    throw new Error(error.message);
  }

  return {
    tripId,
    ...aggregated,
    eta: etaInfo,
    lastUpdated: nowIso,
  };
}

async function validateTripActionProximity({
  tripId,
  sessionId,
  lat,
  lng,
  sessionMissingMsg,
  selectColumns = 'id, status, current_lat, current_lng',
}) {
  const normalizedSession = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!normalizedSession) {
    throw createValidationError(sessionMissingMsg, 400, 'SESSION_REQUIRED');
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw createValidationError(
      'Live GPS location is required to verify you are near the bus.',
      400,
      'LOCATION_REQUIRED'
    );
  }

  const { data: tripRow, error: tripErr } = await supabase
    .from('active_trips')
    .select(selectColumns)
    .eq('id', tripId)
    .maybeSingle();

  if (tripErr) {
    throw new Error(tripErr.message);
  }
  if (!tripRow || tripRow.status !== 'ACTIVE') {
    throw createValidationError(
      'This bus trip is no longer active.',
      404,
      'TRIP_NOT_ACTIVE'
    );
  }

  let distanceMeters = null;
  if (tripRow.current_lat != null && tripRow.current_lng != null) {
    distanceMeters = geolib.getDistance(
      { latitude: lat, longitude: lng },
      { latitude: tripRow.current_lat, longitude: tripRow.current_lng }
    );

    if (distanceMeters > MAX_VOTE_PROXIMITY_METERS) {
      throw createValidationError(
        `You are ${distanceMeters}m away from this bus. You must be within ${MAX_VOTE_PROXIMITY_METERS}m to report.`,
        403,
        'TOO_FAR_FROM_BUS',
        { distanceMeters, maxDistanceMeters: MAX_VOTE_PROXIMITY_METERS }
      );
    }
  }

  return { normalizedSession, tripRow, distanceMeters };
}

async function processCrowdVote({ tripId, sessionId, crowdLevel, lat, lng }) {
  const normalizedLevel = String(crowdLevel || '').toUpperCase();
  if (!VALID_CROWD_LEVELS.has(normalizedLevel)) {
    throw createValidationError(
      'Invalid crowdLevel. Expected LOW, MODERATE, HIGH, or PACKED.',
      400,
      'INVALID_CROWD_LEVEL'
    );
  }

  const { normalizedSession, distanceMeters } = await validateTripActionProximity({
    tripId,
    sessionId,
    lat,
    lng,
    sessionMissingMsg: 'Session ID is required to submit a crowd vote.',
  });

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const windowStartIso = new Date(nowMs - VOTE_RATE_LIMIT_MS).toISOString();

  // Rate-limit: allow only 1 vote per sessionId per trip within VOTE_RATE_LIMIT_MINUTES
  const { data: existingSessionVote, error: existingVoteErr } = await supabase
    .from('crowd_votes')
    .select('id, crowd_level, voted_at')
    .eq('trip_id', tripId)
    .eq('user_session_id', normalizedSession)
    .gte('voted_at', windowStartIso)
    .order('voted_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingVoteErr) {
    throw new Error(existingVoteErr.message);
  }

  if (existingSessionVote?.voted_at) {
    const votedAtMs = new Date(existingSessionVote.voted_at).getTime();
    const expiresAtMs = Number.isFinite(votedAtMs)
      ? votedAtMs + VOTE_RATE_LIMIT_MS
      : nowMs + VOTE_RATE_LIMIT_MS;
    const retryAfterSeconds = Math.max(1, Math.ceil((expiresAtMs - nowMs) / 1000));
    const retryAfterMinutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));

    throw createValidationError(
      `You already voted on this bus. Please wait ${retryAfterMinutes} minute(s) before voting again.`,
      429,
      'VOTE_RATE_LIMITED',
      {
        retryAfterSeconds,
        retryAfterMinutes,
        nextVoteAt: new Date(expiresAtMs).toISOString(),
        previousCrowdLevel: existingSessionVote.crowd_level,
      }
    );
  }

  const { error: insertError } = await supabase.from('crowd_votes').insert({
    trip_id: tripId,
    user_session_id: normalizedSession,
    crowd_level: normalizedLevel,
    voted_at: nowIso,
  });
  if (insertError) throw new Error(insertError.message);

  const { data: recentVotes } = await supabase
    .from('crowd_votes')
    .select('crowd_level')
    .eq('trip_id', tripId)
    .gte('voted_at', windowStartIso);

  let dominantCrowd = normalizedLevel;
  if (recentVotes && recentVotes.length > 0) {
    const counts = recentVotes.reduce((acc, v) => {
      acc[v.crowd_level] = (acc[v.crowd_level] || 0) + 1;
      return acc;
    }, {});

    dominantCrowd = Object.keys(counts).reduce((a, b) =>
      counts[a] > counts[b] ? a : b
    );
  }

  await supabase
    .from('active_trips')
    .update({ crowd_status: dominantCrowd })
    .eq('id', tripId);

  return {
    tripId,
    crowdStatus: dominantCrowd,
    distanceMeters,
    votedAt: nowIso,
    nextVoteAt: new Date(nowMs + VOTE_RATE_LIMIT_MS).toISOString(),
    cooldownMinutes: VOTE_RATE_LIMIT_MINUTES,
  };
}

function isMissingIncidentColumnError(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return (
    err.code === 'PGRST204' ||
    ((msg.includes('incident_type') || msg.includes('incident_reported_at')) &&
      msg.includes('column'))
  );
}

async function processIncidentReport({ tripId, sessionId, incidentType, lat, lng }) {
  const normalizedIncident = normalizeIncidentType(incidentType);
  if (!normalizedIncident) {
    throw createValidationError(
      'Invalid incidentType. Expected HEAVY_TRAFFIC, BREAKDOWN, or CLEAR.',
      400,
      'INVALID_INCIDENT_TYPE'
    );
  }

  const { normalizedSession, tripRow, distanceMeters } =
    await validateTripActionProximity({
      tripId,
      sessionId,
      lat,
      lng,
      sessionMissingMsg: 'Session ID is required to report an incident.',
      selectColumns: 'id, status, current_lat, current_lng, vehicle_identifier',
    });

  const nowMs = Date.now();
  const cooldownKey = `${tripId}:${normalizedSession}:${normalizedIncident}`;
  const prevReportAt = incidentSessionCooldowns.get(cooldownKey);
  if (
    normalizedIncident !== INCIDENT_TYPES.CLEAR &&
    prevReportAt &&
    nowMs - prevReportAt < INCIDENT_RATE_LIMIT_MS
  ) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((prevReportAt + INCIDENT_RATE_LIMIT_MS - nowMs) / 1000)
    );
    throw createValidationError(
      'You already reported this alert recently.',
      429,
      'INCIDENT_RATE_LIMITED',
      { retryAfterSeconds }
    );
  }

  const nowIso = new Date(nowMs).toISOString();
  const nextIncident =
    normalizedIncident === INCIDENT_TYPES.CLEAR
      ? null
      : { type: normalizedIncident, reportedAt: nowIso };

  let { error: updateErr } = await supabase
    .from('active_trips')
    .update({
      incident_type: nextIncident ? nextIncident.type : null,
      incident_reported_at: nextIncident ? nextIncident.reportedAt : null,
    })
    .eq('id', tripId);

  if (updateErr && isMissingIncidentColumnError(updateErr)) {
    const updatedIdentifier = encodeIncidentTag(
      tripRow.vehicle_identifier,
      nextIncident
    );
    ({ error: updateErr } = await supabase
      .from('active_trips')
      .update({ vehicle_identifier: updatedIdentifier })
      .eq('id', tripId));
  }

  if (updateErr) {
    throw new Error(updateErr.message);
  }

  setCachedTripIncident(tripId, nextIncident);
  if (normalizedIncident === INCIDENT_TYPES.CLEAR) {
    for (const key of incidentSessionCooldowns.keys()) {
      if (key.startsWith(`${tripId}:`)) incidentSessionCooldowns.delete(key);
    }
  } else {
    incidentSessionCooldowns.set(cooldownKey, nowMs);
  }

  return {
    tripId,
    incident: nextIncident,
    distanceMeters,
  };
}

module.exports = {
  VALID_CROWD_LEVELS,
  MAX_VOTE_PROXIMITY_METERS,
  AUTO_CHECKOUT_GEOFENCE_METERS,
  VOTE_RATE_LIMIT_MINUTES,
  VOTE_RATE_LIMIT_MS,
  getDistanceToPolylineMeters,
  getDistanceToRouteMeters,
  syncTripAfterCheckout,
  processTelemetryPing,
  processCrowdVote,
  processIncidentReport,
};
