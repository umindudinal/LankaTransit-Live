const { getTripBusType, stripBusTypeTag } = require('./busTypeHelper');

const DIRECTIONS = {
  OUTBOUND: 'OUTBOUND',
  INBOUND: 'INBOUND',
};

const INBOUND_TAG_REGEX = /\s*\[INBOUND\]/gi;
const OUTBOUND_TAG_REGEX = /\s*\[OUTBOUND\]/gi;

function normalizeDirection(value) {
  const v = String(value || '').trim().toUpperCase();
  return v === DIRECTIONS.INBOUND ? DIRECTIONS.INBOUND : DIRECTIONS.OUTBOUND;
}

function getTripDirection(trip) {
  if (!trip) return DIRECTIONS.OUTBOUND;
  if (trip.direction) {
    return normalizeDirection(trip.direction);
  }
  if (/\[INBOUND\]/i.test(trip.vehicle_identifier || '')) {
    return DIRECTIONS.INBOUND;
  }
  return DIRECTIONS.OUTBOUND;
}

function stripDirectionTag(vehicleIdentifier) {
  return stripBusTypeTag(
    String(vehicleIdentifier || '')
      .replace(INBOUND_TAG_REGEX, '')
      .replace(OUTBOUND_TAG_REGEX, '')
  ).trim();
}

function encodeDirectionTag(vehicleIdentifier, direction) {
  const clean = String(vehicleIdentifier || '')
    .replace(INBOUND_TAG_REGEX, '')
    .replace(OUTBOUND_TAG_REGEX, '')
    .trim();
  return normalizeDirection(direction) === DIRECTIONS.INBOUND
    ? `${clean} [INBOUND]`
    : clean;
}

function enrichTripWithDirection(trip) {
  if (!trip) return trip;
  const direction = getTripDirection(trip);
  const busType = getTripBusType(trip);
  return {
    ...trip,
    direction,
    bus_type: busType,
    vehicle_identifier: stripDirectionTag(trip.vehicle_identifier),
  };
}

function orderStationsForDirection(stations, direction) {
  if (!Array.isArray(stations) || stations.length === 0) return [];
  return normalizeDirection(direction) === DIRECTIONS.INBOUND
    ? [...stations].reverse()
    : stations;
}

module.exports = {
  DIRECTIONS,
  normalizeDirection,
  getTripDirection,
  stripDirectionTag,
  encodeDirectionTag,
  enrichTripWithDirection,
  orderStationsForDirection,
};
