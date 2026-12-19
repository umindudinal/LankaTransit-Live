import { ArrowRight, BadgeCheck, Bus, Map as MapIcon, Users } from 'lucide-react';
import { getRouteColor } from '../utils/adminHelpers';

export default function RoutesPage({
  routes = [],
  buses = [],
  activeTrips = [],
  onOpenRouteFleet,
  onOpenRouteMap,
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {routes.map((route) => {
        const routeBuses = buses.filter((b) => b.route_id === route.id);
        const verifiedCount = routeBuses.filter((b) => b.is_verified).length;
        const pendingCount = routeBuses.length - verifiedCount;
        const routeTrips = activeTrips.filter((t) => t.route_id === route.id);
        const riders = routeTrips.reduce(
          (sum, t) => sum + (t.active_commuters_count || 0),
          0
        );

        return (
          <div
            key={route.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    style={{ backgroundColor: getRouteColor(route.route_code) }}
                    className="px-2.5 py-1 rounded-lg text-white text-xs font-extrabold shrink-0"
                  >
                    {route.route_code}
                  </span>
                  <div className="text-sm font-extrabold text-slate-900 leading-tight">
                    {route.origin} - {route.destination}
                  </div>
                </div>
                {routeTrips.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0">
                    {routeTrips.length} Live
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">{route.name}</p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200/70 rounded-xl p-2.5">
              <div>
                <div className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-1">
                  <Bus className="w-3 h-3" /> Total
                </div>
                <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {routeBuses.length}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-1">
                  <BadgeCheck className="w-3 h-3 text-emerald-600" /> Verified
                </div>
                <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
                  {verifiedCount}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-500 flex items-center justify-center gap-1">
                  <Users className="w-3 h-3 text-slate-500" /> Riders
                </div>
                <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {riders}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-slate-100 gap-2">
              <span
                className={`text-[11px] font-semibold truncate ${
                  pendingCount > 0 ? 'text-amber-700' : 'text-slate-500'
                }`}
              >
                {pendingCount > 0 ? `${pendingCount} pending` : 'All verified'}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenRouteMap(route.route_code)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-950"
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenRouteFleet(route.route_code)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 hover:underline"
                >
                  <span>Fleet</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
