import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import AddBusModal from './components/AddBusModal';
import AdminSidebar from './components/AdminSidebar';
import AdminTopbar from './components/AdminTopbar';
import AdminLoginPage from './pages/AdminLoginPage';
import FleetPage from './pages/FleetPage';
import LiveMapPage from './pages/LiveMapPage';
import LiveTripsPage from './pages/LiveTripsPage';
import OverviewPage from './pages/OverviewPage';
import RoutesPage from './pages/RoutesPage';
import {
  clearAdminTripIncident,
  createAdminBus,
  deleteAdminBus,
  fetchAdminOverview,
  forceEndAdminTrip,
  verifyAdminBus,
} from './services/adminApi';
import { supabase } from './services/supabaseClient';
import {
  readStoredAdminSession,
  writeStoredAdminSession,
} from './utils/adminHelpers';

const LIVE_POLL_MS = 1000;

export default function App() {
  const [adminSession, setAdminSession] = useState(() => readStoredAdminSession());
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [creatingBus, setCreatingBus] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const [activeSection, setActiveSection] = useState('overview');
  const [busFilter, setBusFilter] = useState('ALL');
  const [routeFilter, setRouteFilter] = useState('ALL');
  const [mapRouteFilter, setMapRouteFilter] = useState('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [addBusModalOpen, setAddBusModalOpen] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [realtimeActive, setRealtimeActive] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState('');
  const [nowTs, setNowTs] = useState(() => Date.now());

  const syncInFlightRef = useRef(false);
  const adminToken = adminSession?.token || '';

  const notifyAction = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(''), 3500);
  };

  const formatSyncClock = () =>
    new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const fetchOverview = useCallback(
    async (tokenToUse, silent = false) => {
      const token = tokenToUse ?? adminToken;
      if (!token) return;
      if (silent && syncInFlightRef.current) return;

      syncInFlightRef.current = true;
      if (!silent) setLoading(true);
      if (!silent) setErrorMsg('');

      try {
        const data = await fetchAdminOverview(token);
        setOverview(data);
        setLastSyncedTime(formatSyncClock());
        setNowTs(Date.now());
      } catch (err) {
        const status = err.response?.status;
        if (status === 401 || status === 429) {
          writeStoredAdminSession(null);
          setAdminSession(null);
          setOverview(null);
          setErrorMsg(err.response?.data?.error || err.message);
        } else if (!silent) {
          setErrorMsg(err.response?.data?.error || err.message);
        }
      } finally {
        syncInFlightRef.current = false;
        if (!silent) setLoading(false);
      }
    },
    [adminToken]
  );

  useEffect(() => {
    if (!adminToken || overview) return undefined;
    let active = true;

    fetchAdminOverview(adminToken)
      .then((data) => {
        if (!active) return;
        setOverview(data);
        setLastSyncedTime(formatSyncClock());
        setNowTs(Date.now());
      })
      .catch((err) => {
        if (!active) return;
        const status = err.response?.status;
        if (status === 401 || status === 429) {
          writeStoredAdminSession(null);
          setAdminSession(null);
          setOverview(null);
        }
        setErrorMsg(err.response?.data?.error || err.message);
      });

    return () => {
      active = false;
    };
  }, [adminToken, overview]);

  // 1-second UI ticker so relative timestamps ("1s ago", "2s ago") update every second
  useEffect(() => {
    if (!adminToken || !overview) return undefined;
    const ticker = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setNowTs(Date.now());
      }
    }, 1000);
    return () => clearInterval(ticker);
  }, [adminToken, overview]);

  // 1-second background sync when live updates are enabled
  useEffect(() => {
    if (!adminToken || !overview || !autoRefresh) return undefined;
    const syncNow = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        fetchOverview(adminToken, true);
      }
    };
    const timer = setInterval(syncNow, LIVE_POLL_MS);
    document.addEventListener('visibilitychange', syncNow);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', syncNow);
    };
  }, [adminToken, autoRefresh, fetchOverview, overview]);

  // Instant push updates via Supabase Realtime (active_trips, registered_buses, crowd_votes)
  useEffect(() => {
    if (!supabase || !adminToken || !overview || !autoRefresh) {
      return undefined;
    }

    const onDbChange = () => {
      if (document.visibilityState === 'visible') {
        fetchOverview(adminToken, true);
      }
    };

    const channel = supabase
      .channel('admin-live-ops')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'active_trips' },
        onDbChange
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'registered_buses' },
        onDbChange
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'crowd_votes' },
        onDbChange
      )
      .subscribe((status) => {
        setRealtimeActive(status === 'SUBSCRIBED');
      });

    return () => {
      setRealtimeActive(false);
      supabase.removeChannel(channel);
    };
  }, [adminToken, autoRefresh, fetchOverview, overview]);

  const handleAuthenticated = async (nextSession) => {
    writeStoredAdminSession(nextSession);
    setAdminSession(nextSession);
    setErrorMsg('');
    await fetchOverview(nextSession.token);
  };

  const handleSignOut = () => {
    writeStoredAdminSession(null);
    setAdminSession(null);
    setOverview(null);
    setRealtimeActive(false);
    setErrorMsg('');
    setActionNotice('');
    setMobileMenuOpen(false);
    setAddBusModalOpen(false);
  };

  const handleNavigate = (section, nextBusFilter, nextRouteFilter) => {
    setActiveSection(section);
    if (nextBusFilter) setBusFilter(nextBusFilter);
    if (section === 'map') {
      setMapRouteFilter(nextRouteFilter || 'ALL');
      return;
    }
    if (nextRouteFilter) {
      setRouteFilter(nextRouteFilter);
    } else if (section === 'fleet' && !nextRouteFilter) {
      setRouteFilter('ALL');
    }
  };

  const handleVerifyToggle = async (bus, nextVerified) => {
    setBusyId(bus.id);
    setErrorMsg('');
    try {
      await verifyAdminBus(adminToken, bus.id, nextVerified);
      notifyAction(
        nextVerified
          ? `Approved ${bus.vehicle_identifier}`
          : `Revoked verification for ${bus.vehicle_identifier}`
      );
      await fetchOverview(adminToken);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleDeleteBus = async (bus) => {
    setBusyId(bus.id);
    setErrorMsg('');
    try {
      await deleteAdminBus(adminToken, bus.id);
      notifyAction(`Removed ${bus.vehicle_identifier}`);
      await fetchOverview(adminToken);
      return true;
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
      return false;
    } finally {
      setBusyId('');
    }
  };

  const handleCreateBus = async (payload) => {
    setCreatingBus(true);
    setErrorMsg('');
    try {
      const data = await createAdminBus(adminToken, payload);
      notifyAction(
        `Added & verified ${data.bus.vehicle_identifier} (PIN: ${payload.pin})`
      );
      await fetchOverview(adminToken);
      return true;
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
      return false;
    } finally {
      setCreatingBus(false);
    }
  };

  const handleForceEndTrip = async (trip) => {
    setBusyId(trip.id);
    setErrorMsg('');
    try {
      await forceEndAdminTrip(adminToken, trip.id);
      notifyAction(`Ended active trip ${trip.vehicle_identifier}`);
      await fetchOverview(adminToken);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleClearIncident = async (trip) => {
    setBusyId(trip.id);
    setErrorMsg('');
    try {
      await clearAdminTripIncident(adminToken, trip.id);
      notifyAction(`Cleared alert on ${trip.vehicle_identifier}`);
      await fetchOverview(adminToken);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setBusyId('');
    }
  };

  if (!adminSession || !overview) {
    return (
      <AdminLoginPage
        externalErrorMsg={errorMsg}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <AdminSidebar
        activeSection={activeSection}
        onSelectSection={(sec) => handleNavigate(sec)}
        stats={overview.stats}
        adminUser={adminSession.admin}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <AdminTopbar
          activeSection={activeSection}
          loading={loading}
          autoRefresh={autoRefresh}
          realtimeActive={realtimeActive}
          lastSyncedLabel={lastSyncedTime}
          onToggleAutoRefresh={() => setAutoRefresh((prev) => !prev)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefresh={() => fetchOverview(adminToken)}
          onOpenAddBus={() => setAddBusModalOpen(true)}
        />

        <main className="max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col gap-4">
          {actionNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-xs">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-800 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-xs">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {activeSection === 'overview' && (
            <OverviewPage
              overview={overview}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'map' && (
            <LiveMapPage
              routes={overview.routes || []}
              buses={overview.buses || []}
              activeTrips={overview.activeTrips || []}
              nowTs={nowTs}
              selectedRoute={mapRouteFilter}
              onSelectRoute={setMapRouteFilter}
              busyId={busyId}
              onClearIncident={handleClearIncident}
              onForceEndTrip={handleForceEndTrip}
              onInspectRouteFleet={(routeCode) =>
                handleNavigate('fleet', 'ALL', routeCode)
              }
            />
          )}

          {activeSection === 'fleet' && (
            <FleetPage
              overview={overview}
              nowTs={nowTs}
              busFilter={busFilter}
              routeFilter={routeFilter}
              onChangeBusFilter={setBusFilter}
              onChangeRouteFilter={setRouteFilter}
              busyId={busyId}
              onVerifyToggle={handleVerifyToggle}
              onDeleteBus={handleDeleteBus}
              onOpenAddBus={() => setAddBusModalOpen(true)}
            />
          )}

          {activeSection === 'trips' && (
            <LiveTripsPage
              activeTrips={overview.activeTrips || []}
              nowTs={nowTs}
              busyId={busyId}
              onClearIncident={handleClearIncident}
              onForceEndTrip={handleForceEndTrip}
            />
          )}

          {activeSection === 'routes' && (
            <RoutesPage
              routes={overview.routes || []}
              buses={overview.buses || []}
              activeTrips={overview.activeTrips || []}
              onOpenRouteFleet={(routeCode) =>
                handleNavigate('fleet', 'ALL', routeCode)
              }
              onOpenRouteMap={(routeCode) =>
                handleNavigate('map', null, routeCode)
              }
            />
          )}
        </main>
      </div>

      <AddBusModal
        isOpen={addBusModalOpen}
        routesList={overview.routes || []}
        creatingBus={creatingBus}
        onClose={() => setAddBusModalOpen(false)}
        onCreateBus={handleCreateBus}
      />
    </div>
  );
}
