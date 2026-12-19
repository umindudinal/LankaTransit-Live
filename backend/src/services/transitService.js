const supabase = require('../config/supabase');
const {
  addCommuterPing,
  calculateAggregatedTelemetry,
} = require('./telemetryAggregator');
const { calculateNextStationETA } = require('./etaCalculator');
const { getTripDirection } = require('./directionHelper');

const VALID_CROWD_LEVELS = new Set(['LOW', 'MODERATE', 'HIGH', 'PACKED']);
const tripMetaCache = new Map();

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
  addCommuterPing(tripId, sessionId || 'web', { lat, lng, speed });

  const aggregated = calculateAggregatedTelemetry(tripId);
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

async function processCrowdVote({ tripId, sessionId, crowdLevel }) {
  const normalizedLevel = String(crowdLevel || '').toUpperCase();
  if (!VALID_CROWD_LEVELS.has(normalizedLevel)) {
    throw new Error('Invalid crowdLevel. Expected LOW, MODERATE, HIGH, or PACKED.');
  }

  const { error: insertError } = await supabase.from('crowd_votes').insert({
    trip_id: tripId,
    user_session_id: sessionId || 'web',
    crowd_level: normalizedLevel,
  });

  if (insertError) {
    throw new Error(insertError.message);
  }

  const fifteenMinsAgo = new Date(Date.now() - 15 * 60000).toISOString();
  const { data: recentVotes } = await supabase
    .from('crowd_votes')
    .select('crowd_level')
    .eq('trip_id', tripId)
    .gte('voted_at', fifteenMinsAgo);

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
  };
}

module.exports = {
  VALID_CROWD_LEVELS,
  processTelemetryPing,
  processCrowdVote,
};
