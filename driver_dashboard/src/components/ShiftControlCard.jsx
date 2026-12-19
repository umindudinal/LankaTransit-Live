import {
  AlertTriangle,
  Bus,
  Navigation,
  Square,
  Sun,
  Wrench,
} from 'lucide-react';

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
  activeIncident,
  isReportingIncident,
  onReportIncident,
}) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
      <div className="text-xs font-bold text-slate-800">{t.driverShiftCardTitle}</div>

      {routeObj && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={isSharingShift || isStartingShift}
            onClick={() => onChangeDirection('OUTBOUND')}
            className={`min-h-10.5 px-2.5 py-2 rounded-xl border text-xs font-bold truncate transition disabled:opacity-60 ${
              direction === 'OUTBOUND'
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            → {routeObj.destination}
          </button>
          <button
            type="button"
            disabled={isSharingShift || isStartingShift}
            onClick={() => onChangeDirection('INBOUND')}
            className={`min-h-10.5 px-2.5 py-2 rounded-xl border text-xs font-bold truncate transition disabled:opacity-60 ${
              direction === 'INBOUND'
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            → {routeObj.origin}
          </button>
        </div>
      )}

      <button
        type="button"
        disabled={isStartingShift || (!isSharingShift && !isVerified)}
        onClick={isSharingShift ? onEndShift : onStartShift}
        className={`w-full min-h-12 py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-50 ${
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

      {isSharingShift && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {t.driverShiftLive}
            </span>
            {wakeLockActive && (
              <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Sun className="w-3 h-3" /> {t.screenAwake}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-600">
            {t.speedLabel}:{' '}
            <strong className="text-slate-900">
              {currentSpeed !== null ? `${currentSpeed} km/h` : '—'}
            </strong>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              disabled={isReportingIncident}
              onClick={() => onReportIncident('HEAVY_TRAFFIC')}
              className={`p-2 rounded-lg border text-left text-[11px] font-bold flex items-center gap-1.5 transition ${
                activeIncident?.type === 'HEAVY_TRAFFIC'
                  ? 'bg-amber-50 border-amber-400 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-amber-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>{t.incidentTypes.HEAVY_TRAFFIC.label}</span>
            </button>
            <button
              type="button"
              disabled={isReportingIncident}
              onClick={() => onReportIncident('BREAKDOWN')}
              className={`p-2 rounded-lg border text-left text-[11px] font-bold flex items-center gap-1.5 transition ${
                activeIncident?.type === 'BREAKDOWN'
                  ? 'bg-red-50 border-red-400 text-red-900'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-red-300'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span>{t.incidentTypes.BREAKDOWN.label}</span>
            </button>
          </div>
          {activeIncident?.type && (
            <button
              type="button"
              disabled={isReportingIncident}
              onClick={() => onReportIncident('CLEAR')}
              className="text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-slate-200/70 px-2.5 py-1 rounded-lg self-start"
            >
              {t.incidentClear}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
