import {
  AlertTriangle,
  ArrowRight,
  Bus,
  Check,
  Clock,
  Gauge,
  Navigation,
  Square,
  Sun,
  Wrench,
} from 'lucide-react';

function formatShiftDuration(totalSeconds) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export default function ShiftControlCard({
  t,
  routeObj,
  isVerified,
  direction,
  onChangeDirection,
  isSharingShift,
  isStartingShift,
  onStartShift,
  onEndShift,
  wakeLockActive,
  currentSpeed,
  elapsedSeconds = 0,
  activeIncident,
  isReportingIncident,
  onReportIncident,
}) {
  return (
    <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-sm flex flex-col gap-3.5">
      {/* Direction Picker */}
      {routeObj && (
        <div>
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
            {t.shiftDirectionLabel}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'OUTBOUND', label: routeObj.destination },
              { key: 'INBOUND', label: routeObj.origin },
            ].map((item) => {
              const selected = direction === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={isSharingShift || isStartingShift}
                  onClick={() => onChangeDirection(item.key)}
                  className={`min-h-12 px-3 py-2 rounded-2xl border text-left transition flex items-center justify-between gap-1.5 disabled:opacity-60 ${
                    selected
                      ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`text-[10px] font-semibold ${
                        selected ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {t.shiftTowards}
                    </div>
                    <div className="text-xs font-extrabold truncate flex items-center gap-1">
                      <ArrowRight className="w-3 h-3 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                  </div>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Telemetry Cockpit Strip */}
      {isSharingShift ? (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {t.driverShiftLive}
            </span>
            {wakeLockActive && (
              <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Sun className="w-3 h-3" /> {t.screenAwake}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Gauge className="w-3 h-3" />
                {t.speedLabel}
              </div>
              <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                {currentSpeed !== null ? `${currentSpeed} km/h` : '—'}
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {t.shiftDurationLabel}
              </div>
              <div className="text-lg font-extrabold text-slate-900 mt-0.5 tabular-nums">
                {formatShiftDuration(elapsedSeconds)}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-3.5 py-2.5 text-[11px] font-medium text-slate-500">
          {t.shiftReadyHint}
        </div>
      )}

      {/* Primary Action CTA */}
      <button
        type="button"
        disabled={isStartingShift || (!isSharingShift && !isVerified)}
        onClick={isSharingShift ? onEndShift : onStartShift}
        className={`w-full min-h-14 py-3.5 px-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-50 ${
          isSharingShift
            ? 'bg-red-600 hover:bg-red-700 text-white'
            : 'bg-slate-900 hover:bg-slate-800 text-white'
        }`}
      >
        {isSharingShift ? (
          <>
            <Square className="w-4 h-4 fill-current" />
            <span>{t.driverEndShiftCta}</span>
          </>
        ) : isStartingShift ? (
          <>
            <Navigation className="w-4 h-4 animate-spin" />
            <span>{t.driverStartingShift}</span>
          </>
        ) : (
          <>
            <Bus className="w-4 h-4" />
            <span>{t.driverStartShiftCta}</span>
          </>
        )}
      </button>

      {/* Road Incident Quick Actions (Live Shift Only) */}
      {isSharingShift && (
        <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {t.shiftQuickAlerts}
            </span>
            {activeIncident?.type && (
              <button
                type="button"
                disabled={isReportingIncident}
                onClick={() => onReportIncident('CLEAR')}
                className="text-[11px] font-bold text-slate-700 hover:text-slate-950 bg-slate-100 px-2.5 py-1 rounded-lg"
              >
                {t.incidentClear}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isReportingIncident}
              onClick={() => onReportIncident('HEAVY_TRAFFIC')}
              className={`p-3 rounded-2xl border text-left text-xs font-bold flex items-center gap-2 transition ${
                activeIncident?.type === 'HEAVY_TRAFFIC'
                  ? 'bg-amber-50 border-amber-400 text-amber-900 ring-2 ring-amber-400/25'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-300'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="truncate">{t.incidentTypes.HEAVY_TRAFFIC.label}</span>
            </button>

            <button
              type="button"
              disabled={isReportingIncident}
              onClick={() => onReportIncident('BREAKDOWN')}
              className={`p-3 rounded-2xl border text-left text-xs font-bold flex items-center gap-2 transition ${
                activeIncident?.type === 'BREAKDOWN'
                  ? 'bg-red-50 border-red-400 text-red-900 ring-2 ring-red-400/25'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-red-300'
              }`}
            >
              <Wrench className="w-4 h-4 text-red-600 shrink-0" />
              <span className="truncate">{t.incidentTypes.BREAKDOWN.label}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
