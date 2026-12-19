import { Bus } from 'lucide-react';
import { getRouteBadgeColor } from '../utils/driverSession';

export default function DriverHeader({
  t,
  isOnline,
  lang,
  onToggleLanguage,
  driverPlate,
  routeCode,
  isSharingShift,
}) {
  const badgeColor = getRouteBadgeColor(routeCode);

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shrink-0">
      <div className="max-w-md mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {routeCode ? (
            <span
              style={{ backgroundColor: badgeColor }}
              className="h-8 min-w-8 px-2 rounded-lg text-white text-xs font-extrabold flex items-center justify-center shrink-0"
            >
              {routeCode}
            </span>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Bus className="w-4 h-4" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-extrabold text-slate-900 truncate">
                {driverPlate || t.brandName}
              </h1>
              {isSharingShift && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {t.live}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isOnline ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              <span className="truncate">
                {t.brandName} • {isOnline ? t.live : t.offline}
              </span>
            </div>
          </div>
        </div>

        <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold shrink-0">
          <button
            type="button"
            onClick={() => onToggleLanguage('en')}
            className={`px-2 py-0.5 rounded-md transition ${
              lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => onToggleLanguage('si')}
            className={`px-2 py-0.5 rounded-md transition ${
              lang === 'si' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            සිං
          </button>
        </div>
      </div>
    </header>
  );
}
