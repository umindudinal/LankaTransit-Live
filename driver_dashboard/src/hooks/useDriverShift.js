import { useCallback, useEffect, useRef, useState } from 'react';
import {
  endDriverTrip,
  reportDriverIncident,
  sendDriverPing,
  startDriverTrip,
} from '../services/driverApi';
import { translateDriverError } from '../utils/driverSession';
import { getDriverSessionId } from '../utils/tripMeta';

const PING_THROTTLE_MS = 3000;

export function useDriverShift({ driverSession, t }) {
  const [direction, setDirection] = useState('OUTBOUND');
  const [activeTripId, setActiveTripId] = useState('');
  const [activeIncident, setActiveIncident] = useState(null);
  const [isStartingShift, setIsStartingShift] = useState(false);
  const [isSharingShift, setIsSharingShift] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [currentSpeed, setCurrentSpeed] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isReportingIncident, setIsReportingIncident] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const watchIdRef = useRef(null);
  const wakeLockRef = useRef(null);
  const lastPingAtRef = useRef(0);
  const latestCoordsRef = useRef(null);
  const activeShiftTripRef = useRef(null);
  const sessionIdRef = useRef(getDriverSessionId());

  const driverPlate = driverSession?.bus?.vehicle_identifier || '';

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
    if (!isSharingShift) return undefined;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [isSharingShift]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isSharingShift) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [acquireWakeLock, isSharingShift]);

  const stopDriverWatch = useCallback(async () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    activeShiftTripRef.current = null;
    await releaseWakeLock();
    setIsSharingShift(false);
    setCurrentSpeed(null);
    setElapsedSeconds(0);
    setActiveIncident(null);
  }, [releaseWakeLock]);

  const endShift = useCallback(async () => {
    const tripIdToEnd = activeShiftTripRef.current || activeTripId;
    await stopDriverWatch();
    setActiveTripId('');

    if (tripIdToEnd && driverSession) {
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
  }, [activeTripId, driverSession, stopDriverWatch, t]);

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

  const startShift = () => {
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

  const reportIncident = async (incidentType) => {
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

  return {
    direction,
    setDirection,
    activeIncident,
    isStartingShift,
    isSharingShift,
    wakeLockActive,
    currentSpeed,
    elapsedSeconds,
    isReportingIncident,
    noticeMsg,
    errorMsg,
    setErrorMsg,
    setNoticeMsg,
    startShift,
    endShift,
    reportIncident,
  };
}
