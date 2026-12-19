export const BUS_TYPE_OPTIONS = ['NORMAL', 'SEMI_LUXURY', 'AC', 'EXPRESS'];

export function getBusTypeLabel(busType, t) {
  const key = busType && t.busTypes?.[busType] ? busType : 'NORMAL';
  return t.busTypes?.[key] || 'Normal';
}

export function getDriverSessionId() {
  const KEY = 'lankatransit_driver_device_id';
  let id = localStorage.getItem(KEY);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `driver-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(KEY, id);
  }
  return id;
}
