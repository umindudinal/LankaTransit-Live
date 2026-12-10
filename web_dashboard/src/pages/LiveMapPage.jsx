import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  CircleMarker,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import axios from 'axios';
import {
  Map as MapIcon,
  Radio,
  Download,
  LocateFixed,
  Bell,
  BellOff,
  Wifi,
  WifiOff,
  ChevronUp,
  ChevronDown,
  RefreshCw,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { socket } from '../services/socket';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { getDistanceMeters } from '../utils/geo';
import CommuterCheckInPanel from '../components/CommuterCheckInPanel';

const routeColors = {
  '138': '#2563eb',
  '120': '#9333ea',
  '177': '#ea580c',
  default: '#0d9488',
};

const crowdColors = {
  LOW: 'bg-green-100 text-green-800 border-green-300',
  MODERATE: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  HIGH: 'bg-orange-100 text-orange-800 border-orange-300',
  PACKED: 'bg-red-100 text-red-800 border-red-300',
};

const createBusIcon = (routeCode) => {
  const bg = routeColors[routeCode] || routeColors.default;
  return new L.DivIcon({
    html: `<div style="background:${bg};color:white;padding:5px 10px;border-radius:999px;font-weight:bold;font-size:12px;box-shadow:0 2px 6px rgba(0,0,0,0.45);border:2px solid white;white-space:nowrap;">🚌 ${routeCode || 'Live'}</div>`,
    className: '',
    iconSize: [70, 30],
    iconAnchor: [35, 15],
  });
};

function MapController({ focusTarget, isMapVisible }) {
  const map = useMap();

  useEffect(() => {
    if (isMapVisible) {
      setTimeout(() => map.invalidateSize(), 120);
    }
  }, [isMapVisible, map]);

  useEffect(() => {
    if (focusTarget?.lat && focusTarget?.lng) {
      map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom || 14, {
        duration: 0.7,
      });
    }
  }, [focusTarget, map]);

  return null;
}

export default function LiveMapPage() {
  const [trips, setTrips] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState('ALL');
  const [allStations, setAllStations] = useState([]);
  const [selectedStop, setSelectedStop] = useState('ALL');
  const [stationsByRoute, setStationsByRoute] = useState({});

  const [qrParams] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      route: params.get('route') || '',
      bus: params.get('bus') || '',
    };
  });

  const [activeTab, setActiveTab] = useState(() =>
    qrParams.route || qrParams.bus ? 'checkin' : 'radar'
  ); // 'radar' | 'checkin'
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [focusTarget, setFocusTarget] = useState(null);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [socketConnected, setSocketConnected] = useState(() => socket.connected);
  const [locatingStop, setLocatingStop] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [iosHintDismissed, setIosHintDismissed] = useState(false);

  const alertedTripsRef = useRef(new Set());
  const stationsByRouteRef = useRef({});
  const { canInstall, isIosSafariHint, promptInstall } = usePwaInstall();

  const loadRouteGeometry = useCallback(async (routeId, routeCode) => {
    if (!routeId || stationsByRouteRef.current[routeId]) return;
    stationsByRouteRef.current[routeId] = true;

    try {
      const stRes = await axios.get(`${API_BASE_URL}/api/routes/${routeId}/stations`);
      const stations = stRes.data || [];

      let roadGeometry = stations.map((s) => [s.lat, s.lng]);
      if (stations.length >= 2) {
        try {
          const coordsString = stations.map((s) => `${s.lng},${s.lat}`).join(';');
          const osrmRes = await axios.get(
            `https://router.project-osrm.org/route/v1/driving/${coordsString}?overview=full&geometries=geojson`
          );
          if (osrmRes.data.routes?.length > 0) {
            roadGeometry = osrmRes.data.routes[0].geometry.coordinates.map(
              ([lng, lat]) => [lat, lng]
            );
          }
        } catch {
          // Straight-line fallback between stations if OSRM is unreachable
        }
      }

      setStationsByRoute((prev) => ({
        ...prev,
        [routeId]: {
          routeCode,
          stations,
          roadGeometry,
        },
      }));
    } catch {
      delete stationsByRouteRef.current[routeId];
    }
  }, []);

  const syncTripsFromData = useCallback(
    (data) => {
      setTrips(data);
      for (const trip of data) {
        socket.emit('watch_trip', trip.id);
        if (trip.route_id) {
          loadRouteGeometry(trip.route_id, trip.routes?.route_code);
        }
      }
    },
    [loadRouteGeometry]
  );

  const fetchTripsData = useCallback(
    async (stopName = 'ALL') => {
      try {
        const url =
          stopName === 'ALL'
            ? `${API_BASE_URL}/api/trips`
            : `${API_BASE_URL}/api/stops/${encodeURIComponent(stopName)}/approaching`;

        const res = await axios.get(url);
        syncTripsFromData(res.data);
      } catch (err) {
        console.error('Failed to fetch trips:', err);
      }
    },
    [syncTripsFromData]
  );

  useEffect(() => {
    let active = true;

    axios.get(`${API_BASE_URL}/api/routes`).then((res) => {
      if (!active) return;
      setRoutes(res.data);
      res.data.forEach((r) => loadRouteGeometry(r.id, r.route_code));
    });

    axios.get(`${API_BASE_URL}/api/stations`).then((res) => {
      if (!active) return;
      setAllStations(res.data);
    });

    axios.get(`${API_BASE_URL}/api/trips`).then((res) => {
      if (!active) return;
      syncTripsFromData(res.data);
    });

    return () => {
      active = false;
    };
  }, [loadRouteGeometry, syncTripsFromData]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleSocketConnect = () => setSocketConnected(true);
    const handleSocketDisconnect = () => setSocketConnected(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    socket.on('connect', handleSocketConnect);
    socket.on('disconnect', handleSocketDisconnect);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      socket.off('connect', handleSocketConnect);
      socket.off('disconnect', handleSocketDisconnect);
    };
  }, []);

  const handleTripBoarded = useCallback(
    (trip) => {
      if (!trip?.id) return;
      socket.emit('watch_trip', trip.id);
      if (trip.route_id) {
        loadRouteGeometry(trip.route_id, trip.routes?.route_code);
      }
      setTrips((prev) =>
        prev.some((t) => t.id === trip.id) ? prev : [trip, ...prev]
      );
    },
    [loadRouteGeometry]
  );

  useEffect(() => {
    const handleTelemetryUpdate = (payload) => {
      if (selectedStop !== 'ALL') {
        fetchTripsData(selectedStop);
        return;
      }

      setTrips((prev) => {
        const exists = prev.some((t) => t.id === payload.tripId);
        if (!exists) {
          fetchTripsData('ALL');
          return prev;
        }
        return prev.map((t) =>
          t.id === payload.tripId
            ? {
                ...t,
                current_lat: payload.lat,
                current_lng: payload.lng,
                current_speed_kmh: payload.speed,
                active_commuters_count: payload.commuterCount,
                eta: payload.eta,
              }
            : t
        );
      });
    };

    const handleCrowdUpdate = ({ tripId, crowdStatus }) => {
      setTrips((prev) =>
        prev.map((t) => (t.id === tripId ? { ...t, crowd_status: crowdStatus } : t))
      );
    };

    const handleTripStarted = (newTrip) => {
      handleTripBoarded(newTrip);
    };

    const handleTripEnded = ({ tripIds }) => {
      if (!Array.isArray(tripIds) || tripIds.length === 0) return;
      const endedSet = new Set(tripIds);
      setTrips((prev) => prev.filter((t) => !endedSet.has(t.id)));
    };

    socket.on('telemetry_update', handleTelemetryUpdate);
    socket.on('crowd_update', handleCrowdUpdate);
    socket.on('trip_started', handleTripStarted);
    socket.on('trip_ended', handleTripEnded);

    return () => {
      socket.off('telemetry_update', handleTelemetryUpdate);
      socket.off('crowd_update', handleCrowdUpdate);
      socket.off('trip_started', handleTripStarted);
      socket.off('trip_ended', handleTripEnded);
    };
  }, [fetchTripsData, handleTripBoarded, selectedStop]);

  // Trigger browser notification when approaching bus is <= 3 min away
  useEffect(() => {
    if (!alertsEnabled || selectedStop === 'ALL') return;

    trips.forEach(async (trip) => {
      const eta = trip.stopEta?.etaMinutes;
      if (eta !== undefined && eta <= 3 && !alertedTripsRef.current.has(trip.id)) {
        alertedTripsRef.current.add(trip.id);
        const title = `Route ${trip.routes?.route_code || ''} approaching ${selectedStop}`;
        const body =
          eta === 0
            ? `${trip.vehicle_identifier} is arriving now (${trip.crowd_status})`
            : `${trip.vehicle_identifier} is ${eta} min away (${trip.crowd_status})`;

        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            reg.showNotification(title, { body, icon: '/icon-192.png' });
            return;
          }
        }
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification(title, { body, icon: '/icon-192.png' });
        }
      }
    });
  }, [alertsEnabled, selectedStop, trips]);

  const handleFindNearestStop = () => {
    if (!('geolocation' in navigator)) {
      setStatusNotice('Geolocation is unavailable on this browser.');
      return;
    }

    setLocatingStop(true);
    setStatusNotice('');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let closest = null;
        let minMeters = Infinity;

        Object.values(stationsByRoute).forEach((routeData) => {
          if (selectedRoute !== 'ALL' && routeData.routeCode !== selectedRoute) {
            return;
          }
          routeData.stations.forEach((st) => {
            const dist = getDistanceMeters(latitude, longitude, st.lat, st.lng);
            if (dist < minMeters) {
              minMeters = dist;
              closest = { ...st, routeCode: routeData.routeCode };
            }
          });
        });

        setLocatingStop(false);

        if (closest) {
          setSelectedStop(closest.name);
          fetchTripsData(closest.name);
          setFocusTarget({ lat: closest.lat, lng: closest.lng, zoom: 14 });
          setStatusNotice(
            `Nearest stop: ${closest.name} (${Math.round(minMeters)}m away)`
          );
          setTimeout(() => setStatusNotice(''), 5000);
        } else {
          setStatusNotice('No bus stops loaded yet. Please try again.');
        }
      },
      (err) => {
        setLocatingStop(false);
        setStatusNotice(`Could not locate: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleToggleAlerts = async () => {
    if (!('Notification' in window)) {
      setStatusNotice('Notifications are not supported in this browser.');
      return;
    }

    if (alertsEnabled) {
      setAlertsEnabled(false);
      alertedTripsRef.current.clear();
      return;
    }

    const permission =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();

    if (permission === 'granted') {
      alertedTripsRef.current.clear();
      setAlertsEnabled(true);
      setStatusNotice(`Arrival alerts ON for ${selectedStop}`);
      setTimeout(() => setStatusNotice(''), 4000);
    } else {
      setStatusNotice('Please allow notifications in browser settings.');
    }
  };

  const filteredTrips = useMemo(
    () =>
      selectedRoute === 'ALL'
        ? trips
        : trips.filter((t) => t.routes?.route_code === selectedRoute),
    [selectedRoute, trips]
  );

  const filteredStationsDropdown = useMemo(
    () =>
      selectedRoute === 'ALL'
        ? allStations
        : allStations.filter((st) => st.routes?.route_code === selectedRoute),
    [allStations, selectedRoute]
  );

  const renderBusCards = () => {
    if (filteredTrips.length === 0) {
      return (
        <div className="bg-slate-800/70 p-4 rounded-xl text-center text-sm text-slate-300 border border-slate-700">
          තෝරාගත් මාර්ගයේ/හෝල්ට් එකේ දැනට බස් නොමැත.
        </div>
      );
    }

    return filteredTrips.map((trip) => {
      const badgeColor = routeColors[trip.routes?.route_code] || routeColors.default;
      return (
        <button
          key={trip.id}
          type="button"
          onClick={() => {
            if (trip.current_lat && trip.current_lng) {
              setFocusTarget({
                lat: trip.current_lat,
                lng: trip.current_lng,
                zoom: 14,
              });
              setSheetExpanded(false);
            }
          }}
          className="w-full text-left bg-slate-800/80 hover:bg-slate-700/80 p-3.5 rounded-xl border border-slate-600/80 flex flex-col gap-2.5 transition"
        >
          <div className="flex justify-between items-start gap-2">
            <div>
              <span
                style={{ backgroundColor: badgeColor }}
                className="text-[11px] font-bold px-2.5 py-0.5 rounded text-white"
              >
                Route {trip.routes?.route_code}
              </span>
              <h2 className="font-semibold text-sm mt-1.5 text-white">
                {trip.vehicle_identifier}
              </h2>
              <p className="text-xs text-slate-300">{trip.routes?.name}</p>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                crowdColors[trip.crowd_status] || crowdColors.MODERATE
              }`}
            >
              {trip.crowd_status}
            </span>
          </div>

          {trip.stopEta ? (
            <div className="bg-emerald-950/60 p-2.5 rounded-lg border border-emerald-500/40 flex justify-between items-center">
              <div>
                <p className="text-[11px] text-emerald-300">
                  Arriving at {trip.stopEta.stationName}
                </p>
                <p className="text-xs text-slate-300">
                  {trip.stopEta.stopsAway === 0
                    ? 'Approaching your stop'
                    : `${trip.stopEta.stopsAway} halts away`}
                </p>
              </div>
              <div className="text-right">
                <span className="text-base font-bold text-emerald-400">
                  {trip.stopEta.etaMinutes === 0
                    ? 'Arriving'
                    : `${trip.stopEta.etaMinutes} min`}
                </span>
                <p className="text-[11px] text-slate-400">{trip.stopEta.distanceKm} km</p>
              </div>
            </div>
          ) : (
            trip.eta && (
              <div className="bg-slate-900/80 p-2.5 rounded-lg border border-blue-500/40 flex justify-between items-center">
                <div>
                  <p className="text-[11px] text-slate-400">Next Bus Halt</p>
                  <p className="text-xs font-semibold text-blue-300">
                    {trip.eta.nextStationName}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-emerald-400">
                    {trip.eta.etaMinutes === 0
                      ? 'Arriving'
                      : `${trip.eta.etaMinutes} min`}
                  </span>
                  <p className="text-[11px] text-slate-400">{trip.eta.distanceKm} km</p>
                </div>
              </div>
            )
          )}

          <div className="flex justify-between text-xs text-slate-300 pt-2 border-t border-slate-700">
            <span>
              Speed: <strong>{trip.current_speed_kmh} km/h</strong>
            </span>
            <span>
              Active Pings: <strong>{trip.active_commuters_count || 1}</strong>
            </span>
          </div>
        </button>
      );
    });
  };

  const renderFilterControls = () => (
    <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-700 flex flex-col gap-2.5">
      <div>
        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
          🚌 Bus Route (මාර්ග අංකය)
        </label>
        <select
          value={selectedRoute}
          onChange={(e) => {
            setSelectedRoute(e.target.value);
            setSelectedStop('ALL');
            fetchTripsData('ALL');
          }}
          className="w-full bg-slate-800 text-white text-sm rounded-lg p-2 border border-slate-600 focus:outline-none focus:border-blue-500"
        >
          <option value="ALL">All Routes</option>
          {routes.map((r) => (
            <option key={r.id} value={r.route_code}>
              Route {r.route_code} — {r.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[11px] font-semibold text-blue-300">
            📍 My Bus Stop (ඔබ සිටින හෝල්ට් එක)
          </label>
          <button
            type="button"
            onClick={handleFindNearestStop}
            disabled={locatingStop}
            className="text-[11px] text-emerald-300 hover:text-emerald-200 flex items-center gap-1 font-medium"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            {locatingStop ? 'Locating...' : 'Nearest Stop'}
          </button>
        </div>

        <div className="flex gap-2">
          <select
            value={selectedStop}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedStop(val);
              alertedTripsRef.current.clear();
              fetchTripsData(val);
            }}
            className="flex-1 bg-slate-800 text-white text-sm rounded-lg p-2 border border-slate-600 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">Show All Halts</option>
            {filteredStationsDropdown.map((st) => (
              <option key={st.id} value={st.name}>
                {st.name} ({st.routes?.route_code})
              </option>
            ))}
          </select>

          {selectedStop !== 'ALL' && (
            <button
              type="button"
              onClick={handleToggleAlerts}
              title={alertsEnabled ? 'Disable arrival alerts' : 'Notify when bus is <= 3 min away'}
              className={`px-2.5 rounded-lg border flex items-center justify-center transition ${
                alertsEnabled
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-slate-800 border-slate-600 text-slate-300 hover:text-white'
              }`}
            >
              {alertsEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {statusNotice && (
        <p className="text-[11px] text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-1.5 rounded-lg">
          {statusNotice}
        </p>
      )}
    </div>
  );

  return (
    <div className="flex flex-col md:flex-row h-dvh w-screen overflow-hidden bg-slate-900 text-white">
      {/* Mobile Top Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-slate-800 shrink-0 z-20">
        <div>
          <h1 className="text-base font-bold text-blue-400 leading-tight">
            LankaTransit Live
          </h1>
          <p className="text-[11px] text-slate-400">Colombo Multi-Route PWA</p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 ${
              isOnline && socketConnected
                ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/50'
                : 'bg-red-950 text-red-300 border border-red-600/50'
            }`}
          >
            {isOnline && socketConnected ? (
              <>
                <Wifi className="w-3 h-3" /> Live
              </>
            ) : (
              <>
                <WifiOff className="w-3 h-3" /> Offline
              </>
            )}
          </span>

          {canInstall && (
            <button
              type="button"
              onClick={promptInstall}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Install
            </button>
          )}
        </div>
      </header>

      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex w-96 bg-slate-800 p-5 border-r border-slate-700 flex-col gap-4 overflow-y-auto shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-blue-400">LankaTransit Live</h1>
            <p className="text-xs text-slate-400">Colombo District • Multi-Route Radar</p>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                isOnline && socketConnected
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/50'
                  : 'bg-red-950 text-red-300 border border-red-600/50'
              }`}
            >
              {isOnline && socketConnected ? 'Live' : 'Offline'}
            </span>
            <button
              type="button"
              onClick={() => fetchTripsData(selectedStop)}
              title="Refresh trips"
              className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {canInstall && (
          <button
            type="button"
            onClick={promptInstall}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold py-2 px-3 rounded-xl flex items-center justify-center gap-2 transition"
          >
            <Download className="w-4 h-4" /> Install LankaTransit App
          </button>
        )}

        {/* Desktop Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-700">
          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'radar'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" /> Live Radar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('checkin')}
            className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'checkin'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5" /> Check-In & Vote
          </button>
        </div>

        {activeTab === 'checkin' ? (
          <CommuterCheckInPanel
            trips={trips}
            routes={routes}
            initialRouteCode={qrParams.route}
            initialBusId={qrParams.bus}
            onTripBoarded={handleTripBoarded}
          />
        ) : (
          <>
            {renderFilterControls()}
            <div className="flex flex-col gap-3">{renderBusCards()}</div>
          </>
        )}
      </aside>

      {/* Main Content Area */}
      <main className="relative flex-1 overflow-hidden">
        {/* iOS Safari Add-to-Home-Screen Tip */}
        {isIosSafariHint && !iosHintDismissed && (
          <div className="md:hidden absolute top-2 left-3 right-3 z-[1000] bg-slate-900/95 border border-blue-500/50 text-xs text-slate-200 px-3 py-2 rounded-xl flex items-center justify-between gap-2 shadow-lg">
            <span>
              Install app: tap <strong>Share</strong> then{' '}
              <strong>Add to Home Screen</strong>.
            </span>
            <button
              type="button"
              onClick={() => setIosHintDismissed(true)}
              className="text-slate-400 hover:text-white font-bold px-1"
            >
              ✕
            </button>
          </div>
        )}

        {/* Map View (always shown on desktop; shown on mobile when radar tab active) */}
        <div
          className={`h-full w-full ${
            activeTab === 'checkin' ? 'hidden md:block' : 'block'
          }`}
        >
          <MapContainer
            center={[6.865, 79.925]}
            zoom={11}
            style={{ height: '100%', width: '100%' }}
          >
            <MapController
              focusTarget={focusTarget}
              isMapVisible={activeTab === 'radar'}
            />
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* Road-Aligned Multi-Route Polylines */}
            {Object.entries(stationsByRoute).map(([routeId, routeData]) => {
              if (selectedRoute !== 'ALL' && routeData.routeCode !== selectedRoute) {
                return null;
              }
              const lineColor = routeColors[routeData.routeCode] || routeColors.default;
              return (
                <div key={routeId}>
                  <Polyline
                    positions={routeData.roadGeometry}
                    color={lineColor}
                    weight={5}
                    opacity={0.85}
                  />
                  {routeData.stations.map((st) => {
                    const isMyStop = st.name === selectedStop;
                    return (
                      <CircleMarker
                        key={st.id}
                        center={[st.lat, st.lng]}
                        radius={isMyStop ? 10 : 5}
                        pathOptions={{
                          color: isMyStop ? '#10b981' : lineColor,
                          fillColor: isMyStop ? '#34d399' : '#ffffff',
                          fillOpacity: 1,
                        }}
                      >
                        <Popup>
                          <div className="text-slate-900 font-semibold">
                            [{routeData.routeCode}] {st.sequence_order}. {st.name}
                          </div>
                        </Popup>
                      </CircleMarker>
                    );
                  })}
                </div>
              );
            })}

            {/* Live Moving Buses */}
            {filteredTrips.map(
              (trip) =>
                trip.current_lat &&
                trip.current_lng && (
                  <Marker
                    key={trip.id}
                    position={[trip.current_lat, trip.current_lng]}
                    icon={createBusIcon(trip.routes?.route_code)}
                  >
                    <Popup>
                      <div className="text-slate-900">
                        <strong>
                          Route {trip.routes?.route_code} • {trip.vehicle_identifier}
                        </strong>
                        <br />
                        Speed: {trip.current_speed_kmh} km/h
                        <br />
                        Crowd: {trip.crowd_status}
                      </div>
                    </Popup>
                  </Marker>
                )
            )}
          </MapContainer>

          {/* Mobile Floating Filters + Bottom Bus Sheet */}
          <div className="md:hidden pointer-events-none absolute inset-0 z-[500] flex flex-col justify-between p-3">
            <div className="pointer-events-auto shadow-xl">
              {renderFilterControls()}
            </div>

            <div className="pointer-events-auto bg-slate-900/95 backdrop-blur border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[52vh]">
              <button
                type="button"
                onClick={() => setSheetExpanded((prev) => !prev)}
                className="w-full px-4 py-2.5 flex items-center justify-between border-b border-slate-800 text-xs font-semibold text-slate-200"
              >
                <span>
                  {filteredTrips.length} Active{' '}
                  {filteredTrips.length === 1 ? 'Bus' : 'Buses'}
                  {selectedStop !== 'ALL' ? ` → ${selectedStop}` : ''}
                </span>
                <span className="flex items-center gap-1 text-blue-400">
                  {sheetExpanded ? (
                    <>
                      Hide <ChevronDown className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      List <ChevronUp className="w-4 h-4" />
                    </>
                  )}
                </span>
              </button>

              {sheetExpanded ? (
                <div className="p-3 overflow-y-auto flex flex-col gap-2.5">
                  {renderBusCards()}
                </div>
              ) : (
                filteredTrips.length > 0 && (
                  <div className="p-2.5 flex gap-2.5 overflow-x-auto">
                    {filteredTrips.map((trip) => {
                      const badgeColor =
                        routeColors[trip.routes?.route_code] || routeColors.default;
                      return (
                        <button
                          key={trip.id}
                          type="button"
                          onClick={() => {
                            if (trip.current_lat && trip.current_lng) {
                              setFocusTarget({
                                lat: trip.current_lat,
                                lng: trip.current_lng,
                                zoom: 14,
                              });
                            }
                          }}
                          className="min-w-[220px] text-left bg-slate-800 p-2.5 rounded-xl border border-slate-700 shrink-0 flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              style={{ backgroundColor: badgeColor }}
                              className="text-[10px] font-bold px-2 py-0.5 rounded text-white"
                            >
                              Route {trip.routes?.route_code}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                crowdColors[trip.crowd_status] || crowdColors.MODERATE
                              }`}
                            >
                              {trip.crowd_status}
                            </span>
                          </div>
                          <div className="text-xs font-semibold truncate">
                            {trip.vehicle_identifier}
                          </div>
                          <div className="text-[11px] text-emerald-400 font-semibold">
                            {trip.stopEta
                              ? `${trip.stopEta.etaMinutes === 0 ? 'Arriving' : `${trip.stopEta.etaMinutes} min`} • ${trip.stopEta.stopsAway} stops`
                              : `${trip.current_speed_kmh} km/h • ${trip.active_commuters_count || 1} pings`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Mobile Check-In & Vote Tab */}
        {activeTab === 'checkin' && (
          <div className="md:hidden h-full overflow-y-auto p-4 bg-slate-900">
            <CommuterCheckInPanel
              trips={trips}
              routes={routes}
              initialRouteCode={qrParams.route}
              initialBusId={qrParams.bus}
              onTripBoarded={handleTripBoarded}
            />
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden grid grid-cols-2 bg-slate-950 border-t border-slate-800 shrink-0 pb-[env(safe-area-inset-bottom)]">
        <button
          type="button"
          onClick={() => setActiveTab('radar')}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-xs font-medium ${
            activeTab === 'radar' ? 'text-blue-400' : 'text-slate-400'
          }`}
        >
          <MapIcon className="w-5 h-5" />
          <span>Live Radar</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('checkin')}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-xs font-medium ${
            activeTab === 'checkin' ? 'text-blue-400' : 'text-slate-400'
          }`}
        >
          <Radio className="w-5 h-5" />
          <span>Check-In & Vote</span>
        </button>
      </nav>
    </div>
  );
}
