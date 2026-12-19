import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import BusSummaryCard from '../components/BusSummaryCard';
import QrStickerCard from '../components/QrStickerCard';
import ShiftControlCard from '../components/ShiftControlCard';
import {
  endDriverTrip,
  loginDriverBus,
  reportDriverIncident,
  sendDriverPing,
  startDriverTrip,
} from '../services/driverApi';
import { translateDriverError } from '../utils/driverSession';
import { getDriverSessionId } from '../utils/tripMeta';

const PING_THROTTLE_MS = 3000;

export default function DriverDashboardPage({
  t,
  routes,
  driverSession,
  onUpdateSession,
  onLogout,
}) {
  const [direction, setDirection] = useState('OUTBOUND');
  const [activeTripId, setActiveTripId] = useState('');
  const [activeIncident, setActiveIncident] = useState(null);
  const [isStartingShift, setIsStartingShift] = useState(false);
  const [isSharingShift, setIsSharingShift] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [currentSpeed, setCurrentSpeed] = useState(null);
  const [isReportingIncident, setIsReportingIncident] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const watchIdRef = useRef(null);
  const wakeLockRef = useRef(null);
  const lastPingAtRef = useRef(0);
  const latestCoordsRef = useRef(null);
  const activeShiftTripRef = useRef(null);
  const sessionIdRef = useRef(getDriverSessionId());

  const driverRouteObj =
    routes.find((r) => r.id === driverSession.bus.route_id) || driverSession.bus.routes;
  const driverRouteCode = driverRouteObj?.route_code || '';
  const driverPlate = driverSession.bus.vehicle_identifier || '';

  const acquireWakeLock = useCallback(async () => {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLockRef.current = await navigator.wakeLock.request('screen');
      setWakeLockActive(true);
      wakeLockRef.current.addEventListener('release', () => setWakeLockActive(false));
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Already released
      }
      wakeLockRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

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

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isSharingShift) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [acquireWakeLock, isSharingShift]);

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

  const handleRefreshBusStatus = async () => {
    setRefreshingStatus(true);
    setErrorMsg('');
    try {
      const data = await loginDriverBus({
        vehicleIdentifier: driverSession.bus.vehicle_identifier,
        pin: driverSession.pin,
      });
      onUpdateSession({ bus: data.bus, pin: driverSession.pin });
    } catch (err) {
      setErrorMsg(translateDriverError(err, t));
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleEndShift = async () => {
    const tripIdToEnd = activeShiftTripRef.current || activeTripId;
    await stopDriverWatch();
    setActiveTripId('');

    if (tripIdToEnd) {
      try {
        await endDriverTrip({
          tripId: tripIdToEnd,
          vehicleIdentifier: driverSession.bus.vehicle_identifier,
          pin: driverSession.pin,
        });
      } catch (err) {
        setErrorMsg(translateDriverError(err, t));
      }
    }
  };

  const handleLogoutClick = async () => {
    if (isSharingShift) {
      await handleEndShift();
    }
    onLogout();
  };

  const pushDriverPing = async (tripId, lat, lng, speedKmh) => {
    try {
      await sendDriverPing(tripId, {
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
    if (!('geolocation' in navigator)) {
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
          const data = await startDriverTrip({
            vehicleIdentifier: driverSession.bus.vehicle_identifier,
            pin: driverSession.pin,
            direction,
            lat: latitude,
            lng: longitude,
            speed: speedKmh,
          });

          const trip = data?.trip;
          if (!trip?.id) throw new Error('Trip could not be started.');

          setActiveTripId(trip.id);
          setActiveIncident(trip.incident || null);
          activeShiftTripRef.current = trip.id;
          latestCoordsRef.current = { lat: latitude, lng: longitude };
          lastPingAtRef.current = Date.now();
          setCurrentSpeed(speedKmh);
          await pushDriverPing(trip.id, latitude, longitude, speedKmh);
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
                pushDriverPing(trip.id, pLat, pLng, pSpeed);
              }
            },
            (err) => {
              setErrorMsg(err.message);
              stopDriverWatch();
            },
            { enableHighAccuracy: true, maximumAge: 4000, timeout: 15000 }
          );
        } catch (err) {
          setErrorMsg(translateDriverError(err, t));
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
      const data = await reportDriverIncident(tripId, {
        incidentType,
        sessionId: sessionIdRef.current,
        lat: coords.lat,
        lng: coords.lng,
      });
      setActiveIncident(data?.incident ?? null);
      if (incidentType === 'CLEAR') {
        setNoticeMsg(t.incidentCleared(driverPlate));
      } else {
        const label = t.incidentTypes?.[incidentType]?.label || incidentType;
        setNoticeMsg(t.incidentSaved(label, driverPlate));
      }
      setTimeout(() => setNoticeMsg(''), 4000);
    } catch (err) {
      setErrorMsg(translateDriverError(err, t));
    } finally {
      setIsReportingIncident(false);
    }
  };

  return (
    <>
      <BusSummaryCard
        t={t}
        bus={driverSession.bus}
        routeCode={driverRouteCode}
        refreshing={refreshingStatus}
        onRefreshStatus={handleRefreshBusStatus}
        onLogout={handleLogoutClick}
      />

      <ShiftControlCard
        t={t}
        routeObj={driverRouteObj}
        isVerified={driverSession.bus.is_verified}
        direction={direction}
        onChangeDirection={setDirection}
        isSharingShift={isSharingShift}
        isStartingShift={isStartingShift}
        onStartShift={handleStartShift}
        onEndShift={handleEndShift}
        wakeLockActive={wakeLockActive}
        currentSpeed={currentSpeed}
        activeIncident={activeIncident}
        isReportingIncident={isReportingIncident}
        onReportIncident={handleDriverIncident}
      />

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

      <QrStickerCard
        t={t}
        routeCode={driverRouteCode}
        plate={driverPlate}
        busType={driverSession.bus.bus_type}
      />
    </>
  );
}
