import {
  BadgeCheck,
  Bus,
  Download,
  Globe,
  LogOut,
  MapPin,
  Phone,
  RefreshCw,
  User,
} from 'lucide-react';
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
    <div className="flex flex-col gap-3.5">
      {/* Bus Identity Header Card */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            style={{ backgroundColor: badgeColor }}
            className="h-12 min-w-12 px-3 rounded-2xl text-white text-sm font-extrabold flex items-center justify-center shrink-0"
          >
            {routeCode || 'BUS'}
          </span>
          <div className="min-w-0">
            <div className="text-base font-extrabold text-slate-900 truncate">
              {bus.vehicle_identifier}
            </div>
            <div className="mt-0.5">
              {bus.is_verified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  {t.verifiedBusBadge}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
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
          className="p-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshingStatus ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Bus & Crew Metadata List */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 text-xs font-extrabold text-slate-900">
          {t.profileTitle}
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="text-slate-500 flex items-center gap-2 shrink-0">
              <MapPin className="w-4 h-4 text-slate-400" />
              {t.profileRouteLabel}
            </span>
            <span className="font-bold text-slate-900 text-right truncate">
              {routeObj ? `${routeObj.route_code} — ${routeObj.name}` : routeCode}
            </span>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="text-slate-500 flex items-center gap-2 shrink-0">
              <Bus className="w-4 h-4 text-slate-400" />
              {t.profileTypeLabel}
            </span>
            <span className="font-bold text-slate-900">
              {getBusTypeLabel(bus.bus_type, t)}
            </span>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="text-slate-500 flex items-center gap-2 shrink-0">
              <User className="w-4 h-4 text-slate-400" />
              {t.profileCrewLabel}
            </span>
            <span className="font-bold text-slate-900">{bus.driver_name}</span>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="text-slate-500 flex items-center gap-2 shrink-0">
              <Phone className="w-4 h-4 text-slate-400" />
              {t.profilePhoneLabel}
            </span>
            <span className="font-bold text-slate-900">{bus.contact_phone}</span>
          </div>
        </div>
      </div>

      {/* App Preferences */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
        <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
          <Globe className="w-4 h-4 text-slate-400" />
          {t.profileLanguage}
        </span>
        <div className="inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs font-bold">
          <button
            type="button"
            onClick={() => onToggleLanguage('en')}
            className={`px-3 py-1 rounded-lg transition ${
              lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => onToggleLanguage('si')}
            className={`px-3 py-1 rounded-lg transition ${
              lang === 'si' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            සිංහල
          </button>
        </div>
      </div>

      {canInstall && (
        <button
          type="button"
          onClick={onInstall}
          className="w-full min-h-12 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-3 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm transition"
        >
          <Download className="w-4 h-4" />
          <span>{t.installFull}</span>
        </button>
      )}

      {/* Sign Out CTA */}
      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-12 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold py-3 px-4 rounded-2xl flex items-center justify-center gap-2 transition"
      >
        <LogOut className="w-4 h-4" />
        <span>{t.driverLogoutCta}</span>
      </button>
    </div>
  );
}
