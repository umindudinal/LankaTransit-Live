import { useEffect, useRef, useState } from 'react';
import {
  Navigation,
  StopCircle,
  Users,
  CheckCircle2,
  Sun,
  AlertTriangle,
  Radio,
} from 'lucide-react';
import { socket } from '../services/socket';

const CROWD_OPTIONS = [
  {
    level: 'LOW',
    label: 'Low',
    sub: 'Seats available',
    style: 'border-emerald-500/60 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-900/60',
    activeStyle: 'border-emerald-400 bg-emerald-600 text-white ring-2 ring-emerald-300',
  },
  {
    level: 'MODERATE',
    label: 'Moderate',
    sub: 'Standing room',
    style: 'border-amber-500/60 bg-amber-950/50 text-amber-300 hover:bg-amber-900/60',
    activeStyle: 'border-amber-400 bg-amber-600 text-white ring-2 ring-amber-300',
  },
  {
    level: 'HIGH',
    label: 'High',
    sub: 'Crowded aisle',
    style: 'border-orange-500/60 bg-orange-950/50 text-orange-300 hover:bg-orange-900/60',
    activeStyle: 'border-orange-400 bg-orange-600 text-white ring-2 ring-orange-300',
  },
  {
    level: 'PACKED',
    label: 'Packed',
    sub: 'No space left',
    style: 'border-red-500/60 bg-red-950/50 text-red-300 hover:bg-red-900/60',
    activeStyle: 'border-red-400 bg-red-600 text-white ring-2 ring-red-300',
  },
];

export default function CommuterCheckInPanel({ trips }) {
  const [selectedTripId, setSelectedTripId] = useState('');
  const [isCheckedIn, setIsCheckedIn] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('Select the bus you boarded to share live GPS');
  const [lastCoords, setLastCoords] = useState(null);
  const [pingCount, setPingCount] = useState(0);
  const [selectedCrowd, setSelectedCrowd] = useState(null);
  const [voteFeedback, setVoteFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const watchIdRef = useRef(null);
  const wakeLockRef = useRef(null);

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
        // Ignore release errors if already released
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
    await releaseWakeLock();
    setIsCheckedIn(false);
    setGpsStatus('Checked out. Live GPS sharing stopped.');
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

  const handleToggleCheckIn = async () => {
    setErrorMsg('');

    if (isCheckedIn) {
      await stopSharing();
      return;
    }

    if (!effectiveTripId) {
      setErrorMsg('No active bus trips available to check in.');
      return;
    }

    if (!('geolocation' in navigator)) {
      setErrorMsg('Geolocation is not supported by your browser.');
      return;
    }

    socket.emit('checkin_trip', effectiveTripId);
    await acquireWakeLock();
    setPingCount(0);
    setIsCheckedIn(true);
    setGpsStatus('Acquiring GPS signal...');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, speed } = position.coords;
        const speedKmh =
          speed !== null && speed > 0 ? Math.round(speed * 3.6 * 10) / 10 : 0;

        socket.emit('send_ping', {
          tripId: effectiveTripId,
          lat: latitude,
          lng: longitude,
          speed: speedKmh,
        });

        setLastCoords({ lat: latitude, lng: longitude, speed: speedKmh });
        setPingCount((c) => c + 1);
        setGpsStatus('Live telemetry active');
      },
      (err) => {
        setErrorMsg(`GPS Error: ${err.message}`);
        stopSharing();
      },
      {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 15000,
      }
    );
  };

  const handleVoteCrowd = (crowdLevel) => {
    if (!effectiveTripId) {
      setErrorMsg('Please select an active bus first.');
      return;
    }
    setErrorMsg('');
    setSelectedCrowd(crowdLevel);
    socket.emit('vote_crowd', { tripId: effectiveTripId, crowdLevel });
    setVoteFeedback(`Voted "${crowdLevel}" for ${activeTrip?.vehicle_identifier || 'bus'}`);
    setTimeout(() => setVoteFeedback(''), 4000);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Trip Selector */}
      <div className="bg-slate-900/80 p-3.5 rounded-xl border border-slate-700 flex flex-col gap-2">
        <label className="text-xs font-semibold text-slate-300">
          🚌 Select Your Bus / Trip (ඔබ නැගි බස් රථය)
        </label>
        <select
          value={effectiveTripId}
          disabled={isCheckedIn || trips.length === 0}
          onChange={(e) => setSelectedTripId(e.target.value)}
          className="w-full bg-slate-800 text-white text-sm rounded-lg p-2.5 border border-slate-600 focus:outline-none focus:border-blue-500 disabled:opacity-60"
        >
          {trips.length === 0 ? (
            <option value="">No active trips currently</option>
          ) : (
            trips.map((trip) => (
              <option key={trip.id} value={trip.id}>
                Route {trip.routes?.route_code} — {trip.vehicle_identifier}
              </option>
            ))
          )}
        </select>
      </div>

      {/* Live GPS Check-in Card */}
      <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-700 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-blue-300 flex items-center gap-1.5">
            <Radio className={`w-4 h-4 ${isCheckedIn ? 'text-emerald-400 animate-pulse' : ''}`} />
            Live GPS Sharing
          </span>
          {wakeLockActive && (
            <span className="text-[11px] bg-amber-950/70 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Sun className="w-3 h-3" /> Screen Awake
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleToggleCheckIn}
          disabled={trips.length === 0}
          className={`w-full py-3.5 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition shadow-lg disabled:opacity-50 ${
            isCheckedIn
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-blue-600 hover:bg-blue-700 text-white'
          }`}
        >
          {isCheckedIn ? (
            <>
              <StopCircle className="w-5 h-5" />
              Stop Sharing (Check Out)
            </>
          ) : (
            <>
              <Navigation className="w-5 h-5" />
              Board & Share Live GPS
            </>
          )}
        </button>

        <p className="text-xs text-slate-300 text-center">{gpsStatus}</p>

        {lastCoords && isCheckedIn && (
          <div className="grid grid-cols-3 gap-2 text-center bg-slate-800/80 p-2.5 rounded-lg border border-slate-700 text-xs">
            <div>
              <p className="text-slate-400 text-[10px]">SPEED</p>
              <p className="font-bold text-emerald-400">{lastCoords.speed} km/h</p>
            </div>
            <div>
              <p className="text-slate-400 text-[10px]">PINGS SENT</p>
              <p className="font-bold text-blue-400">{pingCount}</p>
            </div>
            <div>
              <p className="text-slate-400 text-[10px]">COORDS</p>
              <p className="font-mono text-[10px] text-slate-200">
                {lastCoords.lat.toFixed(3)}, {lastCoords.lng.toFixed(3)}
              </p>
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Tip: Keep this tab open while riding so browser GPS updates continue smoothly.
        </p>
      </div>

      {errorMsg && (
        <div className="bg-red-950/70 border border-red-500/50 text-red-200 text-xs p-3 rounded-xl flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Crowd Voting */}
      <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-700 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-blue-400" />
            How crowded is it inside? (තදබදය කොහොමද?)
          </span>
          {activeTrip?.crowd_status && (
            <span className="text-[11px] text-slate-400">
              Current: <strong className="text-white">{activeTrip.crowd_status}</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {CROWD_OPTIONS.map((opt) => {
            const isSelected = selectedCrowd === opt.level;
            return (
              <button
                key={opt.level}
                type="button"
                disabled={!effectiveTripId}
                onClick={() => handleVoteCrowd(opt.level)}
                className={`p-3 rounded-xl border text-left transition disabled:opacity-50 ${
                  isSelected ? opt.activeStyle : opt.style
                }`}
              >
                <div className="font-bold text-sm">{opt.label}</div>
                <div className="text-[11px] opacity-85">{opt.sub}</div>
              </button>
            );
          })}
        </div>

        {voteFeedback && (
          <div className="text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 px-3 py-2 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{voteFeedback}</span>
          </div>
        )}
      </div>
    </div>
  );
}
