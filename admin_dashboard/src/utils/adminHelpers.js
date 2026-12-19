const SESSION_SECRET_KEY = 'lankatransit_admin_secret';

export const BUS_TYPE_LABELS = {
  NORMAL: 'Normal',
  SEMI_LUXURY: 'Semi-Luxury',
  AC: 'AC',
  EXPRESS: 'Express',
};

export const BUS_TYPE_OPTIONS = ['NORMAL', 'SEMI_LUXURY', 'AC', 'EXPRESS'];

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

export function getRouteColor(routeCode) {
  return ROUTE_COLORS[routeCode] || ROUTE_COLORS.default;
}

export const CROWD_META = {
  LOW: {
    label: 'Seats Available',
    shortLabel: 'Low',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barClass: 'bg-emerald-500',
  },
  MODERATE: {
    label: 'Moderate',
    shortLabel: 'Moderate',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    barClass: 'bg-amber-500',
  },
  HIGH: {
    label: 'Standing',
    shortLabel: 'High',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    barClass: 'bg-orange-500',
  },
  PACKED: {
    label: 'Packed',
    shortLabel: 'Packed',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    barClass: 'bg-red-500',
  },
};

export function readStoredSecret() {
  try {
    return sessionStorage.getItem(SESSION_SECRET_KEY) || '';
  } catch {
    return '';
  }
}

export function writeStoredSecret(secret) {
  try {
    if (!secret) {
      sessionStorage.removeItem(SESSION_SECRET_KEY);
    } else {
      sessionStorage.setItem(SESSION_SECRET_KEY, secret);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function generateStrongPin() {
  const arr = new Uint32Array(1);
  for (let i = 0; i < 20; i++) {
    crypto.getRandomValues(arr);
    const pin = String(1000 + (arr[0] % 9000));
    if (!/^(\d)\1+$/.test(pin) && pin !== '1234' && pin !== '4321') {
      return pin;
    }
  }
  return '8392';
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '—';
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(isoString).getTime()) / 1000)
  );
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
