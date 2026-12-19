import { AlertTriangle, Users } from 'lucide-react';
import { CROWD_META } from '../utils/adminHelpers';

const CROWD_KEYS = ['LOW', 'MODERATE', 'HIGH', 'PACKED'];

export default function CrowdTelemetryCard({ activeTrips = [], onOpenTrips }) {
  const totalTrips = activeTrips.length;
  const totalRiders = activeTrips.reduce(
    (sum, t) => sum + (t.active_commuters_count || 0),
    0
  );
  const driverTrips = activeTrips.filter((t) => t.is_driver_trip).length;
  const incidents = activeTrips.filter((t) => t.incident?.type);

  const counts = CROWD_KEYS.reduce((acc, key) => {
    acc[key] = activeTrips.filter(
      (t) => (t.crowd_status || 'MODERATE') === key
    ).length;
    return acc;
  }, {});

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Live Crowd & Telemetry
            </h2>
            <p className="text-[11px] text-slate-500">
              Occupancy status across {totalTrips} active bus(es)
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTrips}
            className="text-[11px] font-bold text-slate-700 hover:text-slate-950 underline"
          >
            Monitor Live
          </button>
        </div>

        {/* Stacked Crowd Bar */}
        <div className="mt-4">
          <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden flex">
            {totalTrips > 0 ? (
              CROWD_KEYS.map((key) => {
                const count = counts[key];
                if (!count) return null;
                const pct = (count / totalTrips) * 100;
                return (
                  <div
                    key={key}
                    style={{ width: `${pct}%` }}
                    className={`${CROWD_META[key].barClass} h-full transition-all`}
                    title={`${CROWD_META[key].label}: ${count}`}
                  />
                );
              })
            ) : (
              <div className="w-full h-full bg-slate-100" />
            )}
          </div>
        </div>

        {/* Breakdown Grid */}
        <div className="grid grid-cols-2 gap-2.5 mt-4">
          {CROWD_KEYS.map((key) => {
            const meta = CROWD_META[key];
            const count = counts[key];
            const pct = totalTrips > 0 ? Math.round((count / totalTrips) * 100) : 0;
            return (
              <div
                key={key}
                className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5 flex items-center justify-between"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.barClass}`} />
                  <span className="text-xs font-semibold text-slate-700 truncate">
                    {meta.shortLabel}
                  </span>
                </div>
                <div className="text-xs font-extrabold text-slate-900 shrink-0">
                  {count}{' '}
                  <span className="text-[10px] font-semibold text-slate-400">
                    ({pct}%)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Highlights */}
      <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Driver / Total
            </div>
            <div className="text-xs font-extrabold text-slate-900">
              {driverTrips}/{totalTrips} trips • {totalRiders} riders
            </div>
          </div>
        </div>

        <div
          className={`rounded-xl border px-3 py-2.5 flex items-center gap-2.5 ${
            incidents.length > 0
              ? 'bg-amber-50 border-amber-200'
              : 'bg-slate-50 border-slate-200/70'
          }`}
        >
          <div
            className={`w-8 h-8 rounded-lg border flex items-center justify-center ${
              incidents.length > 0
                ? 'bg-white border-amber-200 text-amber-600'
                : 'bg-white border-slate-200 text-slate-500'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Road Alerts
            </div>
            <div
              className={`text-xs font-extrabold ${
                incidents.length > 0 ? 'text-amber-900' : 'text-slate-900'
              }`}
            >
              {incidents.length > 0
                ? `${incidents.length} active alert(s)`
                : 'All clear'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
