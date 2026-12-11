export function sampleWaypoints(stations, maxPoints = 25) {
  if (stations.length <= maxPoints) return stations;
  const sampled = [];
  const step = (stations.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    sampled.push(stations[Math.round(i * step)]);
  }
  return sampled;
}

async function queryOsrmSegment(waypoints, axios) {
  if (waypoints.length < 2) {
    return waypoints.map((s) => [s.lat, s.lng]);
  }
  const coordsString = waypoints.map((s) => `${s.lng},${s.lat}`).join(';');
  const osrmRes = await axios.get(
    `https://router.project-osrm.org/route/v1/driving/${coordsString}?overview=full&geometries=geojson`
  );
  if (osrmRes.data.routes?.length > 0) {
    return osrmRes.data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]);
  }
  return waypoints.map((s) => [s.lat, s.lng]);
}

/**
 * Fetches an OSRM road-aligned polyline for ordered route stations.
 * Handles the eastbound-only Old Road tag in Maharagama so westbound routes
 * (138, 280) follow Old Road cleanly without a U-turn loop.
 */
export async function fetchRoadAlignedPolyline(stations, axios) {
  const fallback = stations.map((s) => [s.lat, s.lng]);
  if (stations.length < 2) return fallback;

  try {
    const mIdx = stations.findIndex(
      (s) => s.name.trim().toLowerCase() === 'maharagama'
    );

    if (
      mIdx > 0 &&
      mIdx < stations.length - 1 &&
      stations[mIdx - 1].lng > stations[mIdx].lng
    ) {
      const prevIdx = mIdx - 1;
      const nextIdx = mIdx + 1;

      const tasks = [];
      if (prevIdx > 0) {
        tasks.push(queryOsrmSegment(sampleWaypoints(stations.slice(0, prevIdx + 1), 18), axios));
      } else {
        tasks.push(Promise.resolve([]));
      }

      tasks.push(
        queryOsrmSegment([stations[nextIdx], stations[mIdx], stations[prevIdx]], axios).then(
          (pts) => [...pts].reverse()
        )
      );

      if (nextIdx < stations.length - 1) {
        tasks.push(queryOsrmSegment(sampleWaypoints(stations.slice(nextIdx), 15), axios));
      } else {
        tasks.push(Promise.resolve([]));
      }

      const [seg1, seg2, seg3] = await Promise.all(tasks);
      const merged = [...seg1, ...seg2.slice(seg1.length > 0 ? 1 : 0), ...seg3.slice(1)];
      return merged.length >= 2 ? merged : fallback;
    }

    return await queryOsrmSegment(sampleWaypoints(stations, 25), axios);
  } catch {
    return fallback;
  }
}
