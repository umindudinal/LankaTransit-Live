import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import DriverHeader from './components/DriverHeader';
import PwaInstallBanner from './components/PwaInstallBanner';
import { usePwaInstall } from './hooks/usePwaInstall';
import { translations } from './i18n/translations';
import DriverDashboardPage from './pages/DriverDashboardPage';
import DriverLoginPage from './pages/DriverLoginPage';
import DriverRegisterPage from './pages/DriverRegisterPage';
import { fetchDriverConfig, fetchRoutes } from './services/driverApi';
import { readDriverSession, writeDriverSession } from './utils/driverSession';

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
  const { canInstall, isIosSafariHint, promptInstall } = usePwaInstall();

  const [driverSession, setDriverSession] = useState(() => readDriverSession());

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

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <DriverHeader
          t={t}
          isOnline={isOnline}
          lang={lang}
          onToggleLanguage={toggleLanguage}
        />

        <main className="max-w-lg w-full mx-auto p-4 pb-10 flex flex-col gap-3.5">
          <PwaInstallBanner
            t={t}
            canInstall={canInstall}
            onInstall={promptInstall}
            showIosHint={isIosSafariHint && !iosHintDismissed}
            onDismissIosHint={() => setIosHintDismissed(true)}
          />

          <Routes>
            <Route
              path="/login"
              element={
                driverSession ? (
                  <Navigate to="/home" replace />
                ) : (
                  <DriverLoginPage
                    t={t}
                    allowSelfRegister={allowSelfRegister}
                    initialErrorMsg={routesError}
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
                    routes={routes}
                    allowSelfRegister={allowSelfRegister}
                    initialErrorMsg={routesError}
                    onAuthenticated={handleUpdateSession}
                  />
                )
              }
            />

            <Route
              path="/home"
              element={
                driverSession ? (
                  <DriverDashboardPage
                    t={t}
                    routes={routes}
                    driverSession={driverSession}
                    onUpdateSession={handleUpdateSession}
                    onLogout={() => handleUpdateSession(null)}
                  />
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />

            <Route
              path="*"
              element={
                <Navigate to={driverSession ? '/home' : '/login'} replace />
              }
            />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
