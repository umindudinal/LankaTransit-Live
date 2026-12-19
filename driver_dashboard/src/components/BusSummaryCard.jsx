import { BadgeCheck, LogOut, RefreshCw } from 'lucide-react';
import { getRouteBadgeColor } from '../utils/driverSession';
import { getBusTypeLabel } from '../utils/tripMeta';

export default function BusSummaryCard({
  t,
  bus,
  routeCode,
  refreshing,
  onRefreshStatus,
  onLogout,
}) {
  const routeBadgeColor = getRouteBadgeColor(routeCode);

  return (
    <>
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            style={{ backgroundColor: routeBadgeColor }}
            className="px-2.5 py-1 rounded-lg text-white text-xs font-extrabold shrink-0"
          >
            {routeCode || 'BUS'}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-extrabold text-slate-900 truncate">
                {bus.vehicle_identifier}
              </span>
              {bus.is_verified ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <BadgeCheck className="w-3 h-3" />
                  {t.verifiedBusBadge}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  {t.driverPendingBadge}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {getBusTypeLabel(bus.bus_type, t)} • {bus.driver_name}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title={t.driverLogoutCta}
          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0 transition"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>

      {!bus.is_verified && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-col gap-2">
          <p className="text-xs font-medium text-amber-900 leading-relaxed">
            {t.driverPendingBanner}
          </p>
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefreshStatus}
            className="self-start inline-flex items-center gap-1.5 text-[11px] font-bold bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-lg transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t.driverCheckStatus}</span>
          </button>
        </div>
      )}
    </>
  );
}
