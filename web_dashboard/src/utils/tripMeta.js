export const BUS_TYPE_OPTIONS = ['NORMAL', 'SEMI_LUXURY', 'AC', 'EXPRESS'];

export const busTypeBadgeStyles = {
  NORMAL: 'bg-slate-100 text-slate-700 border-slate-200',
  SEMI_LUXURY: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  AC: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  EXPRESS: 'bg-amber-50 text-amber-800 border-amber-200',
};

export const freshnessBadgeStyles = {
  fresh: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  recent: 'bg-slate-100 text-slate-600 border-slate-200',
  stale: 'bg-amber-50 text-amber-700 border-amber-200',
};

export const incidentBadgeStyles = {
  HEAVY_TRAFFIC: 'bg-amber-50 text-amber-900 border-amber-300',
  BREAKDOWN: 'bg-red-50 text-red-800 border-red-300',
};

export function getIncidentLabel(incident, t) {
  if (!incident?.type) return '';
  return t.incidentTypes?.[incident.type]?.label || incident.type;
}

export function getBusTypeLabel(busType, t) {
  const key = busType && t.busTypes?.[busType] ? busType : 'NORMAL';
  return t.busTypes?.[key] || 'Normal';
}

export function formatLastUpdatedBadge(lastUpdatedIso, nowMs, t) {
  if (!lastUpdatedIso) return null;
  const updatedMs = new Date(lastUpdatedIso).getTime();
  if (!Number.isFinite(updatedMs)) return null;

  const diffSeconds = Math.max(0, Math.floor((nowMs - updatedMs) / 1000));
  let label;
  if (diffSeconds < 5) {
    label = t.updatedJustNow;
  } else if (diffSeconds < 60) {
    label = t.updatedSecondsAgo(diffSeconds);
  } else if (diffSeconds < 3600) {
    label = t.updatedMinutesAgo(Math.floor(diffSeconds / 60));
  } else {
    label = t.updatedHoursAgo(Math.floor(diffSeconds / 3600));
  }

  let freshness = 'fresh';
  if (diffSeconds > 120) {
    freshness = 'stale';
  } else if (diffSeconds > 30) {
    freshness = 'recent';
  }

  return { label, freshness, diffSeconds };
}
