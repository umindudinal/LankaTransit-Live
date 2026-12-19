const geolib = require('geolib');
const supabase = require('../config/supabase');

const PING_TTL_MS = 45000;
const OUTLIER_RADIUS_METERS = 300;
const DB_PURGE_AGE_MS = 5 * 60 * 1000;

// In-memory fallback store: { tripId: Map<sessionId, { latitude, longitude, speed, timestamp }> }
const activeTripPings = new Map();

function isMissingTripPingsTable(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    (msg.includes('trip_pings') && (msg.includes('does not exist') || msg.includes('schema cache')))
  );
}

function addCommuterPing(tripId, sessionId, data) {
  if (!activeTripPings.has(tripId)) {
    activeTripPings.set(tripId, new Map());
  }
  const tripMap = activeTripPings.get(tripId);
  tripMap.set(sessionId, {
    latitude: data.lat,
    longitude: data.lng,
    speed: data.speed || 0,
    timestamp: Date.now(),
  });
}

function removeCommuter(tripId, sessionId) {
  if (activeTripPings.has(tripId)) {
    activeTripPings.get(tripId).delete(sessionId);
    if (activeTripPings.get(tripId).size === 0) {
      activeTripPings.delete(tripId);
    }
  }
}

function aggregateValidPings(validPings) {
  if (!validPings || validPings.length === 0) return null;

  const initialCenter = geolib.getCenter(validPings);
  const filteredPings = validPings.filter((ping) => {
    const distance = geolib.getDistance(initialCenter, ping);
    return distance <= OUTLIER_RADIUS_METERS;
  });

  const finalPings = filteredPings.length > 0 ? filteredPings : validPings;
  const accurateCenter = geolib.getCenter(finalPings);
  const avgSpeed =
    finalPings.reduce((sum, p) => sum + (p.speed || 0), 0) / finalPings.length;

  return {
    lat: accurateCenter.latitude,
    lng: accurateCenter.longitude,
    speed: Math.round(avgSpeed * 10) / 10,
    commuterCount: finalPings.length,
  };
}

function calculateAggregatedTelemetry(tripId) {
  const tripMap = activeTripPings.get(tripId);
  if (!tripMap || tripMap.size === 0) return null;

  const now = Date.now();
  const validPings = [];

  for (const [sessionId, ping] of tripMap.entries()) {
    if (now - ping.timestamp > PING_TTL_MS) {
      tripMap.delete(sessionId);
    } else {
      validPings.push(ping);
    }
  }

  return aggregateValidPings(validPings);
}

/**
 * Persists a commuter GPS ping to Supabase `trip_pings` (with in-memory fallback)
 * and aggregates all non-stale pings across serverless instances.
 */
async function recordAndAggregateTelemetry({ tripId, sessionId, lat, lng, speed = 0 }) {
  const safeSession = sessionId || 'web';
  const safeSpeed = Number.isFinite(speed) && speed >= 0 ? speed : 0;

  addCommuterPing(tripId, safeSession, { lat, lng, speed: safeSpeed });

  const nowIso = new Date().toISOString();
  const cutoffIso = new Date(Date.now() - PING_TTL_MS).toISOString();

  const { error: upsertErr } = await supabase.from('trip_pings').upsert(
    {
      trip_id: tripId,
      session_id: safeSession,
      lat,
      lng,
      speed: safeSpeed,
      pinged_at: nowIso,
    },
    { onConflict: 'trip_id,session_id' }
  );

  if (upsertErr) {
    if (!isMissingTripPingsTable(upsertErr)) {
      console.warn('trip_pings upsert fallback:', upsertErr.message);
    }
    return {
      ...calculateAggregatedTelemetry(tripId),
      storage: 'memory',
    };
  }

  const { data: recentRows, error: fetchErr } = await supabase
    .from('trip_pings')
    .select('lat, lng, speed')
    .eq('trip_id', tripId)
    .gte('pinged_at', cutoffIso);

  if (fetchErr || !recentRows || recentRows.length === 0) {
    return {
      ...calculateAggregatedTelemetry(tripId),
      storage: 'memory',
    };
  }

  // Opportunistically clean old pings for this trip
  const purgeCutoffIso = new Date(Date.now() - DB_PURGE_AGE_MS).toISOString();
  supabase
    .from('trip_pings')
    .delete()
    .eq('trip_id', tripId)
    .lt('pinged_at', purgeCutoffIso)
    .then(() => {});

  const validPings = recentRows.map((row) => ({
    latitude: row.lat,
    longitude: row.lng,
    speed: row.speed || 0,
  }));

  return {
    ...aggregateValidPings(validPings),
    storage: 'supabase',
  };
}

async function getRemainingAggregatedTelemetry(tripId) {
  const cutoffIso = new Date(Date.now() - PING_TTL_MS).toISOString();
  const { data: recentRows, error } = await supabase
    .from('trip_pings')
    .select('lat, lng, speed')
    .eq('trip_id', tripId)
    .gte('pinged_at', cutoffIso);

  if (!error && recentRows) {
    if (recentRows.length === 0) {
      const mem = calculateAggregatedTelemetry(tripId);
      return mem || { commuterCount: 0, lat: null, lng: null, speed: null };
    }
    const validPings = recentRows.map((row) => ({
      latitude: row.lat,
      longitude: row.lng,
      speed: row.speed || 0,
    }));
    return {
      ...aggregateValidPings(validPings),
      storage: 'supabase',
    };
  }

  const mem = calculateAggregatedTelemetry(tripId);
  return mem || { commuterCount: 0, lat: null, lng: null, speed: null };
}

async function removeCommuterFromTrip(tripId, sessionId) {
  removeCommuter(tripId, sessionId);
  if (!tripId || !sessionId) return;

  const { error } = await supabase
    .from('trip_pings')
    .delete()
    .eq('trip_id', tripId)
    .eq('session_id', sessionId);

  if (error && !isMissingTripPingsTable(error)) {
    console.warn('trip_pings checkout cleanup error:', error.message);
  }
}

async function purgePingsForTrips(tripIds) {
  if (!Array.isArray(tripIds) || tripIds.length === 0) return;
  for (const id of tripIds) {
    activeTripPings.delete(id);
  }

  const { error } = await supabase
    .from('trip_pings')
    .delete()
    .in('trip_id', tripIds);

  if (error && !isMissingTripPingsTable(error)) {
    console.warn('trip_pings purge error:', error.message);
  }
}

module.exports = {
  addCommuterPing,
  removeCommuter,
  calculateAggregatedTelemetry,
  aggregateValidPings,
  recordAndAggregateTelemetry,
  getRemainingAggregatedTelemetry,
  removeCommuterFromTrip,
  purgePingsForTrips,
};
