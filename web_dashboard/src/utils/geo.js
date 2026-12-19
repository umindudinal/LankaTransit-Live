/**
 * Returns straight-line Haversine distance in meters between two lat/lng points.
 */
export function getDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Shortest distance in meters from (lat, lng) to a polyline of [lat, lng] or { lat, lng } points.
 */
export function getDistanceToPolylineMeters(lat, lng, points) {
  if (!Array.isArray(points) || points.length < 2) return null;

  const latRad = (lat * Math.PI) / 180;
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * Math.cos(latRad);

  const toXY = (pt) => {
    const pLat = Array.isArray(pt) ? pt[0] : pt?.lat;
    const pLng = Array.isArray(pt) ? pt[1] : pt?.lng;
    if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) return null;
    return {
      x: (pLng - lng) * metersPerDegLng,
      y: (pLat - lat) * metersPerDegLat,
    };
  };

  let minSqDist = Infinity;

  for (let i = 0; i < points.length - 1; i++) {
    const a = toXY(points[i]);
    const b = toXY(points[i + 1]);
    if (!a || !b) continue;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;

    let projX = a.x;
    let projY = a.y;
    if (lenSq > 0) {
      const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lenSq));
      projX = a.x + t * dx;
      projY = a.y + t * dy;
    }

    const sqDist = projX * projX + projY * projY;
    if (sqDist < minSqDist) {
      minSqDist = sqDist;
    }
  }

  return Number.isFinite(minSqDist) ? Math.round(Math.sqrt(minSqDist)) : null;
}
