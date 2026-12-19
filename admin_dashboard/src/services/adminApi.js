import axios from 'axios';
import { API_BASE_URL } from '../config';

function authHeaders(secret) {
  return { headers: { 'x-admin-secret': secret } };
}

export async function fetchAdminOverview(secret) {
  const res = await axios.get(`${API_BASE_URL}/api/admin/overview`, authHeaders(secret));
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
