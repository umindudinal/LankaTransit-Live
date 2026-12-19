import axios from 'axios';
import { API_BASE_URL } from '../config';

export async function fetchRoutes() {
  const res = await axios.get(`${API_BASE_URL}/api/routes`);
  return res.data || [];
}

export async function fetchDriverConfig() {
  const res = await axios.get(`${API_BASE_URL}/api/drivers/config`);
  return res.data;
}

export async function registerDriverBus(payload) {
  const res = await axios.post(`${API_BASE_URL}/api/drivers/register`, payload);
  return res.data;
}

export async function loginDriverBus(payload) {
  const res = await axios.post(`${API_BASE_URL}/api/drivers/login`, payload);
  return res.data;
}

export async function startDriverTrip(payload) {
  const res = await axios.post(`${API_BASE_URL}/api/drivers/start-trip`, payload);
  return res.data;
}

export async function endDriverTrip(payload) {
  const res = await axios.post(`${API_BASE_URL}/api/drivers/end-trip`, payload);
  return res.data;
}

export async function sendDriverPing(tripId, payload) {
  await axios.post(`${API_BASE_URL}/api/trips/${tripId}/ping`, payload);
}

export async function reportDriverIncident(tripId, payload) {
  const res = await axios.post(`${API_BASE_URL}/api/trips/${tripId}/incident`, payload);
  return res.data;
}
