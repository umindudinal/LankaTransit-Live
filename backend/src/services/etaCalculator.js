const geolib = require('geolib');
const supabase = require('../config/supabase');
const {
  DIRECTIONS,
  normalizeDirection,
  enrichTripWithDirection,
  orderStationsForDirection,
} = require('./directionHelper');
const {
  buildCumulativePolyline,
  projectPointOntoPolyline,
  getCachedOrDbRoadGeometry,
} = require('./roadDistanceHelper');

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

async function getDirectionPolylineData(routeId, rawStations, direction) {
  const orderedStations = orderStationsForDirection(rawStations, direction);
  const baseGeometry = await getCachedOrDbRoadGeometry(routeId, rawStations);
  const orientedPoints =
    baseGeometry.length >= 2
      ? normalizeDirection(direction) === DIRECTIONS.INBOUND
        ? [...baseGeometry].reverse()
        : baseGeometry
      : orderedStations.map((s) => [s.lat, s.lng]);

  return {
    orderedStations,
    polylineData: buildCumulativePolyline(orientedPoints),
  };
}

function findNearestStation(stations, currentPos) {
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

  return { nearestIndex, minDistance };
}

function computeRoadDistanceMeters(polylineData, fromPos, toPos) {
  const straightFallback = geolib.getDistance(
    { latitude: fromPos.latitude, longitude: fromPos.longitude },
    { latitude: toPos.latitude, longitude: toPos.longitude }
  );

  if (!polylineData) return straightFallback;

  const fromProj = projectPointOntoPolyline(
    fromPos.latitude,
    fromPos.longitude,
    polylineData
  );
  const toProj = projectPointOntoPolyline(
    toPos.latitude,
    toPos.longitude,
    polylineData
  );

  if (!fromProj || !toProj) return straightFallback;
  const alongDelta = toProj.alongMeters - fromProj.alongMeters;
  if (alongDelta < 0) return straightFallback;

  return Math.round(alongDelta);
}

// 1. ඊළඟට එන halt එකට ETA ගණනය කිරීම (road-distance & direction-aware)
async function calculateNextStationETA(
  routeId,
  currentLat,
  currentLng,
  currentSpeedKmh,
  direction = DIRECTIONS.OUTBOUND
) {
  const rawStations = await getStationsForRoute(routeId);
  if (rawStations.length === 0) return null;

  const { orderedStations: stations, polylineData } =
    await getDirectionPolylineData(routeId, rawStations, direction);
  if (stations.length === 0) return null;

  const currentPos = { latitude: currentLat, longitude: currentLng };
  const { nearestIndex, minDistance } = findNearestStation(stations, currentPos);

  const busProj = polylineData
    ? projectPointOntoPolyline(currentLat, currentLng, polylineData)
    : null;

  let nextStation;
  if (minDistance <= 300 && nearestIndex < stations.length - 1) {
    nextStation = stations[nearestIndex + 1];
  } else if (busProj && polylineData) {
    const aheadStation = stations.find((st) => {
      const stProj = projectPointOntoPolyline(st.lat, st.lng, polylineData);
      return stProj && stProj.alongMeters > busProj.alongMeters + 50;
    });
    nextStation = aheadStation || stations[stations.length - 1];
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

    if (
      distToDestFromCurrent < distToDestFromNearest &&
      nearestIndex < stations.length - 1
    ) {
      nextStation = stations[nearestIndex + 1];
    } else {
      nextStation = stations[nearestIndex];
    }
  }

  const distanceMeters = computeRoadDistanceMeters(polylineData, currentPos, {
    latitude: nextStation.lat,
    longitude: nextStation.lng,
  });

  const effectiveSpeed = currentSpeedKmh >= 5 ? currentSpeedKmh : 28;
  const distanceKm = distanceMeters / 1000;
  const etaMinutes = Math.max(1, Math.round((distanceKm / effectiveSpeed) * 60));

  return {
    nextStationName: nextStation.name,
    distanceKm: Math.round(distanceKm * 10) / 10,
    etaMinutes: distanceMeters <= 250 ? 0 : etaMinutes,
  };
}

// 2. මගියා ඉන්න Bus Halt එකට එන බස් Filter කර ETA ගණනය කිරීම (road-distance & two-way direction-aware)
async function getApproachingBusesForStop(stationName, directionFilter = 'ALL') {
  const { data: trips, error } = await supabase
    .from('active_trips')
    .select('*, routes(*)')
    .eq('status', 'ACTIVE');

  if (error || !trips) return [];

  const normalizedFilter = String(directionFilter || 'ALL').toUpperCase();
  const approachingBuses = [];

  for (const rawTrip of trips) {
    if (rawTrip.current_lat == null || rawTrip.current_lng == null) continue;

    const trip = enrichTripWithDirection(rawTrip);
    if (
      (normalizedFilter === DIRECTIONS.OUTBOUND ||
        normalizedFilter === DIRECTIONS.INBOUND) &&
      trip.direction !== normalizedFilter
    ) {
      continue;
    }

    const rawStations = await getStationsForRoute(trip.route_id);
    if (rawStations.length === 0) continue;

    const { orderedStations: stations, polylineData } =
      await getDirectionPolylineData(trip.route_id, rawStations, trip.direction);
    const targetIndex = stations.findIndex(
      (s) => s.name.toLowerCase() === stationName.toLowerCase()
    );

    if (targetIndex === -1) continue;

    const currentPos = { latitude: trip.current_lat, longitude: trip.current_lng };
    const targetStation = stations[targetIndex];
    const targetPos = { latitude: targetStation.lat, longitude: targetStation.lng };
    const { nearestIndex } = findNearestStation(stations, currentPos);

    const busProj = polylineData
      ? projectPointOntoPolyline(trip.current_lat, trip.current_lng, polylineData)
      : null;
    const targetProj = polylineData
      ? projectPointOntoPolyline(targetStation.lat, targetStation.lng, polylineData)
      : null;

    // බස් එක දැනටමත් මගියා ඉන්න halt එක පහු කරලා ගිහින් නම් skip කරන්න
    if (busProj && targetProj) {
      if (busProj.alongMeters > targetProj.alongMeters + 200) {
        continue;
      }
    } else {
      const destination = stations[stations.length - 1];
      const distBusToDest = geolib.getDistance(currentPos, {
        latitude: destination.lat,
        longitude: destination.lng,
      });
      const distTargetToDest = geolib.getDistance(targetPos, {
        latitude: destination.lat,
        longitude: destination.lng,
      });

      if (distBusToDest < distTargetToDest - 200) {
        continue;
      }
    }

    const distanceMeters =
      busProj && targetProj
        ? Math.max(0, Math.round(targetProj.alongMeters - busProj.alongMeters))
        : geolib.getDistance(currentPos, targetPos);

    const effectiveSpeed = trip.current_speed_kmh >= 5 ? trip.current_speed_kmh : 28;
    const distanceKm = Math.round((distanceMeters / 1000) * 10) / 10;
    const etaMinutes =
      distanceMeters <= 200
        ? 0
        : Math.max(1, Math.round((distanceKm / effectiveSpeed) * 60));

    approachingBuses.push({
      ...trip,
      stopEta: {
        stationName: targetStation.name,
        distanceKm,
        etaMinutes,
        stopsAway: distanceMeters <= 200 ? 0 : Math.max(0, targetIndex - nearestIndex),
      },
    });
  }

  return approachingBuses.sort((a, b) => a.stopEta.etaMinutes - b.stopEta.etaMinutes);
}

module.exports = {
  getStationsForRoute,
  calculateNextStationETA,
  getApproachingBusesForStop,
};
