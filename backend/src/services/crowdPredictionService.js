const supabase = require('../config/supabase');
const { DIRECTIONS, getTripDirection } = require('./directionHelper');

const COLOMBO_OFFSET_MS = 330 * 60 * 1000; // Asia/Colombo UTC+05:30
const DEFAULT_LOOKBACK_DAYS = 30;
const COMMUTER_START_HOUR = 5;
const COMMUTER_END_HOUR = 22;

const CROWD_SCORES = {
  LOW: 1,
  MODERATE: 2,
  HIGH: 3,
  PACKED: 4,
};

function getColomboHour(dateInput = Date.now()) {
  const ms = typeof dateInput === 'number' ? dateInput : new Date(dateInput).getTime();
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + COLOMBO_OFFSET_MS).getUTCHours();
}

function scoreToCrowdLevel(avgScore) {
  if (!Number.isFinite(avgScore)) return null;
  if (avgScore >= 3.35) return 'PACKED';
  if (avgScore >= 2.55) return 'HIGH';
  if (avgScore >= 1.75) return 'MODERATE';
  return 'LOW';
}

function isMissingDirectionColumn(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return err.code === 'PGRST204' || (msg.includes('direction') && msg.includes('column'));
}

/**
 * Pure hourly aggregation over crowd_votes rows into Colombo local hours (0..23).
 */
function computeHourlyCrowdTrends({
  route,
  votes = [],
  direction = 'ALL',
  daysAnalyzed = DEFAULT_LOOKBACK_DAYS,
  nowMs = Date.now(),
}) {
  const buckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    voteCount: 0,
    totalScore: 0,
    counts: { LOW: 0, MODERATE: 0, HIGH: 0, PACKED: 0 },
  }));

  let totalVotes = 0;

  for (const vote of votes) {
    const level = String(vote.crowd_level || '').toUpperCase();
    const score = CROWD_SCORES[level];
    if (!score) continue;

    const hour = getColomboHour(vote.voted_at);
    if (hour === null) continue;

    const bucket = buckets[hour];
    bucket.voteCount += 1;
    bucket.totalScore += score;
    bucket.counts[level] += 1;
    totalVotes += 1;
  }

  const hourly = buckets
    .filter((b) => (b.hour >= COMMUTER_START_HOUR && b.hour <= COMMUTER_END_HOUR) || b.voteCount > 0)
    .map((b) => {
      const avgScore =
        b.voteCount > 0 ? Math.round((b.totalScore / b.voteCount) * 100) / 100 : null;
      return {
        hour: b.hour,
        voteCount: b.voteCount,
        avgScore,
        crowdLevel: scoreToCrowdLevel(avgScore),
        counts: b.counts,
      };
    });

  // Identify peak hour (highest average occupancy; tie-break by vote count)
  let peakBucket = null;
  for (const entry of hourly) {
    if (entry.voteCount === 0 || entry.avgScore === null) continue;
    if (
      !peakBucket ||
      entry.avgScore > peakBucket.avgScore ||
      (entry.avgScore === peakBucket.avgScore && entry.voteCount > peakBucket.voteCount)
    ) {
      peakBucket = entry;
    }
  }

  const currentColomboHour = getColomboHour(nowMs);
  const currentBucket = hourly.find((h) => h.hour === currentColomboHour) || null;

  return {
    route: {
      id: route.id,
      route_code: route.route_code,
      name: route.name,
      origin: route.origin,
      destination: route.destination,
    },
    direction,
    daysAnalyzed,
    totalVotes,
    currentColomboHour,
    currentPrediction:
      currentBucket && currentBucket.voteCount > 0 ? currentBucket : null,
    peakSummary: peakBucket
      ? {
          hour: peakBucket.hour,
          crowdLevel: peakBucket.crowdLevel,
          avgScore: peakBucket.avgScore,
          voteCount: peakBucket.voteCount,
        }
      : null,
    hourly,
  };
}

async function fetchRouteCrowdTrends({
  routeId,
  direction = 'ALL',
  days = DEFAULT_LOOKBACK_DAYS,
}) {
  const safeDays = Math.min(90, Math.max(1, Number(days) || DEFAULT_LOOKBACK_DAYS));
  const dirNorm = String(direction || 'ALL').toUpperCase();
  const effectiveDir =
    dirNorm === DIRECTIONS.OUTBOUND || dirNorm === DIRECTIONS.INBOUND ? dirNorm : 'ALL';

  const { data: routeRow, error: routeErr } = await supabase
    .from('routes')
    .select('id, route_code, name, origin, destination')
    .eq('id', routeId)
    .maybeSingle();

  if (routeErr) throw new Error(routeErr.message);
  if (!routeRow) {
    const err = new Error('Route not found.');
    err.statusCode = 404;
    throw err;
  }

  let { data: tripsData, error: tripsErr } = await supabase
    .from('active_trips')
    .select('id, direction, vehicle_identifier')
    .eq('route_id', routeId);

  if (tripsErr && isMissingDirectionColumn(tripsErr)) {
    ({ data: tripsData, error: tripsErr } = await supabase
      .from('active_trips')
      .select('id, vehicle_identifier')
      .eq('route_id', routeId));
  }

  if (tripsErr) throw new Error(tripsErr.message);

  const matchingTripIds = (tripsData || [])
    .filter((t) => effectiveDir === 'ALL' || getTripDirection(t) === effectiveDir)
    .map((t) => t.id);

  if (matchingTripIds.length === 0) {
    return computeHourlyCrowdTrends({
      route: routeRow,
      votes: [],
      direction: effectiveDir,
      daysAnalyzed: safeDays,
    });
  }

  const sinceIso = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000).toISOString();
  const allVotes = [];
  const CHUNK_SIZE = 200;

  for (let i = 0; i < matchingTripIds.length; i += CHUNK_SIZE) {
    const chunk = matchingTripIds.slice(i, i + CHUNK_SIZE);
    const { data: votesChunk, error: votesErr } = await supabase
      .from('crowd_votes')
      .select('crowd_level, voted_at')
      .in('trip_id', chunk)
      .gte('voted_at', sinceIso);

    if (votesErr) throw new Error(votesErr.message);
    if (votesChunk) allVotes.push(...votesChunk);
  }

  return computeHourlyCrowdTrends({
    route: routeRow,
    votes: allVotes,
    direction: effectiveDir,
    daysAnalyzed: safeDays,
  });
}

module.exports = {
  CROWD_SCORES,
  getColomboHour,
  scoreToCrowdLevel,
  computeHourlyCrowdTrends,
  fetchRouteCrowdTrends,
};
