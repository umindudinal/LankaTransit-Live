const geolib = require('geolib');
const supabase = require('../config/supabase');
const { recordAndAggregateTelemetry } = require('./telemetryAggregator');
const { calculateNextStationETA } = require('./etaCalculator');
const { getTripDirection } = require('./directionHelper');

const VALID_CROWD_LEVELS = new Set(['LOW', 'MODERATE', 'HIGH', 'PACKED']);
const MAX_VOTE_PROXIMITY_METERS = 500;
const VOTE_RATE_LIMIT_MINUTES = 15;
const VOTE_RATE_LIMIT_MS = VOTE_RATE_LIMIT_MINUTES * 60 * 1000;
const tripMetaCache = new Map();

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
  const aggregated = await recordAndAggregateTelemetry({
    tripId,
    sessionId: sessionId || 'web',
    lat,
    lng,
    speed,
  });
  if (!aggregated) return null;

  const meta = await getTripMeta(tripId);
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

  const { error } = await supabase
    .from('active_trips')
    .update({
      current_lat: aggregated.lat,
      current_lng: aggregated.lng,
      current_speed_kmh: aggregated.speed,
      active_commuters_count: aggregated.commuterCount,
      last_updated: new Date().toISOString(),
    })
    .eq('id', tripId);

  if (error) {
    throw new Error(error.message);
  }

  return {
    tripId,
    ...aggregated,
    eta: etaInfo,
  };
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

  const normalizedSession = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!normalizedSession) {
    throw createValidationError(
      'Session ID is required to submit a crowd vote.',
      400,
      'SESSION_REQUIRED'
    );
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
    .select('id, status, current_lat, current_lng')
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
        `You are ${distanceMeters}m away from this bus. You must be within ${MAX_VOTE_PROXIMITY_METERS}m to vote.`,
        403,
        'TOO_FAR_FROM_BUS',
        { distanceMeters, maxDistanceMeters: MAX_VOTE_PROXIMITY_METERS }
      );
    }
  }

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

module.exports = {
  VALID_CROWD_LEVELS,
  MAX_VOTE_PROXIMITY_METERS,
  VOTE_RATE_LIMIT_MINUTES,
  VOTE_RATE_LIMIT_MS,
  processTelemetryPing,
  processCrowdVote,
};
