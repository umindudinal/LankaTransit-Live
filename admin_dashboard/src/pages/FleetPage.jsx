import { useMemo, useState } from 'react';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import BusCard from '../components/BusCard';
import BusTable from '../components/BusTable';

export default function FleetPage({
  overview,
  nowTs,
  busFilter,
  routeFilter,
  onChangeBusFilter,
  onChangeRouteFilter,
  busyId,
  onVerifyToggle,
  onDeleteBus,
  onOpenAddBus,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'grid'
  const [confirmDeleteId, setConfirmDeleteId] = useState('');

  const { stats, routes = [] } = overview;

  const filteredBuses = useMemo(() => {
    const list = overview.buses || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((bus) => {
      if (busFilter === 'PENDING' && bus.is_verified) return false;
      if (busFilter === 'VERIFIED' && !bus.is_verified) return false;
      if (routeFilter !== 'ALL' && bus.routes?.route_code !== routeFilter) return false;
      if (!q) return true;
      return (
        bus.vehicle_identifier.toLowerCase().includes(q) ||
        bus.driver_name.toLowerCase().includes(q) ||
        String(bus.routes?.route_code || '').toLowerCase().includes(q) ||
        bus.contact_phone.toLowerCase().includes(q)
      );
    });
  }, [busFilter, overview.buses, routeFilter, searchQuery]);

  const handleConfirmDelete = async (bus) => {
    const deleted = await onDeleteBus(bus);
    if (deleted) setConfirmDeleteId('');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex flex-col lg:flex-row gap-3 justify-between lg:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-100 border border-slate-200 p-1 rounded-xl gap-1">
            {(['ALL', 'PENDING', 'VERIFIED']).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => onChangeBusFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  busFilter === key
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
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

          <select
            value={routeFilter}
            onChange={(e) => onChangeRouteFilter(e.target.value)}
            className="min-h-9.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          >
            <option value="ALL">All Routes</option>
            {routes.map((r) => (
              <option key={r.id} value={r.route_code}>
                Route {r.route_code} — {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plate, driver, phone..."
              className="w-full min-h-9.5 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div className="hidden md:inline-flex bg-slate-100 border border-slate-200 p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Table view"
              className={`p-1.5 rounded-lg transition ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              className={`p-1.5 rounded-lg transition ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenAddBus}
            className="min-h-9.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Verified Bus</span>
          </button>
        </div>
      </div>

      {filteredBuses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          No matching registered buses found for this filter.
        </div>
      ) : viewMode === 'table' ? (
        <>
          <div className="hidden md:block">
            <BusTable
              buses={filteredBuses}
              nowTs={nowTs}
              busyId={busyId}
              confirmDeleteId={confirmDeleteId}
              onVerifyToggle={onVerifyToggle}
              onRequestDelete={setConfirmDeleteId}
              onCancelDelete={() => setConfirmDeleteId('')}
              onConfirmDelete={handleConfirmDelete}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredBuses.map((bus) => (
              <BusCard
                key={bus.id}
                bus={bus}
                nowTs={nowTs}
                isBusy={busyId === bus.id}
                confirmingDelete={confirmDeleteId === bus.id}
                onVerifyToggle={onVerifyToggle}
                onRequestDelete={setConfirmDeleteId}
                onCancelDelete={() => setConfirmDeleteId('')}
                onConfirmDelete={handleConfirmDelete}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredBuses.map((bus) => (
            <BusCard
              key={bus.id}
              bus={bus}
              nowTs={nowTs}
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
  );
}
