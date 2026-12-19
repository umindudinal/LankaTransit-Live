const SESSION_SECRET_KEY = 'lankatransit_admin_secret';

export const BUS_TYPE_LABELS = {
  NORMAL: 'Normal',
  SEMI_LUXURY: 'Semi-Luxury',
  AC: 'AC',
  EXPRESS: 'Express',
};

export const BUS_TYPE_OPTIONS = ['NORMAL', 'SEMI_LUXURY', 'AC', 'EXPRESS'];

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
