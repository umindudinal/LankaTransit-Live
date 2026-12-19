import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import DriverBottomNav from './components/DriverBottomNav';
import DriverHeader from './components/DriverHeader';
import PwaInstallBanner from './components/PwaInstallBanner';
import { useDriverShift } from './hooks/useDriverShift';
import { usePwaInstall } from './hooks/usePwaInstall';
import { translations } from './i18n/translations';
import DriverHomePage from './pages/DriverHomePage';
import DriverLoginPage from './pages/DriverLoginPage';
import DriverProfilePage from './pages/DriverProfilePage';
import DriverQrPage from './pages/DriverQrPage';
import DriverRegisterPage from './pages/DriverRegisterPage';
import {
  fetchDriverConfig,
  fetchRoutes,
  loginDriverBus,
} from './services/driverApi';
import {
  readDriverSession,
  translateDriverError,
  writeDriverSession,
} from './utils/driverSession';

function AuthenticatedAppShell({
  t,
  lang,
  onToggleLanguage,
  isOnline,
  driverPlate,
  routeCode,
  isSharingShift,
  canInstall,
  onInstall,
  showIosHint,
  onDismissIosHint,
}) {
  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col">
      <DriverHeader
        t={t}
        isOnline={isOnline}
        lang={lang}
        onToggleLanguage={onToggleLanguage}
        driverPlate={driverPlate}
        routeCode={routeCode}
        isSharingShift={isSharingShift}
      />

      <main className="max-w-md w-full mx-auto px-4 pt-4 pb-24 flex-1 flex flex-col gap-3.5">
        <PwaInstallBanner
          t={t}
          canInstall={canInstall}
          onInstall={onInstall}
          showIosHint={showIosHint}
          onDismissIosHint={onDismissIosHint}
        />
        <Outlet />
      </main>

      <DriverBottomNav t={t} isSharingShift={isSharingShift} />
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState(() => {
    return localStorage.getItem('lankatransit_driver_lang') || 'en';
  });
  const t = translations[lang] || translations.en;

  const [routes, setRoutes] = useState([]);
  const [routesError, setRoutesError] = useState('');
  const [allowSelfRegister, setAllowSelfRegister] = useState(true);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [iosHintDismissed, setIosHintDismissed] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const { canInstall, isIosSafariHint, promptInstall } = usePwaInstall();

  const [driverSession, setDriverSession] = useState(() => readDriverSession());
  const shift = useDriverShift({ driverSession, t });

  const toggleLanguage = (nextLang) => {
    setLang(nextLang);
    localStorage.setItem('lankatransit_driver_lang', nextLang);
  };

  useEffect(() => {
    let active = true;

    fetchRoutes()
      .then((list) => {
        if (active) setRoutes(list);
      })
      .catch(() => {
        if (active) setRoutesError(t.routesLoadingError);
      });

    fetchDriverConfig()
      .then((cfg) => {
        if (active) setAllowSelfRegister(cfg?.allowSelfRegister !== false);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [t.routesLoadingError]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleUpdateSession = (nextSession) => {
    writeDriverSession(nextSession);
    setDriverSession(nextSession);
  };

  const handleRefreshBusStatus = async () => {
    if (!driverSession) return;
    setRefreshingStatus(true);
    shift.setErrorMsg('');
    try {
      const data = await loginDriverBus({
        vehicleIdentifier: driverSession.bus.vehicle_identifier,
        pin: driverSession.pin,
      });
      handleUpdateSession({ bus: data.bus, pin: driverSession.pin });
    } catch (err) {
      shift.setErrorMsg(translateDriverError(err, t));
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleLogout = async () => {
    if (shift.isSharingShift) {
      await shift.endShift();
    }
    handleUpdateSession(null);
  };

  const driverRouteObj = driverSession?.bus
    ? routes.find((r) => r.id === driverSession.bus.route_id) ||
      driverSession.bus.routes
    : null;
  const driverRouteCode = driverRouteObj?.route_code || '';
  const driverPlate = driverSession?.bus?.vehicle_identifier || '';

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            driverSession ? (
              <Navigate to="/home" replace />
            ) : (
              <DriverLoginPage
                t={t}
                lang={lang}
                onToggleLanguage={toggleLanguage}
                allowSelfRegister={allowSelfRegister}
                initialErrorMsg={routesError}
                canInstall={canInstall}
                onInstall={promptInstall}
                showIosHint={isIosSafariHint && !iosHintDismissed}
                onDismissIosHint={() => setIosHintDismissed(true)}
                onAuthenticated={handleUpdateSession}
              />
            )
          }
        />

        <Route
          path="/register"
          element={
            driverSession ? (
              <Navigate to="/home" replace />
            ) : (
              <DriverRegisterPage
                t={t}
                lang={lang}
                onToggleLanguage={toggleLanguage}
                routes={routes}
                allowSelfRegister={allowSelfRegister}
                initialErrorMsg={routesError}
                onAuthenticated={handleUpdateSession}
              />
            )
          }
        />

        <Route
          element={
            driverSession ? (
              <AuthenticatedAppShell
                t={t}
                lang={lang}
                onToggleLanguage={toggleLanguage}
                isOnline={isOnline}
                driverPlate={driverPlate}
                routeCode={driverRouteCode}
                isSharingShift={shift.isSharingShift}
                canInstall={canInstall}
                onInstall={promptInstall}
                showIosHint={isIosSafariHint && !iosHintDismissed}
                onDismissIosHint={() => setIosHintDismissed(true)}
              />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >
          <Route
            path="/home"
            element={
              driverSession ? (
                <DriverHomePage
                  t={t}
                  bus={driverSession.bus}
                  routeObj={driverRouteObj}
                  routeCode={driverRouteCode}
                  refreshingStatus={refreshingStatus}
                  onRefreshStatus={handleRefreshBusStatus}
                  shift={shift}
                />
              ) : null
            }
          />
          <Route
            path="/qr"
            element={
              driverSession ? (
                <DriverQrPage
                  t={t}
                  routeCode={driverRouteCode}
                  plate={driverPlate}
                  busType={driverSession.bus.bus_type}
                />
              ) : null
            }
          />
          <Route
            path="/profile"
            element={
              driverSession ? (
                <DriverProfilePage
                  t={t}
                  lang={lang}
                  onToggleLanguage={toggleLanguage}
                  bus={driverSession.bus}
                  routeObj={driverRouteObj}
                  routeCode={driverRouteCode}
                  refreshingStatus={refreshingStatus}
                  onRefreshStatus={handleRefreshBusStatus}
                  canInstall={canInstall}
                  onInstall={promptInstall}
                  onLogout={handleLogout}
                />
              ) : null
            }
          />
        </Route>

        <Route
          path="*"
          element={<Navigate to={driverSession ? '/home' : '/login'} replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}
