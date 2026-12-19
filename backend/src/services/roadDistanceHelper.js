const geolib = require('geolib');
const supabase = require('../config/supabase');

const roadGeometryCache = new Map();

function normalizePoint(pt) {
  if (Array.isArray(pt) && pt.length >= 2) {
    const [lat, lng] = pt;
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    return null;
  }
  if (pt && Number.isFinite(pt.lat) && Number.isFinite(pt.lng)) {
    return { lat: pt.lat, lng: pt.lng };
  }
  return null;
}

function buildCumulativePolyline(points) {
  const normalized = [];
  for (const pt of points || []) {
    const n = normalizePoint(pt);
    if (n) normalized.push(n);
  }
  if (normalized.length < 2) return null;

  const cumDist = [0];
  for (let i = 1; i < normalized.length; i++) {
    const segLen = geolib.getDistance(
      { latitude: normalized[i - 1].lat, longitude: normalized[i - 1].lng },
      { latitude: normalized[i].lat, longitude: normalized[i].lng }
    );
    cumDist.push(cumDist[i - 1] + segLen);
  }

  return {
    points: normalized,
    cumDist,
    totalLengthMeters: cumDist[cumDist.length - 1],
  };
}

/**
 * Projects (lat, lng) onto an ordered polyline and returns along-route distance (meters)
 * from the start of the polyline, plus perpendicular distance (meters).
 */
function projectPointOntoPolyline(lat, lng, polylineData) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !polylineData) return null;

  const { points, cumDist, totalLengthMeters } = polylineData;
  if (!points || points.length < 2) return null;

  const latRad = (lat * Math.PI) / 180;
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * Math.cos(latRad);

  let minSqPerp = Infinity;
  let bestAlongMeters = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];

    const ax = (a.lng - lng) * metersPerDegLng;
    const ay = (a.lat - lat) * metersPerDegLat;
    const bx = (b.lng - lng) * metersPerDegLng;
    const by = (b.lat - lat) * metersPerDegLat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }

    const px = ax + t * dx;
    const py = ay + t * dy;
    const sqPerp = px * px + py * py;

    if (sqPerp < minSqPerp) {
      minSqPerp = sqPerp;
      const segGeoLen = cumDist[i + 1] - cumDist[i];
      bestAlongMeters = cumDist[i] + t * segGeoLen;
    }
  }

  return {
    alongMeters: bestAlongMeters,
    perpMeters: Math.round(Math.sqrt(minSqPerp)),
    totalLengthMeters,
  };
}

function setCachedRoadGeometry(routeId, roadGeometry) {
  if (routeId && Array.isArray(roadGeometry) && roadGeometry.length >= 2) {
    roadGeometryCache.set(routeId, roadGeometry);
  }
}

async function getCachedOrDbRoadGeometry(routeId, fallbackStations = []) {
  if (roadGeometryCache.has(routeId)) {
    return roadGeometryCache.get(routeId);
  }

  if (routeId) {
    try {
      const { data } = await supabase
        .from('routes')
        .select('road_geometry')
        .eq('id', routeId)
        .maybeSingle();

      if (Array.isArray(data?.road_geometry) && data.road_geometry.length >= 2) {
        roadGeometryCache.set(routeId, data.road_geometry);
        return data.road_geometry;
      }
    } catch {
      // Fall back to ordered stations
    }
  }

  return Array.isArray(fallbackStations) && fallbackStations.length >= 2
    ? fallbackStations.map((s) => [s.lat, s.lng])
    : [];
}

module.exports = {
  buildCumulativePolyline,
  projectPointOntoPolyline,
  setCachedRoadGeometry,
  getCachedOrDbRoadGeometry,
};
