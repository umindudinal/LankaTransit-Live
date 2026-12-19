import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Bus,
  CheckCircle2,
  Download,
  LogOut,
  Navigation,
  Printer,
  QrCode,
  RefreshCw,
  Square,
  Sun,
  Wrench,
} from 'lucide-react';
import { API_BASE_URL, COMMUTER_APP_URL } from './config';
import { usePwaInstall } from './hooks/usePwaInstall';
import { translations } from './i18n/translations';
import {
  BUS_TYPE_OPTIONS,
  getBusTypeLabel,
  getDriverSessionId,
} from './utils/tripMeta';

const DRIVER_STORAGE_KEY = 'lankatransit_driver_session';
const PING_THROTTLE_MS = 3000;

const routeColors = {
  '138': '#1d4ed8',
  '120': '#7c3aed',
  '177': '#c2410c',
  '100': '#059669',
  '154': '#db2777',
  '190': '#0284c7',
  '174': '#d97706',
  '255': '#4f46e5',
  '280': '#be123c',
  default: '#0f766e',
};

function readDriverSession() {
  try {
    const raw = localStorage.getItem(DRIVER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.bus?.vehicle_identifier && parsed?.pin ? parsed : null;
  } catch {
    return null;
  }
}

function writeDriverSession(session) {
  try {
    if (!session) {
      localStorage.removeItem(DRIVER_STORAGE_KEY);
    } else {
      localStorage.setItem(DRIVER_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage restriction
  }
}

export default function App() {
  const [lang, setLang] = useState(() => {
    return localStorage.getItem('lankatransit_driver_lang') || 'en';
  });
  const t = translations[lang] || translations.en;

  const [routes, setRoutes] = useState([]);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [iosHintDismissed, setIosHintDismissed] = useState(false);
  const { canInstall, isIosSafariHint, promptInstall } = usePwaInstall();

  const [driverSession, setDriverSession] = useState(() => readDriverSession());
  const [allowSelfRegister, setAllowSelfRegister] = useState(true);
  const [authTab, setAuthTab] = useState('register'); // 'register' | 'login'

  // Registration / Login states
  const [plateInput, setPlateInput] = useState('');
  const [routeId, setRouteId] = useState('');
  const [busType, setBusType] = useState('NORMAL');
  const [driverName, setDriverName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Active shift states
  const [direction, setDirection] = useState('OUTBOUND');
  const [activeTripId, setActiveTripId] = useState('');
  const [activeIncident, setActiveIncident] = useState(null);
  const [isStartingShift, setIsStartingShift] = useState(false);
  const [isSharingShift, setIsSharingShift] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [currentSpeed, setCurrentSpeed] = useState(null);
  const [isReportingIncident, setIsReportingIncident] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');

  const watchIdRef = useRef(null);
  const wakeLockRef = useRef(null);
  const lastPingAtRef = useRef(0);
  const latestCoordsRef = useRef(null);
  const activeShiftTripRef = useRef(null);
  const sessionIdRef = useRef(getDriverSessionId());

  const toggleLanguage = (nextLang) => {
    setLang(nextLang);
    localStorage.setItem('lankatransit_driver_lang', nextLang);
  };

  useEffect(() => {
    let active = true;
    axios
      .get(`${API_BASE_URL}/api/routes`)
      .then((res) => {
        if (active) setRoutes(res.data || []);
      })
      .catch(() => {
        if (active) setErrorMsg(t.routesLoadingError);
      });

    axios
      .get(`${API_BASE_URL}/api/drivers/config`)
      .then((res) => {
        if (!active) return;
        const allowed = res.data?.allowSelfRegister !== false;
        setAllowSelfRegister(allowed);
        if (!allowed) setAuthTab('login');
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

  const effectiveRouteId =
    routeId && routes.some((r) => r.id === routeId) ? routeId : routes[0]?.id || '';

  const driverRouteObj = driverSession?.bus
    ? routes.find((r) => r.id === driverSession.bus.route_id) || driverSession.bus.routes
    : null;
  const driverRouteCode = driverRouteObj?.route_code || '';
  const driverPlate = driverSession?.bus?.vehicle_identifier || '';

  const qrDeepLink =
    driverPlate && driverRouteCode
      ? `${COMMUTER_APP_URL}/?route=${encodeURIComponent(
          driverRouteCode
        )}&bus=${encodeURIComponent(driverPlate)}`
      : '';

  useEffect(() => {
    if (!qrDeepLink) return undefined;
    let active = true;
    QRCode.toDataURL(qrDeepLink, {
      width: 320,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [qrDeepLink]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, []);

  const acquireWakeLock = async () => {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLockRef.current = await navigator.wakeLock.request('screen');
      setWakeLockActive(true);
      wakeLockRef.current.addEventListener('release', () => setWakeLockActive(false));
    } catch {
      setWakeLockActive(false);
    }
  };

  const releaseWakeLock = async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Already released
      }
      wakeLockRef.current = null;
    }
    setWakeLockActive(false);
  };

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isSharingShift) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isSharingShift]);

  const translateDriverError = (err) => {
    const data = err.response?.data;
    if (data?.code === 'WEAK_PIN') return t.driverWeakPin;
    if (data?.code === 'DRIVER_LOCKED_OUT') {
      return t.driverLockedOut(data.retryAfterMinutes || 15);
    }
    if (data?.code === 'BUS_PENDING_APPROVAL') return t.driverPendingBanner;
    return data?.error || err.message;
  };

  const handleRefreshBusStatus = async () => {
    if (!driverSession) return;
    setAuthLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/drivers/login`, {
        vehicleIdentifier: driverSession.bus.vehicle_identifier,
        pin: driverSession.pin,
      });
      const updated = { bus: res.data.bus, pin: driverSession.pin };
      writeDriverSession(updated);
      setDriverSession(updated);
    } catch (err) {
      setErrorMsg(translateDriverError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');
    setAuthLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/drivers/register`, {
        vehicleIdentifier: plateInput,
        routeId: effectiveRouteId,
        busType,
        driverName,
        contactPhone,
        pin: pinInput,
      });
      const nextSession = { bus: res.data.bus, pin: pinInput.trim() };
      writeDriverSession(nextSession);
      setDriverSession(nextSession);
      setPinInput('');
    } catch (err) {
      setErrorMsg(translateDriverError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setNoticeMsg('');
    setAuthLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/drivers/login`, {
        vehicleIdentifier: plateInput,
        pin: pinInput,
      });
      const nextSession = { bus: res.data.bus, pin: pinInput.trim() };
      writeDriverSession(nextSession);
      setDriverSession(nextSession);
      setPinInput('');
    } catch (err) {
      setErrorMsg(translateDriverError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const stopDriverWatch = async () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    activeShiftTripRef.current = null;
    await releaseWakeLock();
    setIsSharingShift(false);
    setCurrentSpeed(null);
    setActiveIncident(null);
  };

  const handleEndShift = async () => {
    const tripIdToEnd = activeShiftTripRef.current || activeTripId;
    await stopDriverWatch();
    setActiveTripId('');

    if (tripIdToEnd && driverSession) {
      try {
        await axios.post(`${API_BASE_URL}/api/drivers/end-trip`, {
          tripId: tripIdToEnd,
          vehicleIdentifier: driverSession.bus.vehicle_identifier,
          pin: driverSession.pin,
        });
      } catch (err) {
        setErrorMsg(translateDriverError(err));
      }
    }
  };

  const handleLogout = async () => {
    if (isSharingShift) {
      await handleEndShift();
    }
    writeDriverSession(null);
    setDriverSession(null);
    setErrorMsg('');
    setNoticeMsg('');
  };

  const sendDriverPing = async (tripId, lat, lng, speedKmh) => {
    try {
      await axios.post(`${API_BASE_URL}/api/trips/${tripId}/ping`, {
        lat,
        lng,
        speed: speedKmh,
        sessionId: sessionIdRef.current,
      });
    } catch (err) {
      console.error('Driver GPS ping failed:', err.message);
    }
  };

  const handleStartShift = () => {
    if (!driverSession || !('geolocation' in navigator)) {
      setErrorMsg(t.gpsRequired);
      return;
    }
    setErrorMsg('');
    setNoticeMsg('');
    setIsStartingShift(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, speed } = pos.coords;
        const speedKmh =
          speed !== null && speed > 0 ? Math.round(speed * 3.6 * 10) / 10 : 0;

        try {
          const res = await axios.post(`${API_BASE_URL}/api/drivers/start-trip`, {
            vehicleIdentifier: driverSession.bus.vehicle_identifier,
            pin: driverSession.pin,
            direction,
            lat: latitude,
            lng: longitude,
            speed: speedKmh,
          });

          const trip = res.data?.trip;
          if (!trip?.id) throw new Error('Trip could not be started.');

          setActiveTripId(trip.id);
          setActiveIncident(trip.incident || null);
          activeShiftTripRef.current = trip.id;
          latestCoordsRef.current = { lat: latitude, lng: longitude };
          lastPingAtRef.current = Date.now();
          setCurrentSpeed(speedKmh);
          await sendDriverPing(trip.id, latitude, longitude, speedKmh);
          await acquireWakeLock();
          setIsSharingShift(true);

          watchIdRef.current = navigator.geolocation.watchPosition(
            (position) => {
              if (activeShiftTripRef.current !== trip.id) return;
              const pLat = position.coords.latitude;
              const pLng = position.coords.longitude;
              const pSpeed =
                position.coords.speed !== null && position.coords.speed > 0
                  ? Math.round(position.coords.speed * 3.6 * 10) / 10
                  : 0;

              latestCoordsRef.current = { lat: pLat, lng: pLng };
              setCurrentSpeed(pSpeed);

              const now = Date.now();
              if (now - lastPingAtRef.current >= PING_THROTTLE_MS) {
                lastPingAtRef.current = now;
                sendDriverPing(trip.id, pLat, pLng, pSpeed);
              }
            },
            (err) => {
              setErrorMsg(err.message);
              stopDriverWatch();
            },
            { enableHighAccuracy: true, maximumAge: 4000, timeout: 15000 }
          );
        } catch (err) {
          setErrorMsg(translateDriverError(err));
        } finally {
          setIsStartingShift(false);
        }
      },
      (err) => {
        setIsStartingShift(false);
        setErrorMsg(err.message || t.gpsRequired);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleDriverIncident = async (incidentType) => {
    const tripId = activeShiftTripRef.current || activeTripId;
    if (!tripId || isReportingIncident) return;
    setErrorMsg('');
    setNoticeMsg('');
    setIsReportingIncident(true);

    try {
      const coords = latestCoordsRef.current;
      if (!coords) throw new Error(t.gpsRequired);
      const res = await axios.post(`${API_BASE_URL}/api/trips/${tripId}/incident`, {
        incidentType,
        sessionId: sessionIdRef.current,
        lat: coords.lat,
        lng: coords.lng,
      });
      setActiveIncident(res.data?.incident ?? null);
      if (incidentType === 'CLEAR') {
        setNoticeMsg(t.incidentCleared(driverPlate));
      } else {
        const label = t.incidentTypes?.[incidentType]?.label || incidentType;
        setNoticeMsg(t.incidentSaved(label, driverPlate));
      }
      setTimeout(() => setNoticeMsg(''), 4000);
    } catch (err) {
      setErrorMsg(translateDriverError(err));
    } finally {
      setIsReportingIncident(false);
    }
  };

  const buildStickerCanvasDataUrl = async () => {
    if (!qrDataUrl) return '';
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 820;
    const ctx = canvas.getContext('2d');
    if (!ctx) return qrDataUrl;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, 150);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LankaTransit', canvas.width / 2, 66);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Route ${driverRouteCode}  •  ${driverPlate}`, canvas.width / 2, 114);

    const qrImg = new Image();
    await new Promise((resolve, reject) => {
      qrImg.onload = resolve;
      qrImg.onerror = reject;
      qrImg.src = qrDataUrl;
    });
    ctx.drawImage(qrImg, 120, 195, 400, 400);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(t.driverQrScanHint, canvas.width / 2, 660);

    ctx.fillStyle = '#64748b';
    ctx.font = '18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${getBusTypeLabel(driverSession?.bus?.bus_type, t)}  •  Verified Bus`,
      canvas.width / 2,
      710
    );

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

    return canvas.toDataURL('image/png');
  };

  const handleDownloadSticker = async () => {
    const pngUrl = await buildStickerCanvasDataUrl();
    if (!pngUrl) return;
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `lankatransit-qr-${driverPlate.replace(/\s+/g, '-')}.png`;
    link.click();
  };

  const handlePrintSticker = async () => {
    const pngUrl = await buildStickerCanvasDataUrl();
    if (!pngUrl) return;
    const printWin = window.open('', '_blank', 'width=520,height=720');
    if (!printWin) {
      handleDownloadSticker();
      return;
    }
    printWin.document.write(
      `<!doctype html><html><head><title>QR Sticker - ${driverPlate}</title><style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#fff;}img{max-width:380px;height:auto;}</style></head><body><img src="${pngUrl}" onload="window.print()" /></body></html>`
    );
    printWin.document.close();
  };

  const routeBadgeColor = routeColors[driverRouteCode] || routeColors.default;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Sticky Mobile-First Driver Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Bus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold text-slate-900 truncate">
                {t.brandName}
              </h1>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isOnline ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                <span>
                  {t.brandTagline} • {isOnline ? t.live : t.offline}
                </span>
              </div>
            </div>
          </div>

          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold shrink-0">
            <button
              type="button"
              onClick={() => toggleLanguage('en')}
              className={`px-2 py-0.5 rounded-md transition ${
                lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => toggleLanguage('si')}
              className={`px-2 py-0.5 rounded-md transition ${
                lang === 'si' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              සිං
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-lg w-full mx-auto p-4 pb-10 flex flex-col gap-3.5">
        {canInstall && (
          <button
            type="button"
            onClick={promptInstall}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 shadow-sm transition"
          >
            <Download className="w-4 h-4" />
            <span>{t.installFull}</span>
          </button>
        )}

        {isIosSafariHint && !iosHintDismissed && (
          <div className="bg-white border border-slate-200 text-xs text-slate-700 px-3 py-2 rounded-xl flex items-center justify-between gap-2 shadow-xs">
            <span>{t.iosInstallHint}</span>
            <button
              type="button"
              onClick={() => setIosHintDismissed(true)}
              className="text-slate-400 hover:text-slate-700 font-bold px-1"
            >
              ✕
            </button>
          </div>
        )}

        {!driverSession ? (
          <>
            {allowSelfRegister ? (
              <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition ${
                    authTab === 'register'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.driverAuthRegisterTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition ${
                    authTab === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.driverAuthLoginTab}
                </button>
              </div>
            ) : (
              <div className="bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium px-3.5 py-2.5 rounded-xl">
                {t.driverSelfRegisterDisabled}
              </div>
            )}

            <form
              onSubmit={authTab === 'register' ? handleRegister : handleLogin}
              className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3"
            >
              <div>
                <h2 className="text-xs font-extrabold text-slate-900">
                  {t.driverPortalTitle}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  {t.driverPortalSub}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.plateLabel}
                </label>
                <input
                  type="text"
                  required
                  value={plateInput}
                  onChange={(e) => setPlateInput(e.target.value)}
                  placeholder={t.platePlaceholder}
                  className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-semibold uppercase rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              {authTab === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t.routeLabel}
                    </label>
                    <select
                      value={effectiveRouteId}
                      onChange={(e) => setRouteId(e.target.value)}
                      className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-semibold rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    >
                      {routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.route_code} — {r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t.busTypeLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {BUS_TYPE_OPTIONS.map((optType) => (
                        <button
                          key={optType}
                          type="button"
                          onClick={() => setBusType(optType)}
                          className={`min-h-10 px-2.5 py-2 rounded-xl border text-xs font-bold truncate transition ${
                            busType === optType
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {getBusTypeLabel(optType, t)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t.driverNameLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={driverName}
                        onChange={(e) => setDriverName(e.target.value)}
                        placeholder={t.driverNamePlaceholder}
                        className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-medium rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t.driverPhoneLabel}
                      </label>
                      <input
                        type="tel"
                        required
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder={t.driverPhonePlaceholder}
                        className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-medium rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.driverPinLabel}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  minLength={4}
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder={t.driverPinPlaceholder}
                  className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-bold tracking-widest rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                {authTab === 'register' && (
                  <p className="text-[11px] text-slate-500 mt-1">{t.driverPinHint}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-12 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-3 px-4 flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
              >
                <Bus className="w-4 h-4" />
                <span>
                  {authTab === 'register' ? t.driverRegisterCta : t.driverLoginCta}
                </span>
              </button>
            </form>

            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{errorMsg}</span>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Registered Bus Summary */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  style={{ backgroundColor: routeBadgeColor }}
                  className="px-2.5 py-1 rounded-lg text-white text-xs font-extrabold shrink-0"
                >
                  {driverRouteCode || 'BUS'}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-extrabold text-slate-900 truncate">
                      {driverPlate}
                    </span>
                    {driverSession.bus.is_verified ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <BadgeCheck className="w-3 h-3" />
                        {t.verifiedBusBadge}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        {t.driverPendingBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {getBusTypeLabel(driverSession.bus.bus_type, t)} •{' '}
                    {driverSession.bus.driver_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title={t.driverLogoutCta}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            {!driverSession.bus.is_verified && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-col gap-2">
                <p className="text-xs font-medium text-amber-900 leading-relaxed">
                  {t.driverPendingBanner}
                </p>
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleRefreshBusStatus}
                  className="self-start inline-flex items-center gap-1.5 text-[11px] font-bold bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${authLoading ? 'animate-spin' : ''}`} />
                  <span>{t.driverCheckStatus}</span>
                </button>
              </div>
            )}

            {/* Shift Control Card */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
              <div className="text-xs font-bold text-slate-800">
                {t.driverShiftCardTitle}
              </div>

              {driverRouteObj && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isSharingShift || isStartingShift}
                    onClick={() => setDirection('OUTBOUND')}
                    className={`min-h-10.5 px-2.5 py-2 rounded-xl border text-xs font-bold truncate transition disabled:opacity-60 ${
                      direction === 'OUTBOUND'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    → {driverRouteObj.destination}
                  </button>
                  <button
                    type="button"
                    disabled={isSharingShift || isStartingShift}
                    onClick={() => setDirection('INBOUND')}
                    className={`min-h-10.5 px-2.5 py-2 rounded-xl border text-xs font-bold truncate transition disabled:opacity-60 ${
                      direction === 'INBOUND'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    → {driverRouteObj.origin}
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={
                  isStartingShift || (!isSharingShift && !driverSession.bus.is_verified)
                }
                onClick={isSharingShift ? handleEndShift : handleStartShift}
                className={`w-full min-h-12 py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-50 ${
                  isSharingShift
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {isSharingShift ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    <span>{t.driverEndShiftCta}</span>
                  </>
                ) : isStartingShift ? (
                  <>
                    <Navigation className="w-4 h-4 animate-spin" />
                    <span>{t.driverStartingShift}</span>
                  </>
                ) : (
                  <>
                    <Bus className="w-4 h-4" />
                    <span>{t.driverStartShiftCta}</span>
                  </>
                )}
              </button>

              {isSharingShift && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      {t.driverShiftLive}
                    </span>
                    {wakeLockActive && (
                      <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Sun className="w-3 h-3" /> {t.screenAwake}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600">
                    {t.speedLabel}:{' '}
                    <strong className="text-slate-900">
                      {currentSpeed !== null ? `${currentSpeed} km/h` : '—'}
                    </strong>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={isReportingIncident}
                      onClick={() => handleDriverIncident('HEAVY_TRAFFIC')}
                      className={`p-2 rounded-lg border text-left text-[11px] font-bold flex items-center gap-1.5 transition ${
                        activeIncident?.type === 'HEAVY_TRAFFIC'
                          ? 'bg-amber-50 border-amber-400 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-amber-300'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>{t.incidentTypes.HEAVY_TRAFFIC.label}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isReportingIncident}
                      onClick={() => handleDriverIncident('BREAKDOWN')}
                      className={`p-2 rounded-lg border text-left text-[11px] font-bold flex items-center gap-1.5 transition ${
                        activeIncident?.type === 'BREAKDOWN'
                          ? 'bg-red-50 border-red-400 text-red-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-red-300'
                      }`}
                    >
                      <Wrench className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      <span>{t.incidentTypes.BREAKDOWN.label}</span>
                    </button>
                  </div>
                  {activeIncident?.type && (
                    <button
                      type="button"
                      disabled={isReportingIncident}
                      onClick={() => handleDriverIncident('CLEAR')}
                      className="text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-slate-200/70 px-2.5 py-1 rounded-lg self-start"
                    >
                      {t.incidentClear}
                    </button>
                  )}
                </div>
              )}
            </div>

            {noticeMsg && (
              <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{noticeMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* QR Sticker Generator Card */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <QrCode className="w-4 h-4 text-slate-700" />
                <span>{t.driverQrTitle}</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {t.driverQrSub}
              </p>

              {qrDataUrl && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex flex-col items-center gap-2 text-center">
                  <img
                    src={qrDataUrl}
                    alt={`QR code for ${driverPlate}`}
                    className="w-40 h-40 rounded-xl border border-slate-200 bg-white p-1.5"
                  />
                  <div className="text-xs font-extrabold text-slate-900">
                    Route {driverRouteCode} • {driverPlate}
                  </div>
                  <div className="text-[10px] text-slate-500">{t.driverQrScanHint}</div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!qrDataUrl}
                  onClick={handleDownloadSticker}
                  className="min-h-10 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.driverDownloadPng}</span>
                </button>
                <button
                  type="button"
                  disabled={!qrDataUrl}
                  onClick={handlePrintSticker}
                  className="min-h-10 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t.driverPrintQr}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
