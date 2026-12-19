export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://localhost:5000';

export const COMMUTER_APP_URL =
  import.meta.env.VITE_COMMUTER_APP_URL?.replace(/\/+$/, '') ||
  'http://localhost:5173';
