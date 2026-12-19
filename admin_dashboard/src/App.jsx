import { useCallback, useEffect, useState } from 'react';
import AdminHeader from './components/AdminHeader';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminLoginPage from './pages/AdminLoginPage';
import {
  clearAdminTripIncident,
  createAdminBus,
  deleteAdminBus,
  fetchAdminOverview,
  forceEndAdminTrip,
  verifyAdminBus,
} from './services/adminApi';
import { readStoredSecret, writeStoredSecret } from './utils/adminHelpers';

export default function App() {
  const [adminSecret, setAdminSecret] = useState(() => readStoredSecret());
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [creatingBus, setCreatingBus] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const notifyAction = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(''), 3500);
  };

  const fetchOverview = useCallback(
    async (secretToUse) => {
      const token = secretToUse ?? adminSecret;
      if (!token) return;
      setLoading(true);
      setErrorMsg('');

      try {
        const data = await fetchAdminOverview(token);
        setOverview(data);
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
    },
    [adminSecret]
  );

  useEffect(() => {
    if (!adminSecret || overview) return undefined;
    let active = true;

    fetchAdminOverview(adminSecret)
      .then((data) => {
        if (active) setOverview(data);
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

  const handleSignOut = () => {
    writeStoredSecret('');
    setAdminSecret('');
    setOverview(null);
    setErrorMsg('');
    setActionNotice('');
  };

  const handleVerifyToggle = async (bus, nextVerified) => {
    setBusyId(bus.id);
    setErrorMsg('');
    try {
      await verifyAdminBus(adminSecret, bus.id, nextVerified);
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
      await deleteAdminBus(adminSecret, bus.id);
      notifyAction(`Removed ${bus.vehicle_identifier}`);
      await fetchOverview(adminSecret);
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
      const data = await createAdminBus(adminSecret, payload);
      notifyAction(
        `Added & verified ${data.bus.vehicle_identifier} (PIN: ${payload.pin})`
      );
      await fetchOverview(adminSecret);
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
      await forceEndAdminTrip(adminSecret, trip.id);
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
      await clearAdminTripIncident(adminSecret, trip.id);
      notifyAction(`Cleared alert on ${trip.vehicle_identifier}`);
      await fetchOverview(adminSecret);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || err.message);
    } finally {
      setBusyId('');
    }
  };

  if (!adminSecret || !overview) {
    return (
      <AdminLoginPage
        loading={loading}
        errorMsg={errorMsg}
        onUnlock={(secret) => fetchOverview(secret)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader
        loading={loading}
        onRefresh={() => fetchOverview(adminSecret)}
        onSignOut={handleSignOut}
      />

      <AdminDashboardPage
        overview={overview}
        busyId={busyId}
        creatingBus={creatingBus}
        errorMsg={errorMsg}
        actionNotice={actionNotice}
        onVerifyToggle={handleVerifyToggle}
        onDeleteBus={handleDeleteBus}
        onCreateBus={handleCreateBus}
        onForceEndTrip={handleForceEndTrip}
        onClearIncident={handleClearIncident}
      />
    </div>
  );
}
