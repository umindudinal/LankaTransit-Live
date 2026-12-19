const geolib = require('geolib');
const supabase = require('../config/supabase');
const { DIRECTIONS, getTripDirection } = require('./directionHelper');
const { getStationsForRoute } = require('./etaCalculator');

const MAX_TRANSFER_WALK_METERS = 350;

function normalizeText(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function stationMatchesQuery(stationName, queryNorm) {
  if (!queryNorm) return false;
  const nameNorm = normalizeText(stationName);
  return nameNorm === queryNorm || nameNorm.includes(queryNorm);
}

function matchRank(stationName, queryNorm) {
  const nameNorm = normalizeText(stationName);
  if (nameNorm === queryNorm) return 0;
  if (nameNorm.startsWith(queryNorm)) return 1;
  return 2;
}

function pickBestStationIndices(stations, origQueryNorm, destQueryNorm) {
  const origIndices = [];
  const destIndices = [];

  stations.forEach((st, idx) => {
    if (stationMatchesQuery(st.name, origQueryNorm)) origIndices.push(idx);
    if (stationMatchesQuery(st.name, destQueryNorm)) destIndices.push(idx);
  });

  let best = null;
  for (const oi of origIndices) {
    for (const di of destIndices) {
      if (oi === di) continue;
      const stopCount = Math.abs(di - oi);
      const score =
        matchRank(stations[oi].name, origQueryNorm) * 100 +
        matchRank(stations[di].name, destQueryNorm) * 100 +
        stopCount;

      if (!best || score < best.score) {
        best = { originIdx: oi, destIdx: di, stopCount, score };
      }
    }
  }
  return best;
}

function sliceStopsBetween(stations, fromIdx, toIdx) {
  if (fromIdx <= toIdx) {
    return stations.slice(fromIdx, toIdx + 1);
  }
  return stations.slice(toIdx, fromIdx + 1).reverse();
}

function countLiveBuses(activeTrips, routeId, direction) {
  let count = 0;
  for (const trip of activeTrips) {
    if (trip.route_id === routeId && getTripDirection(trip) === direction) {
      count += 1;
    }
  }
  return count;
}

function toStationSummary(st) {
  return {
    id: st.id,
    name: st.name,
    lat: st.lat,
    lng: st.lng,
    sequence_order: st.sequence_order,
  };
}

function toRouteSummary(route) {
  return {
    id: route.id,
    route_code: route.route_code,
    name: route.name,
    transit_type: route.transit_type,
    origin: route.origin,
    destination: route.destination,
  };
}

/**
 * Pure route-finding engine across routes, ordered stations, and live active trips.
 */
function computeRouteMatches({ routes, stations, activeTrips = [], origin, destination }) {
  const origNorm = normalizeText(origin);
  const destNorm = normalizeText(destination);

  if (!origNorm || !destNorm) {
    const err = new Error('Both origin and destination bus stops are required.');
    err.statusCode = 400;
    throw err;
  }

  if (origNorm === destNorm) {
    const err = new Error('Origin and destination stops must be different.');
    err.statusCode = 400;
    throw err;
  }

  const stationsByRoute = new Map();
  for (const st of stations) {
    if (!stationsByRoute.has(st.route_id)) {
      stationsByRoute.set(st.route_id, []);
    }
    stationsByRoute.get(st.route_id).push(st);
  }
  for (const list of stationsByRoute.values()) {
    list.sort((a, b) => a.sequence_order - b.sequence_order);
  }

  const direct = [];
  const originLegs = [];
  const destLegs = [];

  for (const route of routes) {
    const routeStations = stationsByRoute.get(route.id) || [];
    if (routeStations.length < 2) continue;

    // 1. Check direct connection on this route
    const directPair = pickBestStationIndices(routeStations, origNorm, destNorm);
    if (directPair) {
      const direction =
        directPair.destIdx > directPair.originIdx
          ? DIRECTIONS.OUTBOUND
          : DIRECTIONS.INBOUND;
      const towards =
        direction === DIRECTIONS.OUTBOUND ? route.destination : route.origin;
      const stopsSlice = sliceStopsBetween(
        routeStations,
        directPair.originIdx,
        directPair.destIdx
      );

      direct.push({
        type: 'DIRECT',
        route: toRouteSummary(route),
        direction,
        towards,
        originStop: toStationSummary(routeStations[directPair.originIdx]),
        destinationStop: toStationSummary(routeStations[directPair.destIdx]),
        stopCount: directPair.stopCount,
        stops: stopsSlice.map((s) => s.name),
        liveBusCount: countLiveBuses(activeTrips, route.id, direction),
      });
    }

    // 2. Collect candidate origin & destination indices for 1-transfer search
    const origMatches = [];
    const destMatches = [];
    routeStations.forEach((st, idx) => {
      if (stationMatchesQuery(st.name, origNorm)) origMatches.push(idx);
      if (stationMatchesQuery(st.name, destNorm)) destMatches.push(idx);
    });

    if (origMatches.length > 0) {
      origMatches.sort(
        (a, b) =>
          matchRank(routeStations[a].name, origNorm) -
          matchRank(routeStations[b].name, origNorm)
      );
      originLegs.push({ route, stations: routeStations, idx: origMatches[0] });
    }
    if (destMatches.length > 0) {
      destMatches.sort(
        (a, b) =>
          matchRank(routeStations[a].name, destNorm) -
          matchRank(routeStations[b].name, destNorm)
      );
      destLegs.push({ route, stations: routeStations, idx: destMatches[0] });
    }
  }

  direct.sort((a, b) => {
    if (b.liveBusCount !== a.liveBusCount) return b.liveBusCount - a.liveBusCount;
    return a.stopCount - b.stopCount;
  });

  const directRouteIds = new Set(direct.map((d) => d.route.id));
  const transfers = [];

  for (const legA of originLegs) {
    if (directRouteIds.has(legA.route.id)) continue;

    for (const legB of destLegs) {
      if (legA.route.id === legB.route.id || directRouteIds.has(legB.route.id)) {
        continue;
      }

      let bestTransfer = null;

      for (let i = 0; i < legA.stations.length; i++) {
        if (i === legA.idx) continue;
        const stA = legA.stations[i];

        for (let j = 0; j < legB.stations.length; j++) {
          if (j === legB.idx) continue;
          const stB = legB.stations[j];

          const exactName = normalizeText(stA.name) === normalizeText(stB.name);
          let walkMeters = 0;
          if (!exactName) {
            if (
              !Number.isFinite(stA.lat) ||
              !Number.isFinite(stA.lng) ||
              !Number.isFinite(stB.lat) ||
              !Number.isFinite(stB.lng)
            ) {
              continue;
            }
            walkMeters = geolib.getDistance(
              { latitude: stA.lat, longitude: stA.lng },
              { latitude: stB.lat, longitude: stB.lng }
            );
            if (walkMeters > MAX_TRANSFER_WALK_METERS) continue;
          }

          const leg1Stops = Math.abs(i - legA.idx);
          const leg2Stops = Math.abs(legB.idx - j);
          const totalStops = leg1Stops + leg2Stops;
          const score = totalStops + Math.round(walkMeters / 80);

          if (!bestTransfer || score < bestTransfer.score) {
            bestTransfer = {
              idxA: i,
              idxB: j,
              stA,
              stB,
              leg1Stops,
              leg2Stops,
              totalStops,
              walkMeters,
              score,
            };
          }
        }
      }

      if (bestTransfer) {
        const dirA =
          bestTransfer.idxA > legA.idx ? DIRECTIONS.OUTBOUND : DIRECTIONS.INBOUND;
        const dirB =
          legB.idx > bestTransfer.idxB ? DIRECTIONS.OUTBOUND : DIRECTIONS.INBOUND;
        const liveA = countLiveBuses(activeTrips, legA.route.id, dirA);
        const liveB = countLiveBuses(activeTrips, legB.route.id, dirB);

        transfers.push({
          type: 'TRANSFER',
          totalStops: bestTransfer.totalStops,
          walkMeters: bestTransfer.walkMeters,
          totalLiveBuses: liveA + liveB,
          score: bestTransfer.score,
          legs: [
            {
              route: toRouteSummary(legA.route),
              direction: dirA,
              towards:
                dirA === DIRECTIONS.OUTBOUND
                  ? legA.route.destination
                  : legA.route.origin,
              originStop: toStationSummary(legA.stations[legA.idx]),
              destinationStop: toStationSummary(bestTransfer.stA),
              stopCount: bestTransfer.leg1Stops,
              liveBusCount: liveA,
            },
            {
              route: toRouteSummary(legB.route),
              direction: dirB,
              towards:
                dirB === DIRECTIONS.OUTBOUND
                  ? legB.route.destination
                  : legB.route.origin,
              originStop: toStationSummary(bestTransfer.stB),
              destinationStop: toStationSummary(legB.stations[legB.idx]),
              stopCount: bestTransfer.leg2Stops,
              liveBusCount: liveB,
            },
          ],
        });
      }
    }
  }

  transfers.sort((a, b) => {
    if (b.totalLiveBuses !== a.totalLiveBuses) return b.totalLiveBuses - a.totalLiveBuses;
    if (a.score !== b.score) return a.score - b.score;
    return a.totalStops - b.totalStops;
  });

  return {
    origin: String(origin).trim(),
    destination: String(destination).trim(),
    direct,
    transfers: transfers.slice(0, 4).map(({ score: _score, ...rest }) => rest),
  };
}

function isMissingDirectionColumn(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return err.code === 'PGRST204' || (msg.includes('direction') && msg.includes('column'));
}

async function findRoutesBetweenStops({ origin, destination }) {
  const routesRes = await supabase
    .from('routes')
    .select('*')
    .order('route_code', { ascending: true });
  if (routesRes.error) throw new Error(routesRes.error.message);

  const routes = routesRes.data || [];

  let { data: activeTripsData, error: tripsErr } = await supabase
    .from('active_trips')
    .select('id, route_id, vehicle_identifier, direction, status')
    .eq('status', 'ACTIVE');

  if (tripsErr && isMissingDirectionColumn(tripsErr)) {
    ({ data: activeTripsData, error: tripsErr } = await supabase
      .from('active_trips')
      .select('id, route_id, vehicle_identifier, status')
      .eq('status', 'ACTIVE'));
  }
  if (tripsErr) throw new Error(tripsErr.message);

  // Fetch route stations via PostGIS get_route_stations RPC (extracts lat/lng)
  const stationLists = await Promise.all(
    routes.map(async (r) => {
      const list = await getStationsForRoute(r.id);
      return (list || []).map((st) => ({ ...st, route_id: r.id }));
    })
  );

  return computeRouteMatches({
    routes,
    stations: stationLists.flat(),
    activeTrips: activeTripsData || [],
    origin,
    destination,
  });
}

module.exports = {
  MAX_TRANSFER_WALK_METERS,
  computeRouteMatches,
  findRoutesBetweenStops,
};
