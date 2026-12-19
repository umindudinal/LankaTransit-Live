import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  Navigation,
  Square,
  CheckCircle2,
  Sun,
  AlertCircle,
  Bus,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { getCommuterSessionId } from '../utils/session';

const CROWD_LEVELS = [
  {
    level: 'LOW',
    dots: 1,
    dotColor: 'bg-emerald-500',
    idle: 'border-slate-200 bg-white hover:border-emerald-400 text-slate-800',
    active: 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/30',
  },
  {
    level: 'MODERATE',
    dots: 2,
    dotColor: 'bg-amber-500',
    idle: 'border-slate-200 bg-white hover:border-amber-400 text-slate-800',
    active: 'border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-500/30',
  },
  {
    level: 'HIGH',
    dots: 3,
    dotColor: 'bg-orange-500',
    idle: 'border-slate-200 bg-white hover:border-orange-400 text-slate-800',
    active: 'border-orange-600 bg-orange-50 text-orange-950 ring-2 ring-orange-500/30',
  },
  {
    level: 'PACKED',
    dots: 4,
    dotColor: 'bg-red-500',
    idle: 'border-slate-200 bg-white hover:border-red-400 text-slate-800',
    active: 'border-red-600 bg-red-50 text-red-950 ring-2 ring-red-500/30',
  },
];

const PING_THROTTLE_MS = 3000;

export default function CommuterCheckInPanel({
  trips,
  routes = [],
  initialRouteCode = '',
  initialBusId = '',
  initialDirection = '',
  onTripBoarded,
  onTelemetrySent,
  onCrowdUpdated,
  t,
}) {
  const [boardMode, setBoardMode] = useState('auto'); // 'auto' | 'list'
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [direction, setDirection] = useState(() =>
    String(initialDirection).toUpperCase() === 'INBOUND' ? 'INBOUND' : 'OUTBOUND'
  );
  const [vehicleInput, setVehicleInput] = useState(initialBusId);
  const [selectedTripId, setSelectedTripId] = useState('');

  const [isBoarding, setIsBoarding] = useState(false);
  const [isCheckedIn, setIsCheckedIn] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [currentSpeed, setCurrentSpeed] = useState(null);
  const [matchNotice, setMatchNotice] = useState('');
  const [selectedCrowd, setSelectedCrowd] = useState(null);
  const [isVoting, setIsVoting] = useState(false);
  const [voteFeedback, setVoteFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const watchIdRef = useRef(null);
  const wakeLockRef = useRef(null);
  const checkedInTripRef = useRef(null);
  const lastPingSentAtRef = useRef(0);
  const latestCoordsRef = useRef(null);
  const sessionIdRef = useRef(getCommuterSessionId());

  const matchedRouteFromQuery = initialRouteCode
    ? routes.find((r) => String(r.route_code) === String(initialRouteCode))?.id
    : '';

  const effectiveRouteId =
    selectedRouteId && routes.some((r) => r.id === selectedRouteId)
      ? selectedRouteId
      : matchedRouteFromQuery || routes[0]?.id || '';

  const selectedRouteObj = routes.find((r) => r.id === effectiveRouteId);

  const effectiveTripId =
    selectedTripId && trips.some((t) => t.id === selectedTripId)
      ? selectedTripId
      : trips[0]?.id || '';

  const activeTrip = trips.find((t) => t.id === effectiveTripId);

  const acquireWakeLock = async () => {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLockRef.current = await navigator.wakeLock.request('screen');
      setWakeLockActive(true);
      wakeLockRef.current.addEventListener('release', () => {
        setWakeLockActive(false);
      });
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

  const stopSharing = async () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (checkedInTripRef.current) {
      axios
        .post(`${API_BASE_URL}/api/trips/${checkedInTripRef.current}/checkout`, {
          sessionId: sessionIdRef.current,
        })
        .catch(() => {});
      checkedInTripRef.current = null;
    }
    await releaseWakeLock();
    setIsCheckedIn(false);
    setCurrentSpeed(null);
  };

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isCheckedIn) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isCheckedIn]);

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

  const sendPingRequest = async (tripId, lat, lng, speedKmh) => {
    try {
      const res = await axios.post(`${API_BASE_URL}/api/trips/${tripId}/ping`, {
        lat,
        lng,
        speed: speedKmh,
        sessionId: sessionIdRef.current,
      });
      onTelemetrySent?.(res.data);
    } catch (err) {
      console.error('GPS ping failed:', err.message);
    }
  };

  const startLiveGpsWatch = async (tripId) => {
    checkedInTripRef.current = tripId;
    await acquireWakeLock();
    setIsCheckedIn(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, speed } = position.coords;
        const speedKmh =
          speed !== null && speed > 0 ? Math.round(speed * 3.6 * 10) / 10 : 0;

        latestCoordsRef.current = {
          lat: latitude,
          lng: longitude,
          updatedAt: Date.now(),
        };
        setCurrentSpeed(speedKmh);

        const now = Date.now();
        if (now - lastPingSentAtRef.current >= PING_THROTTLE_MS) {
          lastPingSentAtRef.current = now;
          sendPingRequest(tripId, latitude, longitude, speedKmh);
        }
      },
      (err) => {
        setErrorMsg(err.message);
        stopSharing();
      },
      {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 15000,
      }
    );
  };

  const handleAutoBoard = () => {
    setErrorMsg('');
    setMatchNotice('');

    if (!effectiveRouteId || !('geolocation' in navigator)) {
      setErrorMsg('Location access is required to locate your bus.');
      return;
    }

    setIsBoarding(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, speed } = pos.coords;
        const speedKmh =
          speed !== null && speed > 0 ? Math.round(speed * 3.6 * 10) / 10 : 0;

        try {
          const res = await axios.post(`${API_BASE_URL}/api/trips/board`, {
            routeId: effectiveRouteId,
            lat: latitude,
            lng: longitude,
            vehicleIdentifier: vehicleInput.trim() || undefined,
            speed: speedKmh,
            direction,
          });

          const { trip, matchedBy, distanceMeters } = res.data;
          onTripBoarded?.(trip);
          setSelectedTripId(trip.id);

          if (matchedBy === 'vehicle_identifier') {
            setMatchNotice(t.matchedPlate(trip.vehicle_identifier));
          } else if (matchedBy === 'proximity') {
            setMatchNotice(t.matchedNearby(trip.vehicle_identifier, distanceMeters));
          } else {
            setMatchNotice(t.startedNewBus(trip.vehicle_identifier));
          }

          setCurrentSpeed(speedKmh);
          latestCoordsRef.current = {
            lat: latitude,
            lng: longitude,
            updatedAt: Date.now(),
          };
          lastPingSentAtRef.current = Date.now();
          await sendPingRequest(trip.id, latitude, longitude, speedKmh);
          await startLiveGpsWatch(trip.id);
        } catch (err) {
          setErrorMsg(err.response?.data?.error || err.message);
        } finally {
          setIsBoarding(false);
        }
      },
      (err) => {
        setIsBoarding(false);
        setErrorMsg(err.message);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleToggleCheckIn = async () => {
    setErrorMsg('');
    setMatchNotice('');

    if (isCheckedIn) {
      await stopSharing();
      return;
    }

    if (boardMode === 'auto') {
      handleAutoBoard();
      return;
    }

    if (!effectiveTripId || !('geolocation' in navigator)) {
      setErrorMsg('Please select an active bus and allow location access.');
      return;
    }

    await startLiveGpsWatch(effectiveTripId);
  };

  const getVoterCoords = () =>
    new Promise((resolve, reject) => {
      const cached = latestCoordsRef.current;
      if (cached && Date.now() - cached.updatedAt <= 30000) {
        resolve({ lat: cached.lat, lng: cached.lng });
        return;
      }

      if (!('geolocation' in navigator)) {
        reject(new Error(t.gpsRequiredForVote));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          latestCoordsRef.current = { ...coords, updatedAt: Date.now() };
          resolve(coords);
        },
        () => reject(new Error(t.gpsRequiredForVote)),
        { enableHighAccuracy: true, maximumAge: 15000, timeout: 8000 }
      );
    });

  const handleVoteCrowd = async (crowdLevel) => {
    if (!effectiveTripId || isVoting) return;
    setErrorMsg('');
    setVoteFeedback('');
    setIsVoting(true);
    const label = t.crowd[crowdLevel]?.label || crowdLevel;

    try {
      const { lat, lng } = await getVoterCoords();
      const res = await axios.post(
        `${API_BASE_URL}/api/trips/${effectiveTripId}/vote`,
        {
          crowdLevel,
          sessionId: sessionIdRef.current,
          lat,
          lng,
        }
      );
      setSelectedCrowd(crowdLevel);
      onCrowdUpdated?.(effectiveTripId, res.data.crowdStatus || crowdLevel);
      setVoteFeedback(t.crowdSaved(label, activeTrip?.vehicle_identifier || 'bus'));
      setTimeout(() => setVoteFeedback(''), 3500);
    } catch (err) {
      const data = err.response?.data;
      if (data?.code === 'TOO_FAR_FROM_BUS') {
        setErrorMsg(t.tooFarToVote(data.distanceMeters, data.maxDistanceMeters || 500));
      } else if (data?.code === 'LOCATION_REQUIRED') {
        setErrorMsg(t.gpsRequiredForVote);
      } else {
        setErrorMsg(data?.error || err.message);
      }
    } finally {
      setIsVoting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Mode Segmented Control */}
      <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
        <button
          type="button"
          disabled={isCheckedIn || isBoarding}
          onClick={() => setBoardMode('auto')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold transition disabled:opacity-60 ${
            boardMode === 'auto'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {t.boardModeAuto}
        </button>
        <button
          type="button"
          disabled={isCheckedIn || isBoarding}
          onClick={() => setBoardMode('list')}
          className={`py-2 px-3 rounded-lg text-xs font-semibold transition disabled:opacity-60 ${
            boardMode === 'list'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {t.boardModeList} ({trips.length})
        </button>
      </div>

      {/* Bus Selection Card */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
        {boardMode === 'auto' ? (
          <>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                {t.routeLabel}
              </label>
              <select
                value={effectiveRouteId}
                disabled={isCheckedIn || isBoarding || routes.length === 0}
                onChange={(e) => setSelectedRouteId(e.target.value)}
                className="w-full min-h-11 bg-slate-50 text-slate-900 text-base lg:text-sm font-medium rounded-xl px-3 py-2.5 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-60"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.route_code} — {r.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedRouteObj && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  {t.directionLabel}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isCheckedIn || isBoarding}
                    onClick={() => setDirection('OUTBOUND')}
                    className={`min-h-10.5 px-2.5 py-2 rounded-xl border text-xs font-bold truncate transition disabled:opacity-60 ${
                      direction === 'OUTBOUND'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    → {selectedRouteObj.destination}
                  </button>
                  <button
                    type="button"
                    disabled={isCheckedIn || isBoarding}
                    onClick={() => setDirection('INBOUND')}
                    className={`min-h-10.5 px-2.5 py-2 rounded-xl border text-xs font-bold truncate transition disabled:opacity-60 ${
                      direction === 'INBOUND'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    → {selectedRouteObj.origin}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                {t.plateLabel}
              </label>
              <input
                type="text"
                value={vehicleInput}
                disabled={isCheckedIn || isBoarding}
                onChange={(e) => setVehicleInput(e.target.value)}
                placeholder={t.platePlaceholder}
                className="w-full min-h-11 bg-slate-50 text-slate-900 text-base lg:text-sm font-medium uppercase rounded-xl px-3 py-2.5 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-60"
              />
            </div>
          </>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              {t.selectActiveBus}
            </label>
            <select
              value={effectiveTripId}
              disabled={isCheckedIn || trips.length === 0}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="w-full min-h-11 bg-slate-50 text-slate-900 text-base lg:text-sm font-medium rounded-xl px-3 py-2.5 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-60"
            >
              {trips.length === 0 ? (
                <option value="">{t.noActiveBusesOption}</option>
              ) : (
                trips.map((trip) => {
                  const target =
                    trip.direction === 'INBOUND'
                      ? trip.routes?.origin
                      : trip.routes?.destination;
                  return (
                    <option key={trip.id} value={trip.id}>
                      {trip.routes?.route_code} ({target ? `→ ${target}` : ''}) •{' '}
                      {trip.vehicle_identifier}
                    </option>
                  );
                })
              )}
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={handleToggleCheckIn}
          disabled={
            isBoarding ||
            (boardMode === 'auto' ? routes.length === 0 : trips.length === 0)
          }
          className={`w-full min-h-12 py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition shadow-sm active:scale-[0.99] disabled:opacity-50 ${
            isCheckedIn
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-slate-900 hover:bg-slate-800 text-white'
          }`}
        >
          {isCheckedIn ? (
            <>
              <Square className="w-4 h-4 fill-current" />
              {t.leaveCta}
            </>
          ) : isBoarding ? (
            <>
              <Navigation className="w-4 h-4 animate-spin" />
              {t.detectingBus}
            </>
          ) : (
            <>
              <Bus className="w-4 h-4" />
              {t.boardCta}
            </>
          )}
        </button>

        {matchNotice && (
          <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{matchNotice}</span>
          </div>
        )}

        {isCheckedIn ? (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {t.sharingLive}
              </span>
              {wakeLockActive && (
                <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Sun className="w-3 h-3" /> {t.screenAwake}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block text-[11px]">{t.speedLabel}</span>
                <span className="font-bold text-slate-900">
                  {currentSpeed !== null ? `${currentSpeed} km/h` : '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">{t.statusLabel}</span>
                <span className="font-bold text-emerald-700">{t.live}</span>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 leading-relaxed">{t.sharingHint}</p>
        )}
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Crowd Report Card */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800">{t.crowdQuestion}</span>
          {activeTrip && (
            <span className="text-[11px] font-medium text-slate-500 truncate">
              {activeTrip.vehicle_identifier}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {CROWD_LEVELS.map((opt) => {
            const isSelected = selectedCrowd === opt.level;
            const copy = t.crowd[opt.level];
            return (
              <button
                key={opt.level}
                type="button"
                disabled={!effectiveTripId || isVoting}
                onClick={() => handleVoteCrowd(opt.level)}
                className={`p-3 rounded-xl border text-left transition disabled:opacity-45 ${
                  isSelected ? opt.active : opt.idle
                }`}
              >
                <div className="flex items-center gap-1 mb-1.5">
                  {[1, 2, 3, 4].map((dot) => (
                    <span
                      key={dot}
                      className={`w-2 h-2 rounded-full ${
                        dot <= opt.dots ? opt.dotColor : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <div className="font-bold text-xs">{copy.label}</div>
                <div className="text-[11px] opacity-75 mt-0.5">{copy.sub}</div>
              </button>
            );
          })}
        </div>

        {isVoting && (
          <p className="text-[11px] font-medium text-blue-700">{t.verifyingLocation}</p>
        )}

        {voteFeedback && (
          <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{voteFeedback}</span>
          </div>
        )}
      </div>
    </div>
  );
}
