const geolib = require('geolib');
const supabase = require('../config/supabase');
const { getStationsForRoute } = require('./etaCalculator');
const { purgePingsForTrips } = require('./telemetryAggregator');
const {
  normalizeDirection,
  getTripDirection,
  stripDirectionTag,
  encodeDirectionTag,
  enrichTripWithDirection,
  orderStationsForDirection,
} = require('./directionHelper');
const {
  BUS_TYPES,
  normalizeBusType,
  getTripBusType,
  encodeBusTypeTag,
} = require('./busTypeHelper');

const PROXIMITY_RADIUS_METERS = 250;
const STALE_TRIP_MS = 10 * 60 * 1000; // 10 minutes without pings
const TERMINAL_STATION_RADIUS_METERS = 200;
const TERMINAL_DWELL_MS = 2 * 60 * 1000; // 2 minutes stopped at final stop

function normalizeVehicleId(value) {
  const cleaned = stripDirectionTag(value);
  if (!cleaned) return '';
  return cleaned.toUpperCase().replace(/\s+/g, ' ');
}

function isMissingColumnError(err, columnName) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return (
    (err.code === 'PGRST204' && msg.includes(columnName)) ||
    (msg.includes(columnName) && msg.includes('column'))
  );
}

async function lookupRegisteredBus(normalizedPlate) {
  if (!normalizedPlate) return null;
  try {
    const { data, error } = await supabase
      .from('registered_buses')
      .select('id, vehicle_identifier, bus_type, is_verified')
      .eq('vehicle_identifier', normalizedPlate)
      .maybeSingle();
    if (error || !data) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Matches a commuter onto an existing nearby/matching active trip on the route
 * moving in the same direction, or creates a new active_trips row.
 */
async function findOrCreateTrip({
  routeId,
  lat,
  lng,
  vehicleIdentifier,
  speed = 0,
  direction = 'OUTBOUND',
  busType = BUS_TYPES.NORMAL,
  allowCreate,
}) {
  const targetDirection = normalizeDirection(direction);
  const targetBusType = normalizeBusType(busType);

  const { data: activeTrips, error: fetchError } = await supabase
    .from('active_trips')
    .select('*, routes(route_code, name, transit_type, origin, destination)')
    .eq('route_id', routeId)
    .eq('status', 'ACTIVE');

  if (fetchError) {
    throw new Error(fetchError.message);
  }

  const normalizedInput = normalizeVehicleId(vehicleIdentifier);
  const allTrips = activeTrips || [];
  const sameDirectionTrips = allTrips.filter(
    (t) => getTripDirection(t) === targetDirection
  );

  // 1. Exact vehicle identifier match in the same direction
  if (normalizedInput) {
    const exactMatch = sameDirectionTrips.find(
      (t) => normalizeVehicleId(t.vehicle_identifier) === normalizedInput
    );
    if (exactMatch) {
      return {
        trip: enrichTripWithDirection(exactMatch),
        matchedBy: 'vehicle_identifier',
        created: false,
      };
    }
  }

  // 2. Spatial proximity match in the same direction
  const now = Date.now();
  let closestTrip = null;
  let minDistance = Infinity;

  for (const trip of sameDirectionTrips) {
    if (trip.current_lat == null || trip.current_lng == null) continue;

    const lastUpdatedMs = trip.last_updated ? new Date(trip.last_updated).getTime() : now;
    if (now - lastUpdatedMs > STALE_TRIP_MS) continue;

    const distance = geolib.getDistance(
      { latitude: lat, longitude: lng },
      { latitude: trip.current_lat, longitude: trip.current_lng }
    );

    if (distance <= PROXIMITY_RADIUS_METERS && distance < minDistance) {
      minDistance = distance;
      closestTrip = trip;
    }
  }

  if (closestTrip) {
    return {
      trip: enrichTripWithDirection(closestTrip),
      matchedBy: 'proximity',
      distanceMeters: minDistance,
      created: false,
    };
  }

  const driverOnlyMode =
    String(process.env.DRIVER_ONLY_TRIPS ?? 'true').toLowerCase() !== 'false';
  const canCreateNewTrip =
    allowCreate !== undefined ? Boolean(allowCreate) : !driverOnlyMode;

  if (!canCreateNewTrip) {
    const err = new Error(
      'No verified live bus found nearby. Drivers start trips from the Driver PWA — join an active bus instead.'
    );
    err.statusCode = 403;
    err.code = 'DRIVER_TRIP_REQUIRED';
    throw err;
  }

  const registeredMatch = await lookupRegisteredBus(normalizedInput);
  const resolvedBusType =
    targetBusType === BUS_TYPES.NORMAL && registeredMatch?.bus_type
      ? normalizeBusType(registeredMatch.bus_type)
      : targetBusType;

  // 3. No match found -> dynamically start a new live bus trip on this route & direction
  const { data: routeInfo } = await supabase
    .from('routes')
    .select('route_code')
    .eq('id', routeId)
    .single();

  const routeCode = routeInfo?.route_code || 'BUS';
  const generatedIdentifier =
    normalizedInput || `Bus #${allTrips.length + 1} (${routeCode})`;

  const basePayload = {
    route_id: routeId,
    vehicle_identifier: generatedIdentifier,
    status: 'ACTIVE',
    current_lat: lat,
    current_lng: lng,
    current_speed_kmh: Math.round((speed || 0) * 10) / 10,
    active_commuters_count: 1,
    crowd_status: 'MODERATE',
    last_updated: new Date().toISOString(),
  };

  const fullInsertPayload = {
    ...basePayload,
    direction: targetDirection,
    bus_type: resolvedBusType,
  };
  if (registeredMatch?.id) {
    fullInsertPayload.registered_bus_id = registeredMatch.id;
    fullInsertPayload.is_driver_trip = Boolean(registeredMatch.is_verified);
  }

  let { data: createdTrip, error: insertError } = await supabase
    .from('active_trips')
    .insert(fullInsertPayload)
    .select('*, routes(route_code, name, transit_type, origin, destination)')
    .single();

  if (
    insertError &&
    (isMissingColumnError(insertError, 'bus_type') ||
      isMissingColumnError(insertError, 'direction') ||
      isMissingColumnError(insertError, 'registered_bus_id') ||
      isMissingColumnError(insertError, 'is_driver_trip'))
  ) {
    const missingBusType = isMissingColumnError(insertError, 'bus_type');
    const missingDirection = isMissingColumnError(insertError, 'direction');
    let taggedId = generatedIdentifier;
    const fallbackPayload = { ...basePayload };

    if (!missingDirection) {
      fallbackPayload.direction = targetDirection;
    } else {
      taggedId = encodeDirectionTag(taggedId, targetDirection);
    }

    if (!missingBusType) {
      fallbackPayload.bus_type = resolvedBusType;
    } else {
      taggedId = encodeBusTypeTag(taggedId, resolvedBusType);
    }

    ({ data: createdTrip, error: insertError } = await supabase
      .from('active_trips')
      .insert({ ...fallbackPayload, vehicle_identifier: taggedId })
      .select('*, routes(route_code, name, transit_type, origin, destination)')
      .single());

    // Handle case where first check detected only one missing column but the other is also missing
    if (
      insertError &&
      (isMissingColumnError(insertError, 'bus_type') ||
        isMissingColumnError(insertError, 'direction'))
    ) {
      const bothTagged = encodeBusTypeTag(
        encodeDirectionTag(generatedIdentifier, targetDirection),
        resolvedBusType
      );
      ({ data: createdTrip, error: insertError } = await supabase
        .from('active_trips')
        .insert({ ...basePayload, vehicle_identifier: bothTagged })
        .select('*, routes(route_code, name, transit_type, origin, destination)')
        .single());
    }
  }

  if (insertError) {
    throw new Error(insertError.message);
  }

  return {
    trip: enrichTripWithDirection({
      ...createdTrip,
      direction: targetDirection,
      bus_type: getTripBusType({ ...createdTrip, bus_type: resolvedBusType }),
    }),
    matchedBy: 'created',
    created: true,
  };
}

/**
 * Expires stale trips (no recent pings) or trips parked at their direction's final terminal.
 */
async function cleanupStaleTrips(io) {
  const { data: activeTrips, error } = await supabase
    .from('active_trips')
    .select('*')
    .eq('status', 'ACTIVE');

  if (error || !activeTrips || activeTrips.length === 0) return [];

  const now = Date.now();
  const expiredIds = [];

  for (const trip of activeTrips) {
    if (!trip.last_updated) continue;
    const inactiveMs = now - new Date(trip.last_updated).getTime();

    if (inactiveMs >= STALE_TRIP_MS) {
      expiredIds.push(trip.id);
      continue;
    }

    if (
      inactiveMs >= TERMINAL_DWELL_MS &&
      trip.current_lat != null &&
      trip.current_lng != null &&
      (trip.current_speed_kmh || 0) < 5
    ) {
      const rawStations = await getStationsForRoute(trip.route_id);
      const ordered = orderStationsForDirection(rawStations, getTripDirection(trip));

      if (ordered.length >= 2) {
        const terminal = ordered[ordered.length - 1];
        const distToTerminal = geolib.getDistance(
          { latitude: trip.current_lat, longitude: trip.current_lng },
          { latitude: terminal.lat, longitude: terminal.lng }
        );
        if (distToTerminal <= TERMINAL_STATION_RADIUS_METERS) {
          expiredIds.push(trip.id);
        }
      }
    }
  }

  if (expiredIds.length > 0) {
    const { error: updateError } = await supabase
      .from('active_trips')
      .update({ status: 'COMPLETED' })
      .in('id', expiredIds);

    await purgePingsForTrips(expiredIds);

    if (!updateError && io) {
      io.emit('trip_ended', { tripIds: expiredIds });
      console.log(`🧹 Expired ${expiredIds.length} stale/completed trip(s)`);
    }
  }

  return expiredIds;
}

let lastCleanupAt = 0;
const CLEANUP_THROTTLE_MS = 45 * 1000;

async function ensureRecentCleanup(io) {
  const now = Date.now();
  if (now - lastCleanupAt < CLEANUP_THROTTLE_MS) return [];
  lastCleanupAt = now;
  return cleanupStaleTrips(io);
}

function startTripCleanupJob(io, intervalMs = 60 * 1000) {
  const timer = setInterval(() => {
    cleanupStaleTrips(io).catch((err) => {
      console.error('Trip cleanup error:', err.message);
    });
  }, intervalMs);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return timer;
}

module.exports = {
  PROXIMITY_RADIUS_METERS,
  STALE_TRIP_MS,
  normalizeVehicleId,
  findOrCreateTrip,
  cleanupStaleTrips,
  ensureRecentCleanup,
  startTripCleanupJob,
};
