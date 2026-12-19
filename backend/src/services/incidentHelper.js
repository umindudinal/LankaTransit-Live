const INCIDENT_TYPES = {
  HEAVY_TRAFFIC: 'HEAVY_TRAFFIC',
  BREAKDOWN: 'BREAKDOWN',
  CLEAR: 'CLEAR',
};

const INCIDENT_TTL_MS = {
  [INCIDENT_TYPES.HEAVY_TRAFFIC]: 20 * 60 * 1000, // 20 minutes
  [INCIDENT_TYPES.BREAKDOWN]: 45 * 60 * 1000, // 45 minutes
};

const INCIDENT_TAG_REGEX = /\s*\[(?:TRAFFIC|BREAKDOWN)@\d+\]/gi;
const incidentMemoryCache = new Map();

function normalizeIncidentType(value) {
  const cleaned = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (cleaned === 'TRAFFIC' || cleaned === 'HEAVY_TRAFFIC') {
    return INCIDENT_TYPES.HEAVY_TRAFFIC;
  }
  if (cleaned === 'BREAKDOWN' || cleaned === 'BROKE_DOWN') {
    return INCIDENT_TYPES.BREAKDOWN;
  }
  if (cleaned === 'CLEAR' || cleaned === 'NONE') {
    return INCIDENT_TYPES.CLEAR;
  }
  return null;
}

function isIncidentFresh(type, reportedAtMs, nowMs = Date.now()) {
  const ttl = INCIDENT_TTL_MS[type];
  if (!ttl || !Number.isFinite(reportedAtMs)) return false;
  return nowMs - reportedAtMs <= ttl;
}

function setCachedTripIncident(tripId, incident) {
  if (!tripId) return;
  if (!incident) {
    incidentMemoryCache.set(tripId, null);
  } else {
    incidentMemoryCache.set(tripId, incident);
  }
}

function getTripIncident(trip, nowMs = Date.now()) {
  if (!trip) return null;

  if (trip.incident_type) {
    const norm = normalizeIncidentType(trip.incident_type);
    if (norm && norm !== INCIDENT_TYPES.CLEAR) {
      const reportedMs = trip.incident_reported_at
        ? new Date(trip.incident_reported_at).getTime()
        : nowMs;
      if (isIncidentFresh(norm, reportedMs, nowMs)) {
        return {
          type: norm,
          reportedAt: new Date(reportedMs).toISOString(),
        };
      }
      return null;
    }
  }

  const tagMatch = String(trip.vehicle_identifier || '').match(
    /\[(TRAFFIC|BREAKDOWN)@(\d+)\]/i
  );
  if (tagMatch) {
    const norm = normalizeIncidentType(tagMatch[1]);
    const reportedMs = Number(tagMatch[2]) * 1000;
    if (norm && isIncidentFresh(norm, reportedMs, nowMs)) {
      return {
        type: norm,
        reportedAt: new Date(reportedMs).toISOString(),
      };
    }
  }

  if (trip.id && incidentMemoryCache.has(trip.id)) {
    const cached = incidentMemoryCache.get(trip.id);
    if (!cached) return null;
    const reportedMs = new Date(cached.reportedAt).getTime();
    if (isIncidentFresh(cached.type, reportedMs, nowMs)) {
      return cached;
    }
    incidentMemoryCache.delete(trip.id);
  }

  return null;
}

function stripIncidentTag(vehicleIdentifier) {
  return String(vehicleIdentifier || '')
    .replace(INCIDENT_TAG_REGEX, '')
    .trim();
}

function encodeIncidentTag(vehicleIdentifier, incident) {
  const clean = stripIncidentTag(vehicleIdentifier);
  if (!incident || !incident.type || incident.type === INCIDENT_TYPES.CLEAR) {
    return clean;
  }
  const tagPrefix =
    incident.type === INCIDENT_TYPES.BREAKDOWN ? 'BREAKDOWN' : 'TRAFFIC';
  const epochSec = Math.floor(
    (incident.reportedAt ? new Date(incident.reportedAt).getTime() : Date.now()) /
      1000
  );
  return `${clean} [${tagPrefix}@${epochSec}]`;
}

module.exports = {
  INCIDENT_TYPES,
  INCIDENT_TTL_MS,
  normalizeIncidentType,
  getTripIncident,
  stripIncidentTag,
  encodeIncidentTag,
  setCachedTripIncident,
};
