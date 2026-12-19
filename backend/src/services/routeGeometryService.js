const supabase = require('../config/supabase');
const { getStationsForRoute } = require('./etaCalculator');
const { setCachedRoadGeometry } = require('./roadDistanceHelper');

const geometryMemoryCache = new Map();

function sampleWaypoints(stations, maxPoints = 25) {
  if (stations.length <= maxPoints) return stations;
  const sampled = [];
  const step = (stations.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    sampled.push(stations[Math.round(i * step)]);
  }
  return sampled;
}

async function queryOsrmSegment(waypoints) {
  if (waypoints.length < 2) {
    return waypoints.map((s) => [s.lat, s.lng]);
  }
  const coordsString = waypoints.map((s) => `${s.lng},${s.lat}`).join(';');
  const res = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${coordsString}?overview=full&geometries=geojson`,
    { headers: { 'User-Agent': 'LankaTransit-Live/1.0' } }
  );
  if (!res.ok) {
    throw new Error(`OSRM HTTP ${res.status}`);
  }
  const json = await res.json();
  if (json.routes?.length > 0) {
    return json.routes[0].geometry.coordinates.map(([lng, lat]) => [
      Number(lat.toFixed(6)),
      Number(lng.toFixed(6)),
    ]);
  }
  return waypoints.map((s) => [s.lat, s.lng]);
}

async function computeOsrmPolyline(stations) {
  const fallback = stations.map((s) => [s.lat, s.lng]);
  if (stations.length < 2) return { points: fallback, isFallback: true };

  try {
    const mIdx = stations.findIndex(
      (s) => s.name.trim().toLowerCase() === 'maharagama'
    );

    // Handle eastbound-only Old Road tag in Maharagama for westbound routes (138, 280)
    if (
      mIdx > 0 &&
      mIdx < stations.length - 1 &&
      stations[mIdx - 1].lng > stations[mIdx].lng
    ) {
      const prevIdx = mIdx - 1;
      const nextIdx = mIdx + 1;

      const tasks = [];
      if (prevIdx > 0) {
        tasks.push(queryOsrmSegment(sampleWaypoints(stations.slice(0, prevIdx + 1), 18)));
      } else {
        tasks.push(Promise.resolve([]));
      }

      tasks.push(
        queryOsrmSegment([stations[nextIdx], stations[mIdx], stations[prevIdx]]).then(
          (pts) => [...pts].reverse()
        )
      );

      if (nextIdx < stations.length - 1) {
        tasks.push(queryOsrmSegment(sampleWaypoints(stations.slice(nextIdx), 15)));
      } else {
        tasks.push(Promise.resolve([]));
      }

      const [seg1, seg2, seg3] = await Promise.all(tasks);
      const merged = [...seg1, ...seg2.slice(seg1.length > 0 ? 1 : 0), ...seg3.slice(1)];
      return merged.length >= 2
        ? { points: merged, isFallback: false }
        : { points: fallback, isFallback: true };
    }

    const points = await queryOsrmSegment(sampleWaypoints(stations, 25));
    return { points, isFallback: false };
  } catch (err) {
    console.warn('OSRM geometry computation failed, using straight fallback:', err.message);
    return { points: fallback, isFallback: true };
  }
}

function isMissingRoadGeometryColumn(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return err.code === 'PGRST204' || (msg.includes('road_geometry') && msg.includes('column'));
}

async function persistGeometryToDb(routeId, roadGeometry) {
  const { error } = await supabase
    .from('routes')
    .update({ road_geometry: roadGeometry })
    .eq('id', routeId);

  if (error && !isMissingRoadGeometryColumn(error)) {
    console.warn(`Could not persist geometry for route ${routeId}:`, error.message);
    return false;
  }
  return !error;
}

/**
 * Returns { routeId, routeCode, stations, roadGeometry, source }
 * Reads from memory -> Supabase routes.road_geometry -> OSRM (with write-through cache).
 */
async function getRouteGeometry(routeId, { forceRefresh = false } = {}) {
  if (!forceRefresh && geometryMemoryCache.has(routeId)) {
    return geometryMemoryCache.get(routeId);
  }

  const [{ data: routeRow, error: routeErr }, stations] = await Promise.all([
    supabase.from('routes').select('*').eq('id', routeId).maybeSingle(),
    getStationsForRoute(routeId),
  ]);

  if (routeErr) {
    throw new Error(routeErr.message);
  }
  if (!routeRow) {
    return null;
  }

  const dbGeometry = routeRow.road_geometry;
  if (!forceRefresh && Array.isArray(dbGeometry) && dbGeometry.length >= 2) {
    const payload = {
      routeId,
      routeCode: routeRow.route_code,
      stations,
      roadGeometry: dbGeometry,
      source: 'db',
    };
    geometryMemoryCache.set(routeId, payload);
    setCachedRoadGeometry(routeId, dbGeometry);
    return payload;
  }

  const { points, isFallback } = await computeOsrmPolyline(stations);
  if (!isFallback) {
    await persistGeometryToDb(routeId, points);
    setCachedRoadGeometry(routeId, points);
  }

  const payload = {
    routeId,
    routeCode: routeRow.route_code,
    stations,
    roadGeometry: points,
    source: isFallback ? 'fallback' : 'osrm',
  };

  if (!isFallback) {
    geometryMemoryCache.set(routeId, payload);
  }

  return payload;
}

module.exports = {
  getRouteGeometry,
  computeOsrmPolyline,
  persistGeometryToDb,
};
