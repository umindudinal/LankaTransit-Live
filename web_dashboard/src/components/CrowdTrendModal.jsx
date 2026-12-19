import { useEffect, useState } from 'react';
import axios from 'axios';
import { BarChart3, Clock, TrendingUp, X } from 'lucide-react';
import { API_BASE_URL } from '../config';

const BAR_COLORS = {
  LOW: 'bg-emerald-500',
  MODERATE: 'bg-amber-400',
  HIGH: 'bg-orange-500',
  PACKED: 'bg-red-500',
};

const TEXT_COLORS = {
  LOW: 'text-emerald-700',
  MODERATE: 'text-amber-700',
  HIGH: 'text-orange-700',
  PACKED: 'text-red-700',
};

function formatHourLabel(hour, compact = false) {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour < 12 ? 'AM' : 'PM';
  if (compact) return `${h12}${hour < 12 ? 'a' : 'p'}`;
  return `${h12}:00 ${suffix}`;
}

export default function CrowdTrendModal({
  onClose,
  routes = [],
  initialRouteId = '',
  initialDirection = 'ALL',
  routeColors = {},
  t,
}) {
  const [routeId, setRouteId] = useState(() => {
    if (initialRouteId) return initialRouteId;
    const route138 = routes.find((r) => r.route_code === '138');
    return (route138 || routes[0])?.id || '';
  });
  const [direction, setDirection] = useState(initialDirection || 'ALL');
  const [fetchedState, setFetchedState] = useState({ key: '', data: null, error: '' });
  const [selectedHour, setSelectedHour] = useState(null);

  const effectiveRouteId =
    routeId && routes.some((r) => r.id === routeId)
      ? routeId
      : (routes.find((r) => r.route_code === '138') || routes[0])?.id || '';

  const selectedRouteObj = routes.find((r) => r.id === effectiveRouteId) || null;
  const requestKey = effectiveRouteId ? `${effectiveRouteId}:${direction}` : '';

  useEffect(() => {
    if (!effectiveRouteId) return undefined;
    let active = true;

    axios
      .get(`${API_BASE_URL}/api/routes/${effectiveRouteId}/crowd-trends`, {
        params: { direction, days: 30 },
      })
      .then((res) => {
        if (!active) return;
        setFetchedState({ key: requestKey, data: res.data, error: '' });
        const peakH = res.data?.peakSummary?.hour;
        const currH = res.data?.currentColomboHour;
        setSelectedHour(peakH ?? currH ?? 8);
      })
      .catch((err) => {
        if (!active) return;
        setFetchedState({
          key: requestKey,
          data: null,
          error: err.response?.data?.error || err.message,
        });
      });

    return () => {
      active = false;
    };
  }, [direction, effectiveRouteId, requestKey]);

  const loading = Boolean(requestKey) && fetchedState.key !== requestKey;
  const trendData = fetchedState.key === requestKey ? fetchedState.data : null;
  const errorMsg = fetchedState.key === requestKey ? fetchedState.error : '';

  const hourly = trendData?.hourly || [];
  const activeHourObj =
    hourly.find((h) => h.hour === selectedHour) ||
    hourly.find((h) => h.voteCount > 0) ||
    null;

  const peakSummary = trendData?.peakSummary;
  const routeCode = selectedRouteObj?.route_code || trendData?.route?.route_code || '';
  const routeColor = routeColors[routeCode] || routeColors.default || '#0f172a';

  return (
    <div
      className="fixed inset-0 z-1200 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl p-4 sm:p-5 flex flex-col gap-3.5 max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-slate-100 text-slate-800">
                <TrendingUp className="w-4 h-4" />
              </span>
              <h2 className="text-sm font-extrabold text-slate-900">{t.trendsTitle}</h2>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">{t.trendsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Route & Direction Controls */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span
              style={{ backgroundColor: routeColor }}
              className="px-2.5 py-1 rounded-lg text-white text-xs font-extrabold shrink-0"
            >
              {routeCode || 'BUS'}
            </span>
            <select
              value={effectiveRouteId}
              onChange={(e) => setRouteId(e.target.value)}
              className="flex-1 min-w-0 min-h-10 bg-slate-50 text-slate-900 text-xs font-semibold rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.route_code} — {r.name}
                </option>
              ))}
            </select>
          </div>

          {selectedRouteObj && (
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setDirection('ALL')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
                  direction === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.bothDirections}
              </button>
              <button
                type="button"
                onClick={() => setDirection('OUTBOUND')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
                  direction === 'OUTBOUND'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                → {selectedRouteObj.destination}
              </button>
              <button
                type="button"
                onClick={() => setDirection('INBOUND')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
                  direction === 'INBOUND'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                → {selectedRouteObj.origin}
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs font-medium text-slate-500">
            {t.trendsLoading}
          </div>
        ) : errorMsg ? (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-3 py-2.5 rounded-xl">
            {errorMsg}
          </div>
        ) : !trendData || trendData.totalVotes === 0 ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center flex flex-col items-center gap-2">
            <BarChart3 className="w-6 h-6 text-slate-400" />
            <p className="text-xs text-slate-600 leading-relaxed">{t.trendsNoData}</p>
          </div>
        ) : (
          <>
            {/* Peak Insight Banner */}
            {peakSummary && (
              <div className="bg-slate-900 text-white rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold leading-snug">
                    {t.trendsPeakInsight(
                      routeCode,
                      formatHourLabel(peakSummary.hour),
                      t.crowd[peakSummary.crowdLevel]?.label || peakSummary.crowdLevel
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    {t.trendsVotesCount(trendData.totalVotes)} · {trendData.daysAnalyzed}d
                  </div>
                </div>
                {trendData.currentPrediction && (
                  <div className="bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5 text-right shrink-0">
                    <div className="text-[10px] text-slate-300">{t.trendsNowLabel}</div>
                    <div className="text-[11px] font-extrabold text-white">
                      {t.crowd[trendData.currentPrediction.crowdLevel]?.label}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Hourly Trend Bar Chart */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex flex-col gap-2">
              <div className="h-36 flex items-end gap-1 pt-2">
                {hourly.map((entry) => {
                  const hasVotes = entry.voteCount > 0 && entry.avgScore !== null;
                  const heightPct = hasVotes
                    ? Math.max(20, Math.round((entry.avgScore / 4) * 100))
                    : 10;
                  const barColor = hasVotes
                    ? BAR_COLORS[entry.crowdLevel] || 'bg-slate-400'
                    : 'bg-slate-200';
                  const isSelected = selectedHour === entry.hour;
                  const isCurrent = trendData.currentColomboHour === entry.hour;

                  return (
                    <button
                      key={entry.hour}
                      type="button"
                      onClick={() => setSelectedHour(entry.hour)}
                      title={`${formatHourLabel(entry.hour)}: ${
                        hasVotes
                          ? `${t.crowd[entry.crowdLevel]?.label} (${t.trendsVotesCount(
                              entry.voteCount
                            )})`
                          : t.trendsNoVotesHour
                      }`}
                      className="flex-1 h-full flex flex-col justify-end items-center gap-1 group focus:outline-none"
                    >
                      <div className="w-full flex-1 flex items-end">
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full rounded-t-md transition-all ${barColor} ${
                            isSelected
                              ? 'ring-2 ring-slate-900 ring-offset-1'
                              : 'opacity-85 group-hover:opacity-100'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[9px] font-bold leading-none ${
                          isCurrent
                            ? 'text-slate-900 underline decoration-2'
                            : isSelected
                              ? 'text-slate-900'
                              : 'text-slate-400'
                        }`}
                      >
                        {entry.hour % 3 === 0 || isSelected || isCurrent
                          ? formatHourLabel(entry.hour, true)
                          : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Hour Breakdown */}
              {activeHourObj && (
                <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-bold text-slate-900">
                      {formatHourLabel(activeHourObj.hour)}
                    </span>
                    {activeHourObj.voteCount > 0 ? (
                      <span
                        className={`font-extrabold ${
                          TEXT_COLORS[activeHourObj.crowdLevel] || 'text-slate-700'
                        }`}
                      >
                        {t.crowd[activeHourObj.crowdLevel]?.label ||
                          activeHourObj.crowdLevel}
                      </span>
                    ) : (
                      <span className="text-slate-500 text-[11px]">
                        {t.trendsNoVotesHour}
                      </span>
                    )}
                  </div>
                  {activeHourObj.voteCount > 0 && (
                    <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                      {t.trendsVotesCount(activeHourObj.voteCount)}
                    </span>
                  )}
                </div>
              )}

              {/* Legend */}
              <div className="flex items-center justify-between gap-2 pt-1 text-[10px] font-semibold text-slate-500 flex-wrap">
                {(['LOW', 'MODERATE', 'HIGH', 'PACKED']).map((lvl) => (
                  <span key={lvl} className="inline-flex items-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${BAR_COLORS[lvl]}`} />
                    <span>{t.crowd[lvl]?.label}</span>
                  </span>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
