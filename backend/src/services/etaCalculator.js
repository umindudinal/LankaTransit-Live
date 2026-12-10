const geolib = require('geolib');
const supabase = require('../config/supabase');

const stationsCache = new Map();

async function getStationsForRoute(routeId) {
  if (stationsCache.has(routeId)) {
    return stationsCache.get(routeId);
  }

  const { data, error } = await supabase.rpc('get_route_stations', {
    p_route_id: routeId,
  });

  if (error || !data || data.length === 0) {
    console.error('Error fetching stations for ETA:', error?.message);
    return [];
  }

  stationsCache.set(routeId, data);
  return data;
}

// 1. ඊළඟට එන halt එකට ETA ගණනය කිරීම
async function calculateNextStationETA(routeId, currentLat, currentLng, currentSpeedKmh) {
  const stations = await getStationsForRoute(routeId);
  if (stations.length === 0) return null;

  const currentPos = { latitude: currentLat, longitude: currentLng };

  let nearestIndex = 0;
  let minDistance = Infinity;

  stations.forEach((st, idx) => {
    const dist = geolib.getDistance(currentPos, {
      latitude: st.lat,
      longitude: st.lng,
    });
    if (dist < minDistance) {
      minDistance = dist;
      nearestIndex = idx;
    }
  });

  let nextStation;
  let distanceMeters;

  if (minDistance <= 300 && nearestIndex < stations.length - 1) {
    nextStation = stations[nearestIndex + 1];
    distanceMeters = geolib.getDistance(currentPos, {
      latitude: nextStation.lat,
      longitude: nextStation.lng,
    });
  } else {
    const destination = stations[stations.length - 1];
    const distToDestFromCurrent = geolib.getDistance(currentPos, {
      latitude: destination.lat,
      longitude: destination.lng,
    });
    const distToDestFromNearest = geolib.getDistance(
      { latitude: stations[nearestIndex].lat, longitude: stations[nearestIndex].lng },
      { latitude: destination.lat, longitude: destination.lng }
    );

    if (distToDestFromCurrent < distToDestFromNearest && nearestIndex < stations.length - 1) {
      nextStation = stations[nearestIndex + 1];
    } else {
      nextStation = stations[nearestIndex];
    }

    distanceMeters = geolib.getDistance(currentPos, {
      latitude: nextStation.lat,
      longitude: nextStation.lng,
    });
  }

  const effectiveSpeed = currentSpeedKmh >= 5 ? currentSpeedKmh : 28; // Normal road average speed
  const distanceKm = distanceMeters / 1000;
  const etaMinutes = Math.max(1, Math.round((distanceKm / effectiveSpeed) * 60));

  return {
    nextStationName: nextStation.name,
    distanceKm: Math.round(distanceKm * 10) / 10,
    etaMinutes: distanceMeters <= 250 ? 0 : etaMinutes,
  };
}

// 2. මගියා ඉන්න Bus Halt එකට එන බස් Filter කර ETA ගණනය කිරීම
async function getApproachingBusesForStop(stationName) {
  const { data: trips, error } = await supabase
    .from('active_trips')
    .select('*, routes(*)')
    .eq('status', 'ACTIVE');

  if (error || !trips) return [];

  const approachingBuses = [];

  for (const trip of trips) {
    if (!trip.current_lat || !trip.current_lng) continue;

    const stations = await getStationsForRoute(trip.route_id);
    const targetIndex = stations.findIndex(
      (s) => s.name.toLowerCase() === stationName.toLowerCase()
    );

    if (targetIndex === -1) continue;

    const currentPos = { latitude: trip.current_lat, longitude: trip.current_lng };
    const targetStation = stations[targetIndex];
    const destination = stations[stations.length - 1];

    // බස් එක දැනට ඉන්න තැනට ළඟම halt එක හොයන්න
    let nearestIndex = 0;
    let minDistance = Infinity;
    stations.forEach((st, idx) => {
      const d = geolib.getDistance(currentPos, { latitude: st.lat, longitude: st.lng });
      if (d < minDistance) {
        minDistance = d;
        nearestIndex = idx;
      }
    });

    // බස් එක දැනටමත් මගියා ඉන්න halt එක පහු කරලා ගිහින් නම් skip කරන්න
    const distBusToDest = geolib.getDistance(currentPos, {
      latitude: destination.lat,
      longitude: destination.lng,
    });
    const distTargetToDest = geolib.getDistance(
      { latitude: targetStation.lat, longitude: targetStation.lng },
      { latitude: destination.lat, longitude: destination.lng }
    );

    // මීටර් 200කට වඩා පහු වෙලා ගිහින් නම් බස් එක ගිහින් ඉවරයි
    if (distBusToDest < distTargetToDest - 200) {
      continue;
    }

    const distanceMeters = geolib.getDistance(currentPos, {
      latitude: targetStation.lat,
      longitude: targetStation.lng,
    });

    const effectiveSpeed = trip.current_speed_kmh >= 5 ? trip.current_speed_kmh : 28;
    const distanceKm = Math.round((distanceMeters / 1000) * 10) / 10;
    const etaMinutes =
      distanceMeters <= 200 ? 0 : Math.max(1, Math.round((distanceKm / effectiveSpeed) * 60));

    approachingBuses.push({
      ...trip,
      stopEta: {
        stationName: targetStation.name,
        distanceKm,
        etaMinutes,
        stopsAway: Math.max(0, targetIndex - nearestIndex),
      },
    });
  }

  // අඩුම වෙලාවකින් එන බස් එක උඩටම එන විදියට sort කිරීම
  return approachingBuses.sort((a, b) => a.stopEta.etaMinutes - b.stopEta.etaMinutes);
}

module.exports = { getStationsForRoute, calculateNextStationETA, getApproachingBusesForStop };