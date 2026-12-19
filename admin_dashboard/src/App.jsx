import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Bus,
  Check,
  Clock,
  KeyRound,
  LogOut,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { API_BASE_URL } from './config';

const SESSION_SECRET_KEY = 'lankatransit_admin_secret';

function readStoredSecret() {
  try {
    return sessionStorage.getItem(SESSION_SECRET_KEY) || '';
  } catch {
    return '';
  }
}

function writeStoredSecret(secret) {
  try {
    if (!secret) {
      sessionStorage.removeItem(SESSION_SECRET_KEY);
    } else {
      sessionStorage.setItem(SESSION_SECRET_KEY, secret);
    }
  } catch {
    // Ignore storage restriction
  }
}

const BUS_TYPE_LABELS = {
  NORMAL: 'Normal',
  SEMI_LUXURY: 'Semi-Luxury',
  AC: 'AC',
  EXPRESS: 'Express',
};

const BUS_TYPE_OPTIONS = ['NORMAL', 'SEMI_LUXURY', 'AC', 'EXPRESS'];

function generateStrongPin() {
  const arr = new Uint32Array(1);
  for (let i = 0; i < 20; i++) {
    crypto.getRandomValues(arr);
    const pin = String(1000 + (arr[0] % 9000));
    if (!/^(\d)\1+$/.test(pin) && pin !== '1234' && pin !== '4321') {
      return pin;
    }
  }
  return '8392';
}

export default function App() {
  const [adminSecret, setAdminSecret] = useState(() => readStoredSecret());
  const [passkeyInput, setPasskeyInput] = useState('');
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const [activeTab, setActiveTab] = useState('buses'); // 'buses' | 'trips'
  const [busFilter, setBusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'VERIFIED'
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');

  // Admin manual bus creation form state
  const [showAddBus, setShowAddBus] = useState(false);
  const [newPlate, setNewPlate] = useState('');
  const [newRouteId, setNewRouteId] = useState('');
  const [newBusType, setNewBusType] = useState('NORMAL');
  const [newDriverName, setNewDriverName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPin, setNewPin] = useState('');
  const [creatingBus, setCreatingBus] = useState(false);

  const fetchOverview = useCallback(async (secretToUse) => {
    const token = secretToUse ?? adminSecret;
    if (!token) return;
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await axios.get(`${API_BASE_URL}/api/admin/overview`, {
        headers: { 'x-admin-secret': token },
      });
      setOverview(res.data);
      writeStoredSecret(token);
      setAdminSecret(token);
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || status === 429) {
        writeStoredSecret('');
        setAdminSecret('');
        setOverview(null);
      }
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }, [adminSecret]);

  useEffect(() => {
    if (!adminSecret || overview) return undefined;
    let active = true;

    axios
      .get(`${API_BASE_URL}/api/admin/overview`, {
        headers: { 'x-admin-secret': adminSecret },
      })
      .then((res) => {
        if (!active) return;
        setOverview(res.data);
      })
      .catch((err) => {
        if (!active) return;
        const status = err.response?.status;
        if (status === 401 || status === 429) {
          writeStoredSecret('');
          setAdminSecret('');
          setOverview(null);
        }
        setErrorMsg(err.response?.data?.error || err.message);
      });

    return () => {
      active = false;
    };
  }, [adminSecret, overview]);

  const handleSignIn = async (e) => {
    e.preventDefault();
    const cleaned = passkeyInput.trim();
    if (!cleaned) return;
    await fetchOverview(cleaned);
    setPasskeyInput('');
  };

  const handleSignOut = () => {
    writeStoredSecret('');
    setAdminSecret('');
    setOverview(null);
    setErrorMsg('');
    setActionNotice('');
  };

  const notifyAction = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(''), 3500);
  };

  const handleVerifyToggle = async (bus, nextVerified) => {
    setBusyId(bus.id);
    setErrorMsg('');
    try {
      await axios.post(
        `${API_BASE_URL}/api/admin/buses/${bus.id}/verify`,
        { isVerified: nextVerified },
        { headers: { 'x-admin-secret': adminSecret } }
      );
      notifyAction(
        nextVerified
          ? `Approved ${bus.vehicle_identifier}`
          : `Revoked verification for ${bus.vehicle_identifier}`
      );
      await fetchOverview(adminSecret);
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
      await axios.delete(`${API_BASE_URL}/api/admin/buses/${bus.id}`, {
        headers: { 'x-admin-secret': adminSecret },
      });
      setConfirmDeleteId('');
      notifyAction(`Removed ${bus.vehicle_identifier}`);
      await fetchOverview(adminSecret);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleForceEndTrip = async (trip) => {
    setBusyId(trip.id);
    setErrorMsg('');
    try {
      await axios.post(
        `${API_BASE_URL}/api/admin/trips/${trip.id}/end`,
        {},
        { headers: { 'x-admin-secret': adminSecret } }
      );
      notifyAction(`Ended active trip ${trip.vehicle_identifier}`);
      await fetchOverview(adminSecret);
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
      await axios.post(
        `${API_BASE_URL}/api/admin/trips/${trip.id}/clear-incident`,
        {},
        { headers: { 'x-admin-secret': adminSecret } }
      );
      notifyAction(`Cleared alert on ${trip.vehicle_identifier}`);
      await fetchOverview(adminSecret);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setBusyId('');
    }
  };

  const routesList = overview?.routes || [];
  const effectiveNewRouteId =
    newRouteId && routesList.some((r) => r.id === newRouteId)
      ? newRouteId
      : routesList[0]?.id || '';

  const handleCreateVerifiedBus = async (e) => {
    e.preventDefault();
    setCreatingBus(true);
    setErrorMsg('');
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/admin/buses`,
        {
          vehicleIdentifier: newPlate,
          routeId: effectiveNewRouteId,
          busType: newBusType,
          driverName: newDriverName,
          contactPhone: newPhone,
          pin: newPin,
        },
        { headers: { 'x-admin-secret': adminSecret } }
      );
      notifyAction(
        `Added & verified ${res.data.bus.vehicle_identifier} (PIN: ${newPin})`
      );
      setNewPlate('');
      setNewDriverName('');
      setNewPhone('');
      setNewPin('');
      setShowAddBus(false);
      await fetchOverview(adminSecret);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setCreatingBus(false);
    }
  };

  const filteredBuses = useMemo(() => {
    const list = overview?.buses || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((bus) => {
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
  }, [busFilter, overview?.buses, searchQuery]);

  if (!adminSecret || !overview) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900">
                LankaTransit Admin
              </h1>
              <p className="text-xs text-slate-500">
                Fleet approval & live trip moderation
              </p>
            </div>
          </div>

          <form onSubmit={handleSignIn} className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Admin Secret Passkey
              </label>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="password"
                  required
                  value={passkeyInput}
                  onChange={(e) => setPasskeyInput(e.target.value)}
                  placeholder="Enter ADMIN_SECRET..."
                  className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-11 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-3 px-4 transition disabled:opacity-60"
            >
              {loading ? 'Verifying...' : 'Unlock Admin Console'}
            </button>
          </form>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const { stats, activeTrips = [] } = overview;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-slate-900">
                LankaTransit Admin
              </h1>
              <p className="text-[11px] text-slate-500">{API_BASE_URL}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchOverview(adminSecret)}
              disabled={loading}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto p-4 flex flex-col gap-4">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              Pending Approvals
            </div>
            <div className="text-2xl font-extrabold text-amber-600 mt-1">
              {stats.pendingBuses}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              Verified Buses
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">
              {stats.verifiedBuses}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              Live Trips Now
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {stats.activeTrips}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              Crowd Votes (24h)
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {stats.votesLast24h}
            </div>
          </div>
        </div>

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
              <form
                onSubmit={handleCreateVerifiedBus}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-extrabold text-slate-900">
                    Add & Verify New Bus Directly
                  </h2>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    Immediately Verified
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Plate Number
                    </label>
                    <input
                      type="text"
                      required
                      value={newPlate}
                      onChange={(e) => setNewPlate(e.target.value)}
                      placeholder="WP NB-4521"
                      className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold uppercase text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Route
                    </label>
                    <select
                      value={effectiveNewRouteId}
                      onChange={(e) => setNewRouteId(e.target.value)}
                      className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      {routesList.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.route_code} — {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Bus Service Type
                    </label>
                    <select
                      value={newBusType}
                      onChange={(e) => setNewBusType(e.target.value)}
                      className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      {BUS_TYPE_OPTIONS.map((bt) => (
                        <option key={bt} value={bt}>
                          {BUS_TYPE_LABELS[bt]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Driver Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newDriverName}
                      onChange={(e) => setNewDriverName(e.target.value)}
                      placeholder="Kamal Perera"
                      className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="0771234567"
                      className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-600">
                        4–6 Digit PIN
                      </label>
                      <button
                        type="button"
                        onClick={() => setNewPin(generateStrongPin())}
                        className="text-[10px] font-bold text-slate-700 hover:text-slate-900 underline"
                      >
                        Generate PIN
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      minLength={4}
                      maxLength={6}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      placeholder="e.g. 8392"
                      className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tracking-widest text-slate-900"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingBus}
                    className="min-h-10 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-60"
                  >
                    <BadgeCheck className="w-4 h-4" />
                    <span>{creatingBus ? 'Adding...' : 'Save & Verify Bus'}</span>
                  </button>
                </div>
              </form>
            )}

            {filteredBuses.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                No matching registered buses found.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredBuses.map((bus) => {
                  const isBusy = busyId === bus.id;
                  const confirmingDelete = confirmDeleteId === bus.id;
                  return (
                    <div
                      key={bus.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col gap-3 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-xs font-extrabold">
                              {bus.routes?.route_code || 'BUS'}
                            </span>
                            <span className="text-sm font-extrabold text-slate-900">
                              {bus.vehicle_identifier}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                              {BUS_TYPE_LABELS[bus.bus_type] || bus.bus_type}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {bus.routes?.name}
                          </p>
                        </div>

                        {bus.is_verified ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            <BadgeCheck className="w-3.5 h-3.5" /> Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                            Pending
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
                        <span className="font-semibold text-slate-800">
                          {bus.driver_name}
                        </span>
                        <a
                          href={`tel:${bus.contact_phone}`}
                          className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
                        >
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          <span>{bus.contact_phone}</span>
                        </a>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleVerifyToggle(bus, !bus.is_verified)}
                          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${
                            bus.is_verified
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {bus.is_verified ? (
                            <>
                              <ShieldOff className="w-3.5 h-3.5" /> Revoke Verification
                            </>
                          ) : (
                            <>
                              <BadgeCheck className="w-3.5 h-3.5" /> Approve Bus
                            </>
                          )}
                        </button>

                        {confirmingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteBus(bus)}
                              className="py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId('')}
                              className="py-2 px-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(bus.id)}
                            title="Delete bus"
                            className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTrips.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
            No active live trips right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeTrips.map((trip) => {
              const isBusy = busyId === trip.id;
              return (
                <div
                  key={trip.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col gap-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-xs font-extrabold">
                          {trip.routes?.route_code || 'BUS'}
                        </span>
                        <span className="text-sm font-extrabold text-slate-900">
                          {trip.vehicle_identifier}
                        </span>
                        {trip.is_driver_trip && (
                          <BadgeCheck className="w-4 h-4 text-emerald-600" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        →{' '}
                        {trip.direction === 'INBOUND'
                          ? trip.routes?.origin
                          : trip.routes?.destination}{' '}
                        • {BUS_TYPE_LABELS[trip.bus_type] || trip.bus_type}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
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
                        onClick={() => handleClearIncident(trip)}
                        className="text-[11px] bg-white border border-amber-300 px-2 py-0.5 rounded-lg hover:bg-amber-100/60"
                      >
                        Clear Alert
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px] text-slate-500">
                    <span>
                      Speed: <strong className="text-slate-700">{trip.current_speed_kmh || 0} km/h</strong>
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleForceEndTrip(trip)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Force End Trip
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
