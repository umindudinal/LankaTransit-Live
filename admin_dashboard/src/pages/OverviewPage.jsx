import { AlertTriangle, ArrowRight, BadgeCheck, CheckCircle2, Phone } from 'lucide-react';
import AdminStatsGrid from '../components/AdminStatsGrid';
import CrowdTelemetryCard from '../components/CrowdTelemetryCard';
import RouteFleetChart from '../components/RouteFleetChart';
import {
  BUS_TYPE_LABELS,
  CROWD_META,
  formatRelativeTime,
  getRouteColor,
} from '../utils/adminHelpers';

export default function OverviewPage({
  overview,
  busyId,
  onNavigate,
  onVerifyToggle,
  onClearIncident,
}) {
  const { stats, buses = [], activeTrips = [], routes = [] } = overview;

  const pendingBuses = buses.filter((b) => !b.is_verified).slice(0, 5);
  const topTrips = [...activeTrips]
    .sort((a, b) => Number(Boolean(b.incident?.type)) - Number(Boolean(a.incident?.type)))
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-4">
      <AdminStatsGrid
        stats={stats}
        activeTrips={activeTrips}
        onNavigate={onNavigate}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <RouteFleetChart
            routes={routes}
            buses={buses}
            activeTrips={activeTrips}
            onSelectRoute={(routeCode) => onNavigate('fleet', 'ALL', routeCode)}
          />
        </div>
        <div className="xl:col-span-5">
          <CrowdTelemetryCard
            activeTrips={activeTrips}
            onOpenTrips={() => onNavigate('trips')}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pending Approvals Queue */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-extrabold text-slate-900">
                Pending Driver Approvals
              </h2>
              <p className="text-[11px] text-slate-500">
                Buses awaiting admin verification
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fleet', 'PENDING')}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-slate-900"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {pendingBuses.length === 0 ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-2.5 text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="text-xs font-semibold">
                All registered buses are verified.
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {pendingBuses.map((bus) => {
                const isBusy = busyId === bus.id;
                const routeCode = bus.routes?.route_code || 'BUS';
                return (
                  <div
                    key={bus.id}
                    className="p-3 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          style={{ backgroundColor: getRouteColor(routeCode) }}
                          className="px-1.5 py-0.5 rounded text-white text-[10px] font-extrabold shrink-0"
                        >
                          {routeCode}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {bus.vehicle_identifier}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {BUS_TYPE_LABELS[bus.bus_type] || bus.bus_type}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 truncate">
                        <span>{bus.driver_name}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {bus.contact_phone}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onVerifyToggle(bus, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition disabled:opacity-50"
                    >
                      <BadgeCheck className="w-3.5 h-3.5" /> Approve
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Trips & Alerts Preview */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-extrabold text-slate-900">
                Active Trips & Road Alerts
              </h2>
              <p className="text-[11px] text-slate-500">
                Live GPS feeds & incident reports
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('trips')}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-slate-900"
            >
              <span>All Trips</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {topTrips.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-xs text-slate-500">
              No active buses running right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {topTrips.map((trip) => {
                const crowd = CROWD_META[trip.crowd_status] || CROWD_META.MODERATE;
                const routeCode = trip.routes?.route_code || 'BUS';
                return (
                  <div
                    key={trip.id}
                    className="p-3 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          style={{ backgroundColor: getRouteColor(routeCode) }}
                          className="px-1.5 py-0.5 rounded text-white text-[10px] font-extrabold shrink-0"
                        >
                          {routeCode}
                        </span>
                        <span className="text-xs font-extrabold text-slate-900">
                          {trip.vehicle_identifier}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${crowd.badgeClass}`}
                        >
                          {crowd.shortLabel}
                        </span>
                        {trip.incident?.type && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            {trip.incident.type === 'BREAKDOWN' ? 'Breakdown' : 'Traffic'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        →{' '}
                        {trip.direction === 'INBOUND'
                          ? trip.routes?.origin
                          : trip.routes?.destination}{' '}
                        • {trip.current_speed_kmh || 0} km/h •{' '}
                        {formatRelativeTime(trip.last_updated)}
                      </div>
                    </div>

                    {trip.incident?.type ? (
                      <button
                        type="button"
                        disabled={busyId === trip.id}
                        onClick={() => onClearIncident(trip)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold shrink-0"
                      >
                        Clear
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-slate-600 shrink-0">
                        {trip.active_commuters_count || 0} riders
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
