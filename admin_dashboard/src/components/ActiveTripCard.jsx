import {
  AlertTriangle,
  BadgeCheck,
  Clock,
  Gauge,
  Users,
  XCircle,
} from 'lucide-react';
import {
  BUS_TYPE_LABELS,
  CROWD_META,
  formatRelativeTime,
  getRouteColor,
} from '../utils/adminHelpers';

export default function ActiveTripCard({
  trip,
  nowTs,
  isBusy,
  onClearIncident,
  onForceEndTrip,
}) {
  const crowd = CROWD_META[trip.crowd_status] || CROWD_META.MODERATE;
  const routeCode = trip.routes?.route_code || 'BUS';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col gap-3 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span
              style={{ backgroundColor: getRouteColor(routeCode) }}
              className="px-2 py-0.5 rounded-md text-white text-xs font-extrabold"
            >
              {routeCode}
            </span>
            <span className="text-sm font-extrabold text-slate-900">
              {trip.vehicle_identifier}
            </span>
            {trip.is_driver_trip && (
              <BadgeCheck className="w-4 h-4 text-emerald-600" />
            )}
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${crowd.badgeClass}`}
            >
              {crowd.label}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            →{' '}
            {trip.direction === 'INBOUND'
              ? trip.routes?.origin
              : trip.routes?.destination}{' '}
            • {BUS_TYPE_LABELS[trip.bus_type] || trip.bus_type}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full shrink-0">
          <Users className="w-3 h-3" /> {trip.active_commuters_count || 0}
        </span>
      </div>

      {trip.incident?.type && (
        <div className="flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl text-xs font-bold">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            {trip.incident.type === 'BREAKDOWN'
              ? 'Breakdown Alert'
              : 'Heavy Traffic Alert'}
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onClearIncident(trip)}
            className="text-[11px] bg-white border border-amber-300 px-2 py-0.5 rounded-lg hover:bg-amber-100/60"
          >
            Clear Alert
          </button>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Gauge className="w-3.5 h-3.5 text-slate-400" />
            <strong className="text-slate-700">
              {trip.current_speed_kmh || 0} km/h
            </strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{formatRelativeTime(trip.last_updated, nowTs)}</span>
          </span>
        </div>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onForceEndTrip(trip)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition disabled:opacity-50"
        >
          <XCircle className="w-3.5 h-3.5" /> Force End
        </button>
      </div>
    </div>
  );
}
