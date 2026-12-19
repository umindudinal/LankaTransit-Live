import { useMemo, useState } from 'react';
import { AlertCircle, Bus, Check, Clock, Plus, Search, X } from 'lucide-react';
import ActiveTripCard from '../components/ActiveTripCard';
import AddBusForm from '../components/AddBusForm';
import AdminStatsGrid from '../components/AdminStatsGrid';
import BusCard from '../components/BusCard';

export default function AdminDashboardPage({
  overview,
  busyId,
  creatingBus,
  errorMsg,
  actionNotice,
  onVerifyToggle,
  onDeleteBus,
  onCreateBus,
  onForceEndTrip,
  onClearIncident,
}) {
  const [activeTab, setActiveTab] = useState('buses'); // 'buses' | 'trips'
  const [busFilter, setBusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'VERIFIED'
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [showAddBus, setShowAddBus] = useState(false);

  const {
    stats,
    activeTrips = [],
    routes: routesList = [],
    buses = [],
  } = overview;

  const filteredBuses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return buses.filter((bus) => {
      if (busFilter === 'PENDING' && bus.is_verified) return false;
      if (busFilter === 'VERIFIED' && !bus.is_verified) return false;
      if (!q) return true;
      return (
        bus.vehicle_identifier.toLowerCase().includes(q) ||
        bus.driver_name.toLowerCase().includes(q) ||
        String(bus.routes?.route_code || '').toLowerCase().includes(q) ||
        bus.contact_phone.toLowerCase().includes(q)
      );
    });
  }, [busFilter, buses, searchQuery]);

  const handleCreateSubmit = async (payload) => {
    const created = await onCreateBus(payload);
    if (created) setShowAddBus(false);
    return created;
  };

  const handleConfirmDelete = async (bus) => {
    const deleted = await onDeleteBus(bus);
    if (deleted) setConfirmDeleteId('');
  };

  return (
    <main className="max-w-5xl w-full mx-auto p-4 flex flex-col gap-4">
      <AdminStatsGrid stats={stats} />

      {actionNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold px-3.5 py-2.5 rounded-xl flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{actionNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs font-semibold px-3.5 py-2.5 rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Section Tabs */}
      <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl max-w-md">
        <button
          type="button"
          onClick={() => setActiveTab('buses')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
            activeTab === 'buses'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Bus className="w-3.5 h-3.5" />
          <span>Registered Buses ({stats.totalBuses})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('trips')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
            activeTab === 'trips'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Active Trips ({stats.activeTrips})</span>
        </button>
      </div>

      {activeTab === 'buses' ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row gap-2.5 justify-between sm:items-center">
            <div className="inline-flex bg-white border border-slate-200 p-1 rounded-xl gap-1 w-fit">
              {(['ALL', 'PENDING', 'VERIFIED']).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBusFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    busFilter === key
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {key === 'ALL'
                    ? `All (${stats.totalBuses})`
                    : key === 'PENDING'
                      ? `Pending (${stats.pendingBuses})`
                      : `Verified (${stats.verifiedBuses})`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex items-center flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search plate, driver, route..."
                  className="w-full min-h-10 bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowAddBus((prev) => !prev)}
                className="min-h-10 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition"
              >
                {showAddBus ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{showAddBus ? 'Close' : 'Add Verified Bus'}</span>
              </button>
            </div>
          </div>

          {showAddBus && (
            <AddBusForm
              routesList={routesList}
              creatingBus={creatingBus}
              onCreateBus={handleCreateSubmit}
            />
          )}

          {filteredBuses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No matching registered buses found.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredBuses.map((bus) => (
                <BusCard
                  key={bus.id}
                  bus={bus}
                  isBusy={busyId === bus.id}
                  confirmingDelete={confirmDeleteId === bus.id}
                  onVerifyToggle={onVerifyToggle}
                  onRequestDelete={setConfirmDeleteId}
                  onCancelDelete={() => setConfirmDeleteId('')}
                  onConfirmDelete={handleConfirmDelete}
                />
              ))}
            </div>
          )}
        </div>
      ) : activeTrips.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          No active live trips right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeTrips.map((trip) => (
            <ActiveTripCard
              key={trip.id}
              trip={trip}
              isBusy={busyId === trip.id}
              onClearIncident={onClearIncident}
              onForceEndTrip={onForceEndTrip}
            />
          ))}
        </div>
      )}
    </main>
  );
}
