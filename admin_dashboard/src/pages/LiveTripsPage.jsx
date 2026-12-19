import { useMemo, useState } from 'react';
import { AlertTriangle, Search } from 'lucide-react';
import ActiveTripCard from '../components/ActiveTripCard';

export default function LiveTripsPage({
  activeTrips = [],
  nowTs,
  busyId,
  onClearIncident,
  onForceEndTrip,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  const alertCount = activeTrips.filter((t) => t.incident?.type).length;

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeTrips.filter((trip) => {
      if (onlyAlerts && !trip.incident?.type) return false;
      if (!q) return true;
      return (
        trip.vehicle_identifier.toLowerCase().includes(q) ||
        String(trip.routes?.route_code || '').toLowerCase().includes(q) ||
        String(trip.routes?.name || '').toLowerCase().includes(q)
      );
    });
  }, [activeTrips, onlyAlerts, searchQuery]);

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex flex-col sm:flex-row gap-2.5 justify-between sm:items-center">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold text-slate-900">
            {activeTrips.length} Active Trip(s)
          </span>
          <button
            type="button"
            onClick={() => setOnlyAlerts((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
              onlyAlerts
                ? 'bg-amber-100 border-amber-300 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>Road Alerts Only ({alertCount})</span>
          </button>
        </div>

        <div className="relative flex items-center sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter plate or route..."
            className="w-full min-h-9.5 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
        </div>
      </div>

      {filteredTrips.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          {onlyAlerts
            ? 'No active road alerts right now.'
            : 'No active live trips matching your filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredTrips.map((trip) => (
            <ActiveTripCard
              key={trip.id}
              trip={trip}
              nowTs={nowTs}
              isBusy={busyId === trip.id}
              onClearIncident={onClearIncident}
              onForceEndTrip={onForceEndTrip}
            />
          ))}
        </div>
      )}
    </div>
  );
}
