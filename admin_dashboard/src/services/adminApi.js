import axios from 'axios';
import { API_BASE_URL } from '../config';
import { fetchRoadAlignedPolyline } from '../utils/routeGeometry';

function authHeaders(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

export async function fetchAdminAuthStatus() {
  const res = await axios.get(`${API_BASE_URL}/api/admin/auth/status`);
  return res.data;
}

export async function registerFirstAdmin(payload) {
  const res = await axios.post(`${API_BASE_URL}/api/admin/auth/register`, payload);
  return res.data;
}

export async function loginAdmin(payload) {
  const res = await axios.post(`${API_BASE_URL}/api/admin/auth/login`, payload);
  return res.data;
}

export async function fetchAdminOverview(token) {
  const res = await axios.get(`${API_BASE_URL}/api/admin/overview`, authHeaders(token));
  return res.data;
}

export async function verifyAdminBus(secret, busId, isVerified) {
  const res = await axios.post(
    `${API_BASE_URL}/api/admin/buses/${busId}/verify`,
    { isVerified },
    authHeaders(secret)
  );
  return res.data;
}

export async function deleteAdminBus(secret, busId) {
  const res = await axios.delete(
    `${API_BASE_URL}/api/admin/buses/${busId}`,
    authHeaders(secret)
  );
  return res.data;
}

export async function createAdminBus(secret, payload) {
  const res = await axios.post(
    `${API_BASE_URL}/api/admin/buses`,
    payload,
    authHeaders(secret)
  );
  return res.data;
}

export async function forceEndAdminTrip(secret, tripId) {
  const res = await axios.post(
    `${API_BASE_URL}/api/admin/trips/${tripId}/end`,
    {},
    authHeaders(secret)
  );
  return res.data;
}

export async function clearAdminTripIncident(secret, tripId) {
  const res = await axios.post(
    `${API_BASE_URL}/api/admin/trips/${tripId}/clear-incident`,
    {},
    authHeaders(secret)
  );
  return res.data;
}

export async function fetchRouteGeometryData(routeId, routeCode) {
  const cacheKey = `lankatransit_geom_v2_${routeId}`;
  try {
    const rawCached = localStorage.getItem(cacheKey);
    if (rawCached) {
      const parsed = JSON.parse(rawCached);
      if (
        parsed?.expiresAt > Date.now() &&
        Array.isArray(parsed.stations) &&
        Array.isArray(parsed.roadGeometry) &&
        parsed.roadGeometry.length >= 2
      ) {
        return {
          routeCode: parsed.routeCode || routeCode,
          stations: parsed.stations,
          roadGeometry: parsed.roadGeometry,
        };
      }
    }
  } catch {
    // Ignore corrupt localStorage entry
  }

  let stations;
  let roadGeometry;
  let resolvedCode = routeCode;

  try {
    const geomRes = await axios.get(`${API_BASE_URL}/api/routes/${routeId}/geometry`);
    stations = geomRes.data?.stations || [];
    roadGeometry = geomRes.data?.roadGeometry || [];
    resolvedCode = geomRes.data?.routeCode || routeCode;
  } catch {
    const stRes = await axios.get(`${API_BASE_URL}/api/routes/${routeId}/stations`);
    stations = stRes.data || [];
    roadGeometry = await fetchRoadAlignedPolyline(stations);
  }

  if (stations.length > 0 && roadGeometry.length >= 2) {
    try {
      localStorage.setItem(
        cacheKey,
        JSON.stringify({
          routeCode: resolvedCode,
          stations,
          roadGeometry,
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  return {
    routeCode: resolvedCode,
    stations,
    roadGeometry,
  };
}
