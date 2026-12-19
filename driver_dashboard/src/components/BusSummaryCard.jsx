import { BadgeCheck, Clock, RefreshCw } from 'lucide-react';
import { getRouteBadgeColor } from '../utils/driverSession';
import { getBusTypeLabel } from '../utils/tripMeta';

export default function BusSummaryCard({
  t,
  bus,
  routeObj,
  routeCode,
  refreshing,
  onRefreshStatus,
}) {
  const routeBadgeColor = getRouteBadgeColor(routeCode);

  return (
    <>
      <div
        style={{ backgroundColor: routeBadgeColor }}
        className="rounded-3xl p-4 text-white shadow-sm flex flex-col gap-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-xl bg-white/20 backdrop-blur-xs text-white text-xs font-extrabold tracking-wide shrink-0">
              {routeCode || 'BUS'}
            </span>
            <div className="min-w-0">
              <div className="text-base font-extrabold tracking-tight truncate">
                {bus.vehicle_identifier}
              </div>
              <div className="text-[11px] text-white/85 font-medium truncate">
                {getBusTypeLabel(bus.bus_type, t)} • {bus.driver_name}
              </div>
            </div>
          </div>

          {bus.is_verified ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-white text-emerald-700 shrink-0 shadow-xs">
              <BadgeCheck className="w-3 h-3" />
              {t.verifiedBusBadge}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 shrink-0">
              <Clock className="w-3 h-3" />
              {t.driverPendingBadge}
            </span>
          )}
        </div>

        {routeObj && (
          <div className="bg-black/15 rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold">
            <span className="truncate">{routeObj.origin}</span>
            <span className="text-white/70 shrink-0">↔</span>
            <span className="truncate text-right">{routeObj.destination}</span>
          </div>
        )}
      </div>

      {!bus.is_verified && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-col gap-2.5">
          <p className="text-xs font-medium text-amber-900 leading-relaxed">
            {t.driverPendingBanner}
          </p>
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefreshStatus}
            className="self-start inline-flex items-center gap-1.5 text-xs font-bold bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-xl transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t.driverCheckStatus}</span>
          </button>
        </div>
      )}
    </>
  );
}
