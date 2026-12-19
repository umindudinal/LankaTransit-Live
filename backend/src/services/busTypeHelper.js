const BUS_TYPES = {
  NORMAL: 'NORMAL',
  SEMI_LUXURY: 'SEMI_LUXURY',
  AC: 'AC',
  EXPRESS: 'EXPRESS',
};

const VALID_BUS_TYPE_SET = new Set(Object.values(BUS_TYPES));
const BUS_TYPE_TAG_REGEX = /\s*\[(NORMAL|SEMI_LUXURY|AC|EXPRESS)\]/gi;

function normalizeBusType(value) {
  const cleaned = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (cleaned === 'SEMI' || cleaned === 'SEMI_LUX') {
    return BUS_TYPES.SEMI_LUXURY;
  }
  if (cleaned === 'A/C' || cleaned === 'LUXURY') {
    return BUS_TYPES.AC;
  }
  if (cleaned === 'HIGHWAY' || cleaned === 'INTERCITY') {
    return BUS_TYPES.EXPRESS;
  }

  return VALID_BUS_TYPE_SET.has(cleaned) ? cleaned : BUS_TYPES.NORMAL;
}

function getTripBusType(trip) {
  if (!trip) return BUS_TYPES.NORMAL;
  if (trip.bus_type) {
    return normalizeBusType(trip.bus_type);
  }
  const match = String(trip.vehicle_identifier || '').match(
    /\[(NORMAL|SEMI_LUXURY|AC|EXPRESS)\]/i
  );
  if (match) {
    return normalizeBusType(match[1]);
  }
  return BUS_TYPES.NORMAL;
}

function stripBusTypeTag(vehicleIdentifier) {
  return String(vehicleIdentifier || '')
    .replace(BUS_TYPE_TAG_REGEX, '')
    .trim();
}

function encodeBusTypeTag(vehicleIdentifier, busType) {
  const clean = stripBusTypeTag(vehicleIdentifier);
  const normalized = normalizeBusType(busType);
  return normalized !== BUS_TYPES.NORMAL ? `${clean} [${normalized}]` : clean;
}

module.exports = {
  BUS_TYPES,
  normalizeBusType,
  getTripBusType,
  stripBusTypeTag,
  encodeBusTypeTag,
};
