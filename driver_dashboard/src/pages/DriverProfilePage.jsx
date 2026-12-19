import { BadgeCheck, Download, LogOut, RefreshCw } from 'lucide-react';
import { getRouteBadgeColor } from '../utils/driverSession';
import { getBusTypeLabel } from '../utils/tripMeta';

export default function DriverProfilePage({
  t,
  lang,
  onToggleLanguage,
  bus,
  routeObj,
  routeCode,
  refreshingStatus,
  onRefreshStatus,
  canInstall,
  onInstall,
  onLogout,
}) {
  const badgeColor = getRouteBadgeColor(routeCode);

  return (
    <div className="flex flex-col gap-3">
      {/* Bus Summary Row */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            style={{ backgroundColor: badgeColor }}
            className="px-2.5 py-1 rounded-md text-white text-xs font-extrabold shrink-0"
          >
            {routeCode || 'BUS'}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-900 truncate">
              {bus.vehicle_identifier}
            </div>
            <div className="mt-0.5">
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
          </div>
        </div>

        <button
          type="button"
          disabled={refreshingStatus}
          onClick={onRefreshStatus}
          title={t.driverCheckStatus}
          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshingStatus ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Bus & Crew Details List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 text-xs font-bold text-slate-800">
          {t.profileTitle}
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-slate-500 shrink-0">{t.profileRouteLabel}</span>
            <span className="font-bold text-slate-900 text-right truncate">
              {routeObj ? `${routeObj.route_code} — ${routeObj.name}` : routeCode}
            </span>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-slate-500 shrink-0">{t.profileTypeLabel}</span>
            <span className="font-bold text-slate-900">
              {getBusTypeLabel(bus.bus_type, t)}
            </span>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-slate-500 shrink-0">{t.profileCrewLabel}</span>
            <span className="font-bold text-slate-900">{bus.driver_name}</span>
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-slate-500 shrink-0">{t.profilePhoneLabel}</span>
            <span className="font-bold text-slate-900">{bus.contact_phone}</span>
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-slate-500 shrink-0">{t.profileLanguage}</span>
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => onToggleLanguage('en')}
                className={`px-2.5 py-0.5 rounded-md transition ${
                  lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onToggleLanguage('si')}
                className={`px-2.5 py-0.5 rounded-md transition ${
                  lang === 'si' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                සිංහල
              </button>
            </div>
          </div>
        </div>
      </div>

      {canInstall && (
        <button
          type="button"
          onClick={onInstall}
          className="w-full h-10 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl px-4 flex items-center justify-center gap-2 transition"
        >
          <Download className="w-4 h-4" />
          <span>{t.installFull}</span>
        </button>
      )}

      <button
        type="button"
        onClick={onLogout}
        className="w-full h-10 bg-white hover:bg-red-50 text-red-600 border border-slate-200 text-xs font-bold rounded-xl px-4 flex items-center justify-center gap-2 transition"
      >
        <LogOut className="w-4 h-4" />
        <span>{t.driverLogoutCta}</span>
      </button>
    </div>
  );
}
