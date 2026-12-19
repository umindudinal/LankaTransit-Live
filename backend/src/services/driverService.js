const crypto = require('crypto');
const supabase = require('../config/supabase');
const { normalizeBusType } = require('./busTypeHelper');
const { normalizeDirection, enrichTripWithDirection } = require('./directionHelper');
const { findOrCreateTrip } = require('./tripManager');
const { purgePingsForTrips } = require('./telemetryAggregator');

function createDriverError(message, statusCode, code) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function normalizePlate(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function isValidPlate(plate) {
  return plate.length >= 4 && plate.length <= 40 && /^[A-Z0-9\s-]+$/.test(plate);
}

function isValidPin(pin) {
  return /^\d{4,6}$/.test(String(pin || '').trim());
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(pin).trim(), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPin(pin, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(String(pin || '').trim(), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function sanitizeBusPublic(row) {
  if (!row) return null;
  const { pin_hash: _ignored, ...rest } = row;
  return rest;
}

function isMissingDriverTripColumnError(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  return (
    err.code === 'PGRST204' ||
    ((msg.includes('registered_bus_id') || msg.includes('is_driver_trip')) &&
      msg.includes('column'))
  );
}

async function registerDriverBus({
  vehicleIdentifier,
  routeId,
  busType = 'NORMAL',
  driverName,
  contactPhone,
  pin,
}) {
  const plate = normalizePlate(vehicleIdentifier);
  if (!isValidPlate(plate)) {
    throw createDriverError(
      'Enter a valid bus number plate (e.g. WP NB-4521).',
      400,
      'INVALID_PLATE'
    );
  }
  if (!routeId) {
    throw createDriverError('Select a bus route.', 400, 'ROUTE_REQUIRED');
  }
  const cleanName = String(driverName || '').trim();
  if (cleanName.length < 2) {
    throw createDriverError('Enter driver or conductor name.', 400, 'DRIVER_NAME_REQUIRED');
  }
  const cleanPhone = String(contactPhone || '').trim();
  if (cleanPhone.length < 7 || cleanPhone.length > 20) {
    throw createDriverError('Enter a valid contact phone number.', 400, 'PHONE_REQUIRED');
  }
  if (!isValidPin(pin)) {
    throw createDriverError('PIN must be 4 to 6 digits.', 400, 'INVALID_PIN');
  }

  const { data: routeRow, error: routeErr } = await supabase
    .from('routes')
    .select('id, route_code, name, origin, destination')
    .eq('id', routeId)
    .maybeSingle();

  if (routeErr) throw new Error(routeErr.message);
  if (!routeRow) {
    throw createDriverError('Selected route was not found.', 404, 'ROUTE_NOT_FOUND');
  }

  const { data: existing, error: existingErr } = await supabase
    .from('registered_buses')
    .select('id')
    .eq('vehicle_identifier', plate)
    .maybeSingle();

  if (existingErr) throw new Error(existingErr.message);
  if (existing) {
    throw createDriverError(
      `Bus ${plate} is already registered. Sign in with your PIN to manage shifts.`,
      409,
      'BUS_ALREADY_REGISTERED'
    );
  }

  const { data: created, error: insertErr } = await supabase
    .from('registered_buses')
    .insert({
      vehicle_identifier: plate,
      route_id: routeId,
      bus_type: normalizeBusType(busType),
      driver_name: cleanName,
      contact_phone: cleanPhone,
      pin_hash: hashPin(pin),
      is_verified: true,
    })
    .select('*, routes(route_code, name, transit_type, origin, destination)')
    .single();

  if (insertErr) throw new Error(insertErr.message);

  return { bus: sanitizeBusPublic(created) };
}

async function loginDriverBus({ vehicleIdentifier, pin }) {
  const plate = normalizePlate(vehicleIdentifier);
  if (!isValidPlate(plate) || !isValidPin(pin)) {
    throw createDriverError(
      'Enter a valid bus number plate and 4–6 digit PIN.',
      400,
      'INVALID_CREDENTIALS'
    );
  }

  const { data: busRow, error } = await supabase
    .from('registered_buses')
    .select('*, routes(route_code, name, transit_type, origin, destination)')
    .eq('vehicle_identifier', plate)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!busRow || !verifyPin(pin, busRow.pin_hash)) {
    throw createDriverError(
      'Invalid bus plate number or PIN.',
      401,
      'INVALID_CREDENTIALS'
    );
  }

  return { bus: sanitizeBusPublic(busRow) };
}

async function startDriverShift({
  vehicleIdentifier,
  pin,
  direction = 'OUTBOUND',
  lat,
  lng,
  speed = 0,
}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw createDriverError(
      'Live GPS location is required to start a bus shift.',
      400,
      'LOCATION_REQUIRED'
    );
  }

  const { bus } = await loginDriverBus({ vehicleIdentifier, pin });
  const targetDirection = normalizeDirection(direction);

  const boardResult = await findOrCreateTrip({
    routeId: bus.route_id,
    lat,
    lng,
    vehicleIdentifier: bus.vehicle_identifier,
    speed,
    direction: targetDirection,
    busType: bus.bus_type,
  });

  if (boardResult.trip?.id) {
    const { error: upgradeErr } = await supabase
      .from('active_trips')
      .update({
        registered_bus_id: bus.id,
        is_driver_trip: Boolean(bus.is_verified),
      })
      .eq('id', boardResult.trip.id);

    if (upgradeErr && !isMissingDriverTripColumnError(upgradeErr)) {
      console.warn('Could not attach driver metadata to trip:', upgradeErr.message);
    }

    boardResult.trip = enrichTripWithDirection({
      ...boardResult.trip,
      registered_bus_id: bus.id,
      is_driver_trip: Boolean(bus.is_verified),
      bus_type: bus.bus_type,
    });
  }

  return {
    bus,
    ...boardResult,
  };
}

async function endDriverShift({ tripId, vehicleIdentifier, pin }) {
  if (!tripId) {
    throw createDriverError('tripId is required.', 400, 'TRIP_REQUIRED');
  }

  const { bus } = await loginDriverBus({ vehicleIdentifier, pin });

  const { data: tripRow, error: tripErr } = await supabase
    .from('active_trips')
    .select('id, vehicle_identifier, status')
    .eq('id', tripId)
    .maybeSingle();

  if (tripErr) throw new Error(tripErr.message);
  if (!tripRow || tripRow.status !== 'ACTIVE') {
    throw createDriverError('Active trip not found.', 404, 'TRIP_NOT_ACTIVE');
  }

  const enrichedTrip = enrichTripWithDirection(tripRow);
  if (normalizePlate(enrichedTrip.vehicle_identifier) !== bus.vehicle_identifier) {
    throw createDriverError(
      'You can only end a shift for your registered bus.',
      403,
      'FORBIDDEN_TRIP'
    );
  }

  const { error: updateErr } = await supabase
    .from('active_trips')
    .update({ status: 'COMPLETED', active_commuters_count: 0 })
    .eq('id', tripId);

  if (updateErr) throw new Error(updateErr.message);
  await purgePingsForTrips([tripId]);

  return { ok: true, tripId, status: 'COMPLETED' };
}

module.exports = {
  normalizePlate,
  isValidPin,
  hashPin,
  verifyPin,
  registerDriverBus,
  loginDriverBus,
  startDriverShift,
  endDriverShift,
};
