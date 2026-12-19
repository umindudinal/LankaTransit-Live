import { getRouteColor } from '../utils/adminHelpers';

export default function RouteFleetChart({
  routes = [],
  buses = [],
  activeTrips = [],
  onSelectRoute,
}) {
  const rows = routes
    .map((route) => {
      const routeBuses = buses.filter((b) => b.route_id === route.id);
      const verified = routeBuses.filter((b) => b.is_verified).length;
      const pending = routeBuses.length - verified;
      const liveCount = activeTrips.filter((t) => t.route_id === route.id).length;
      return {
        ...route,
        total: routeBuses.length,
        verified,
        pending,
        liveCount,
      };
    })
    .sort((a, b) => b.total - a.total || b.liveCount - a.liveCount);

  const maxTotal = Math.max(1, ...rows.map((r) => r.total));

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-extrabold text-slate-900">
            Fleet by Route
          </h2>
          <p className="text-[11px] text-slate-500">
            Select a route to inspect registered buses
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Verified
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            Pending
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400">
          No route data available.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((r) => {
            const verifiedPct = (r.verified / maxTotal) * 100;
            const pendingPct = (r.pending / maxTotal) * 100;
            const badgeColor = getRouteColor(r.route_code);
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRoute?.(r.route_code)}
                className="w-full text-left group rounded-xl px-2 py-1.5 -mx-2 hover:bg-slate-50 transition"
              >
                <div className="flex items-center justify-between text-xs mb-1 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ backgroundColor: badgeColor }}
                      className="px-2 py-0.5 rounded-md text-white text-[10px] font-extrabold shrink-0"
                    >
                      {r.route_code}
                    </span>
                    <span className="font-semibold text-slate-700 truncate group-hover:text-slate-900">
                      {r.origin} - {r.destination}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px]">
                    {r.liveCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                        {r.liveCount} live
                      </span>
                    )}
                    <span className="font-extrabold text-slate-900 w-6 text-right">
                      {r.total}
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                  {r.verified > 0 && (
                    <div
                      style={{ width: `${verifiedPct}%` }}
                      className="bg-emerald-500 h-full transition-all"
                    />
                  )}
                  {r.pending > 0 && (
                    <div
                      style={{ width: `${pendingPct}%` }}
                      className="bg-amber-400 h-full transition-all"
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
