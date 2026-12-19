const DRIVER_STORAGE_KEY = 'lankatransit_driver_session';

export const ROUTE_COLORS = {
  '138': '#1d4ed8',
  '120': '#7c3aed',
  '177': '#c2410c',
  '100': '#059669',
  '154': '#db2777',
  '190': '#0284c7',
  '174': '#d97706',
  '255': '#4f46e5',
  '280': '#be123c',
  default: '#0f766e',
};

export function getRouteBadgeColor(routeCode) {
  return ROUTE_COLORS[routeCode] || ROUTE_COLORS.default;
}

export function readDriverSession() {
  try {
    const raw = localStorage.getItem(DRIVER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.bus?.vehicle_identifier && parsed?.pin ? parsed : null;
  } catch {
    return null;
  }
}

export function writeDriverSession(session) {
  try {
    if (!session) {
      localStorage.removeItem(DRIVER_STORAGE_KEY);
    } else {
      localStorage.setItem(DRIVER_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage restriction
  }
}

export function translateDriverError(err, t) {
  const data = err.response?.data;
  if (data?.code === 'WEAK_PIN') return t.driverWeakPin;
  if (data?.code === 'DRIVER_LOCKED_OUT') {
    return t.driverLockedOut(data.retryAfterMinutes || 15);
  }
  if (data?.code === 'BUS_PENDING_APPROVAL') return t.driverPendingBanner;
  return data?.error || err.message;
}
