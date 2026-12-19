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
  Bus,
  Download,
  LocateFixed,
  Bell,
  BellOff,
  ChevronUp,
  ChevronDown,
  RefreshCw,
  Users,
  Gauge,
  Compass,
  Clock,
  AlertTriangle,
  Wrench,
  TrendingUp,
  BadgeCheck,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { supabase } from '../services/supabaseClient';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { getDistanceMeters } from '../utils/geo';
import {
  busTypeBadgeStyles,
  freshnessBadgeStyles,
  incidentBadgeStyles,
  getBusTypeLabel,
  getIncidentLabel,
  formatLastUpdatedBadge,
} from '../utils/tripMeta';
import { fetchRoadAlignedPolyline } from '../utils/routeGeometry';
import { translations } from '../i18n/translations';
import CommuterCheckInPanel from '../components/CommuterCheckInPanel';
import DriverPortalPanel from '../components/DriverPortalPanel';
import StopSearchBar from '../components/StopSearchBar';
import RouteFinderPanel from '../components/RouteFinderPanel';
import CrowdTrendModal from '../components/CrowdTrendModal';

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

const crowdBadgeStyles = {
  LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  MODERATE: 'bg-amber-50 text-amber-700 border-amber-200',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  PACKED: 'bg-red-50 text-red-700 border-red-200',
};

const crowdDotHex = {
  LOW: '#10b981',
  MODERATE: '#f59e0b',
  HIGH: '#f97316',
  PACKED: '#ef4444',
};

const createBusIcon = (routeCode, crowdStatus, incidentType = null) => {
  const bg = routeColors[routeCode] || routeColors.default;
  const dot = crowdDotHex[crowdStatus] || crowdDotHex.MODERATE;
  const alertDot =
    incidentType === 'BREAKDOWN'
      ? '<span style="position:absolute;top:-5px;right:-4px;background:#dc2626;color:#fff;width:15px;height:15px;border-radius:999px;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;border:1.5px solid #fff;">!</span>'
      : incidentType === 'HEAVY_TRAFFIC'
        ? '<span style="position:absolute;top:-5px;right:-4px;background:#d97706;color:#fff;width:15px;height:15px;border-radius:999px;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;border:1.5px solid #fff;">!</span>'
        : '';
  return new L.DivIcon({
    html: `
      <div style="position:relative;display:inline-flex;align-items:center;gap:5px;background:${bg};color:#ffffff;padding:5px 10px;border-radius:999px;font-weight:700;font-size:12px;font-family:'Plus Jakarta Sans',system-ui,sans-serif;box-shadow:0 4px 12px rgba(15,23,42,0.28);border:2px solid #ffffff;white-space:nowrap;">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>
        <span>${routeCode || 'BUS'}</span>
        <span style="width:8px;height:8px;border-radius:999px;background:${dot};border:1.5px solid #ffffff;display:inline-block;"></span>
        ${alertDot}
      </div>`,
    className: '',
    iconSize: [74, 30],
    iconAnchor: [37, 15],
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
  const [lang, setLang] = useState(() => {
    return localStorage.getItem('lankatransit_lang') || 'en';
  });
  const t = translations[lang] || translations.en;

  const [trips, setTrips] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState('ALL');
  const [selectedDirection, setSelectedDirection] = useState('ALL');
  const [allStations, setAllStations] = useState([]);
  const [selectedStop, setSelectedStop] = useState('ALL');
  const [stationsByRoute, setStationsByRoute] = useState({});

  const [qrParams] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      route: params.get('route') || '',
      bus: params.get('bus') || '',
      dir: params.get('dir') || '',
      mode: params.get('mode') || '',
    };
  });

  const [activeTab, setActiveTab] = useState(() =>
    qrParams.route || qrParams.bus || qrParams.mode === 'driver' ? 'checkin' : 'radar'
  );
  const [onboardPersona, setOnboardPersona] = useState(() =>
    qrParams.mode === 'driver' ? 'driver' : 'commuter'
  );
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [focusTarget, setFocusTarget] = useState(null);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [apiConnected, setApiConnected] = useState(true);
  const [realtimeActive, setRealtimeActive] = useState(false);
  const [locatingStop, setLocatingStop] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [iosHintDismissed, setIosHintDismissed] = useState(false);
  const [trendsModalOpen, setTrendsModalOpen] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const alertedTripsRef = useRef(new Set());
  const stationsByRouteRef = useRef({});
  const { canInstall, isIosSafariHint, promptInstall } = usePwaInstall();

  const toggleLanguage = (nextLang) => {
    setLang(nextLang);
    localStorage.setItem('lankatransit_lang', nextLang);
  };

  const loadRouteGeometry = useCallback(async (routeId, routeCode) => {
    if (!routeId || stationsByRouteRef.current[routeId]) return;
    stationsByRouteRef.current[routeId] = true;

    const cacheKey = `lankatransit_geom_v2_${routeId}`;
    try {
      const rawCached = localStorage.getItem(cacheKey);
      if (rawCached) {
        const parsed = JSON.parse(rawCached);
        if (
          parsed?.expiresAt > Date.now() &&
          Array.isArray(parsed.stations) &&
          Array.isArray(parsed.roadGeometry) &&
          parsed.roadGeometry.length >= 2
        ) {
          setStationsByRoute((prev) => ({
            ...prev,
            [routeId]: {
              routeCode: parsed.routeCode || routeCode,
              stations: parsed.stations,
              roadGeometry: parsed.roadGeometry,
            },
          }));
          return;
        }
      }
    } catch {
      // Ignore corrupt localStorage entry
    }

    try {
      let stations = [];
      let roadGeometry = [];
      let resolvedCode = routeCode;

      try {
        const geomRes = await axios.get(`${API_BASE_URL}/api/routes/${routeId}/geometry`);
        stations = geomRes.data?.stations || [];
        roadGeometry = geomRes.data?.roadGeometry || [];
        resolvedCode = geomRes.data?.routeCode || routeCode;
      } catch {
        const stRes = await axios.get(`${API_BASE_URL}/api/routes/${routeId}/stations`);
        stations = stRes.data || [];
        roadGeometry = await fetchRoadAlignedPolyline(stations, axios);
      }

      if (stations.length > 0 && roadGeometry.length >= 2) {
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({
              routeCode: resolvedCode,
              stations,
              roadGeometry,
              expiresAt: Date.now() + 24 * 60 * 60 * 1000,
            })
          );
        } catch {
          // Ignore storage quota errors
        }
      }

      setStationsByRoute((prev) => ({
        ...prev,
        [routeId]: {
          routeCode: resolvedCode,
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
        if (trip.route_id) {
          loadRouteGeometry(trip.route_id, trip.routes?.route_code);
        }
      }
    },
    [loadRouteGeometry]
  );

  const fetchTripsData = useCallback(
    async (stopName = 'ALL', directionFilter = selectedDirection) => {
      try {
        const dirParam =
          directionFilter && directionFilter !== 'ALL'
            ? `?direction=${encodeURIComponent(directionFilter)}`
            : '';
        const url =
          stopName === 'ALL'
            ? `${API_BASE_URL}/api/trips${dirParam}`
            : `${API_BASE_URL}/api/stops/${encodeURIComponent(stopName)}/approaching${dirParam}`;

        const res = await axios.get(url);
        setApiConnected(true);
        syncTripsFromData(res.data);
      } catch (err) {
        setApiConnected(false);
        console.error('Failed to fetch trips:', err);
      }
    },
    [selectedDirection, syncTripsFromData]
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

    axios
      .get(`${API_BASE_URL}/api/trips`)
      .then((res) => {
        if (!active) return;
        setApiConnected(true);
        syncTripsFromData(res.data);
      })
      .catch(() => {
        if (!active) return;
        setApiConnected(false);
      });

    return () => {
      active = false;
    };
  }, [loadRouteGeometry, syncTripsFromData]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      fetchTripsData(selectedStop);
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [fetchTripsData, selectedStop]);

  const handleTripBoarded = useCallback(
    (trip) => {
      if (!trip?.id) return;
      if (trip.route_id) {
        loadRouteGeometry(trip.route_id, trip.routes?.route_code);
      }
      setTrips((prev) =>
        prev.some((t) => t.id === trip.id) ? prev : [trip, ...prev]
      );
    },
    [loadRouteGeometry]
  );

  const handleTelemetrySent = useCallback(
    (payload) => {
      if (!payload?.tripId) return;
      if (selectedStop !== 'ALL') {
        fetchTripsData(selectedStop);
        return;
      }
      setTrips((prev) =>
        prev.map((t) =>
          t.id === payload.tripId
            ? {
                ...t,
                current_lat: payload.lat ?? t.current_lat,
                current_lng: payload.lng ?? t.current_lng,
                current_speed_kmh: payload.speed ?? t.current_speed_kmh,
                active_commuters_count: payload.commuterCount ?? t.active_commuters_count,
                eta: payload.eta ?? t.eta,
                last_updated: payload.lastUpdated ?? t.last_updated,
              }
            : t
        )
      );
    },
    [fetchTripsData, selectedStop]
  );

  const handleCrowdUpdated = useCallback((tripId, crowdStatus) => {
    setTrips((prev) =>
      prev.map((t) => (t.id === tripId ? { ...t, crowd_status: crowdStatus } : t))
    );
  }, []);

  const handleIncidentUpdated = useCallback((tripId, incident) => {
    setTrips((prev) =>
      prev.map((t) => (t.id === tripId ? { ...t, incident } : t))
    );
  }, []);

  const handleTripEnded = useCallback((tripId) => {
    setTrips((prev) => prev.filter((t) => t.id !== tripId));
  }, []);

  // Poll live trips (20s safety net when Supabase Realtime is active, 4s otherwise)
  useEffect(() => {
    const poll = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        fetchTripsData(selectedStop);
      }
    };

    const intervalMs = realtimeActive ? 20000 : 4000;
    const intervalId = setInterval(poll, intervalMs);
    document.addEventListener('visibilitychange', poll);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [fetchTripsData, realtimeActive, selectedStop]);

  // Subscribe to Supabase Realtime updates on active_trips
  useEffect(() => {
    if (!supabase) return undefined;

    const channel = supabase
      .channel('live-active-trips')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'active_trips' },
        (payload) => {
          const eventType = payload.eventType;
          const row = payload.new || payload.old;
          if (!row?.id) return;

          if (eventType === 'DELETE' || row.status !== 'ACTIVE') {
            setTrips((prev) => prev.filter((t) => t.id !== row.id));
            return;
          }

          if (selectedStop !== 'ALL') {
            fetchTripsData(selectedStop);
            return;
          }

          const rawId = String(row.vehicle_identifier || '');
          const inferredInbound = /\s*\[INBOUND\]$/i.test(rawId);
          const cleanVehicleId = rawId
            .replace(/\s*\[INBOUND\]$/i, '')
            .replace(/\s*\[OUTBOUND\]$/i, '')
            .trim();
          const direction =
            row.direction || (inferredInbound ? 'INBOUND' : 'OUTBOUND');

          setTrips((prev) => {
            const exists = prev.some((t) => t.id === row.id);
            const matchedRoute = routes.find((r) => r.id === row.route_id);

            if (!exists) {
              if (!matchedRoute) {
                fetchTripsData('ALL');
                return prev;
              }
              loadRouteGeometry(row.route_id, matchedRoute.route_code);
              return [
                {
                  ...row,
                  direction,
                  vehicle_identifier: cleanVehicleId,
                  routes: matchedRoute,
                },
                ...prev,
              ];
            }

            return prev.map((t) =>
              t.id === row.id
                ? {
                    ...t,
                    ...row,
                    direction,
                    vehicle_identifier: cleanVehicleId,
                    routes: t.routes || matchedRoute,
                  }
                : t
            );
          });
        }
      )
      .subscribe((status) => {
        setRealtimeActive(status === 'SUBSCRIBED');
      });

    return () => {
      setRealtimeActive(false);
      supabase.removeChannel(channel);
    };
  }, [fetchTripsData, loadRouteGeometry, routes, selectedStop]);

  useEffect(() => {
    if (!alertsEnabled || selectedStop === 'ALL') return;

    trips.forEach(async (trip) => {
      const eta = trip.stopEta?.etaMinutes;
      if (eta !== undefined && eta <= 3 && !alertedTripsRef.current.has(trip.id)) {
        alertedTripsRef.current.add(trip.id);
        const crowdLabel = t.crowd[trip.crowd_status]?.label || trip.crowd_status;
        const title = `Route ${trip.routes?.route_code || ''} → ${selectedStop}`;
        const body =
          eta === 0
            ? `${trip.vehicle_identifier} • ${t.arrivingNow} (${crowdLabel})`
            : `${trip.vehicle_identifier} • ${t.minutes(eta)} (${crowdLabel})`;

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
  }, [alertsEnabled, selectedStop, t, trips]);

  const handleFindNearestStop = () => {
    if (!('geolocation' in navigator)) return;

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
          setStatusNotice(t.nearestFound(closest.name, Math.round(minMeters)));
          setTimeout(() => setStatusNotice(''), 5000);
        }
      },
      (err) => {
        setLocatingStop(false);
        setStatusNotice(err.message);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleToggleAlerts = async () => {
    if (!('Notification' in window)) return;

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
      setStatusNotice(t.alertsOn(selectedStop));
      setTimeout(() => setStatusNotice(''), 4000);
    } else {
      setStatusNotice(t.alertsPermission);
    }
  };

  const selectedRouteObj = useMemo(
    () => routes.find((r) => r.route_code === selectedRoute) || null,
    [routes, selectedRoute]
  );

  const filteredTrips = useMemo(
    () =>
      trips.filter((tItem) => {
        if (selectedRoute !== 'ALL' && tItem.routes?.route_code !== selectedRoute) {
          return false;
        }
        if (selectedDirection !== 'ALL' && (tItem.direction || 'OUTBOUND') !== selectedDirection) {
          return false;
        }
        return true;
      }),
    [selectedDirection, selectedRoute, trips]
  );

  const handleSelectStop = useCallback(
    (stopName, stationObj = null) => {
      setSelectedStop(stopName);
      alertedTripsRef.current.clear();
      fetchTripsData(stopName);

      if (stopName !== 'ALL' && stationObj) {
        const routeStations = stationsByRoute[stationObj.route_id]?.stations || [];
        const matched = routeStations.find(
          (s) => s.id === stationObj.id || s.name === stopName
        );
        if (matched?.lat && matched?.lng) {
          setFocusTarget({ lat: matched.lat, lng: matched.lng, zoom: 15 });
        }
      }
    },
    [fetchTripsData, stationsByRoute]
  );

  const handleSelectFoundRoute = useCallback(
    ({ routeCode, direction, stopName, stationObj }) => {
      setSelectedRoute(routeCode);
      setSelectedDirection(direction || 'ALL');
      setSelectedStop(stopName || 'ALL');
      setActiveTab('radar');
      alertedTripsRef.current.clear();
      fetchTripsData(stopName || 'ALL', direction || 'ALL');

      if (stationObj?.lat && stationObj?.lng) {
        setFocusTarget({ lat: stationObj.lat, lng: stationObj.lng, zoom: 15 });
      }
    },
    [fetchTripsData]
  );

  const filteredStationsDropdown = useMemo(
    () =>
      selectedRoute === 'ALL'
        ? allStations
        : allStations.filter((st) => st.routes?.route_code === selectedRoute),
    [allStations, selectedRoute]
  );

  const renderLanguageToggle = () => (
    <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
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
  );

  const renderFilterControls = () => (
    <div className="bg-white/95 backdrop-blur p-2.5 lg:p-3 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-2 lg:gap-2.5">
      <div className="flex items-center gap-2">
        <span
          style={{
            backgroundColor:
              selectedRoute === 'ALL'
                ? '#0f172a'
                : routeColors[selectedRoute] || routeColors.default,
          }}
          className="w-2.5 h-2.5 rounded-full shrink-0"
        />
        <select
          aria-label={t.routeLabel}
          value={selectedRoute}
          onChange={(e) => {
            setSelectedRoute(e.target.value);
            setSelectedDirection('ALL');
            setSelectedStop('ALL');
            alertedTripsRef.current.clear();
            fetchTripsData('ALL', 'ALL');
          }}
          className="flex-1 min-w-0 min-h-10.5 bg-slate-50 text-slate-900 text-base lg:text-xs font-semibold rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        >
          <option value="ALL">{t.allRoutes}</option>
          {routes.map((r) => (
            <option key={r.id} value={r.route_code}>
              {r.route_code} — {r.name}
            </option>
          ))}
        </select>
      </div>

      {selectedRouteObj && (
        <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('ALL');
              fetchTripsData(selectedStop, 'ALL');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'ALL'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.bothDirections}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('OUTBOUND');
              fetchTripsData(selectedStop, 'OUTBOUND');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'OUTBOUND'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            → {selectedRouteObj.destination}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('INBOUND');
              fetchTripsData(selectedStop, 'INBOUND');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'INBOUND'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            → {selectedRouteObj.origin}
          </button>
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <StopSearchBar
          stations={filteredStationsDropdown}
          selectedStop={selectedStop}
          onSelectStop={handleSelectStop}
          routeColors={routeColors}
          t={t}
        />

        <button
          type="button"
          onClick={handleFindNearestStop}
          disabled={locatingStop}
          title={t.nearestStop}
          className="min-h-10.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition"
        >
          <LocateFixed className={`w-4 h-4 ${locatingStop ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">
            {locatingStop ? t.locating : t.nearestStop}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTrendsModalOpen(true)}
          title={t.trendsTitle}
          className="min-h-10.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition"
        >
          <TrendingUp className="w-4 h-4" />
          <span className="hidden sm:inline">{t.trendsButton}</span>
        </button>

        {selectedStop !== 'ALL' && (
          <button
            type="button"
            onClick={handleToggleAlerts}
            title={t.alertsOn(selectedStop)}
            className={`min-h-10.5 min-w-10.5 p-2 rounded-xl border flex items-center justify-center shrink-0 transition ${
              alertsEnabled
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            {alertsEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
          </button>
        )}
      </div>

      {statusNotice && (
        <p className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
          {statusNotice}
        </p>
      )}
    </div>
  );

  const renderBusCards = () => {
    if (filteredTrips.length === 0) {
      return (
        <div className="bg-white p-5 rounded-2xl text-center border border-slate-200 flex flex-col gap-1.5">
          <p className="text-sm font-semibold text-slate-800">{t.noBuses}</p>
          <p className="text-xs text-slate-500">{t.noBusesSub}</p>
        </div>
      );
    }

    return filteredTrips.map((trip) => {
      const routeCode = trip.routes?.route_code;
      const badgeColor = routeColors[routeCode] || routeColors.default;
      const crowdLabel = t.crowd[trip.crowd_status]?.label || trip.crowd_status;
      const busTypeKey = trip.bus_type || 'NORMAL';
      const busTypeLabel = getBusTypeLabel(busTypeKey, t);
      const updatedBadge = formatLastUpdatedBadge(trip.last_updated, nowTs, t);
      const headingPlace =
        trip.direction === 'INBOUND'
          ? trip.routes?.origin
          : trip.routes?.destination;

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
          className="w-full text-left bg-white hover:bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-2.5 transition"
        >
          <div className="flex justify-between items-start gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                style={{ backgroundColor: badgeColor }}
                className="text-xs font-extrabold px-2.5 py-1 rounded-lg text-white shrink-0 tracking-tight"
              >
                {routeCode}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="font-bold text-sm text-slate-900 truncate">
                    {trip.vehicle_identifier}
                  </h2>
                  {trip.is_driver_trip && (
                    <span
                      title={t.verifiedBusBadge}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0"
                    >
                      <BadgeCheck className="w-3 h-3" />
                      <span>{t.verifiedBusBadge}</span>
                    </span>
                  )}
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                      busTypeBadgeStyles[busTypeKey] || busTypeBadgeStyles.NORMAL
                    }`}
                  >
                    {busTypeLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-500 truncate">
                  {headingPlace ? t.towards(headingPlace) : trip.routes?.name}
                </p>
              </div>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                crowdBadgeStyles[trip.crowd_status] || crowdBadgeStyles.MODERATE
              }`}
            >
              {crowdLabel}
            </span>
          </div>

          {trip.incident?.type && (
            <div
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
                incidentBadgeStyles[trip.incident.type] || incidentBadgeStyles.HEAVY_TRAFFIC
              }`}
            >
              {trip.incident.type === 'BREAKDOWN' ? (
                <Wrench className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{getIncidentLabel(trip.incident, t)}</span>
            </div>
          )}

          {trip.stopEta ? (
            <div className="bg-emerald-50/80 px-3 py-2 rounded-xl border border-emerald-200/80 flex justify-between items-center">
              <div>
                <p className="text-[11px] font-semibold text-emerald-800">
                  {t.arrivingAt(trip.stopEta.stationName)}
                </p>
                <p className="text-xs text-emerald-700">
                  {trip.stopEta.stopsAway === 0
                    ? t.approachingStop
                    : t.stopsAway(trip.stopEta.stopsAway)}
                </p>
              </div>
              <div className="text-right">
                <span className="text-sm font-extrabold text-emerald-700">
                  {trip.stopEta.etaMinutes === 0
                    ? t.arrivingNow
                    : t.minutes(trip.stopEta.etaMinutes)}
                </span>
                <p className="text-[11px] text-emerald-600">{trip.stopEta.distanceKm} km</p>
              </div>
            </div>
          ) : (
            trip.eta && (
              <div className="bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/80 flex justify-between items-center">
                <div>
                  <p className="text-[11px] text-slate-500">{t.nextStop}</p>
                  <p className="text-xs font-bold text-slate-800">
                    {trip.eta.nextStationName}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-sm font-extrabold text-blue-700">
                    {trip.eta.etaMinutes === 0
                      ? t.arrivingNow
                      : t.minutes(trip.eta.etaMinutes)}
                  </span>
                  <p className="text-[11px] text-slate-500">{trip.eta.distanceKm} km</p>
                </div>
              </div>
            )
          )}

          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100 flex-wrap">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-slate-400" />
                <strong className="text-slate-700">{trip.current_speed_kmh || 0} km/h</strong>
              </span>
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <span>{t.ridersSharing(trip.active_commuters_count || 1)}</span>
              </span>
            </div>
            {updatedBadge && (
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  freshnessBadgeStyles[updatedBadge.freshness]
                }`}
              >
                <Clock className="w-2.5 h-2.5" />
                <span>{updatedBadge.label}</span>
              </span>
            )}
          </div>
        </button>
      );
    });
  };

  return (
    <div className="flex flex-col lg:flex-row h-dvh w-full overflow-hidden bg-slate-50 text-slate-900">
      {/* Mobile Header */}
      <header className="lg:hidden flex items-center justify-between px-4 py-2.5 bg-white border-b border-slate-200 shrink-0 z-20">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center">
            <Bus className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900 leading-none">
              {t.brandName}
            </h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isOnline && apiConnected ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              <span className="text-[10px] font-medium text-slate-500">
                {isOnline && apiConnected ? t.live : t.offline}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {renderLanguageToggle()}
          {canInstall && (
            <button
              type="button"
              onClick={promptInstall}
              className="bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> {t.install}
            </button>
          )}
        </div>
      </header>

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-100 bg-slate-50 p-5 border-r border-slate-200 flex-col gap-4 overflow-y-auto shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-xs">
              <Bus className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 leading-tight">
                {t.brandName}
              </h1>
              {selectedRouteObj && (
        <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('ALL');
              fetchTripsData(selectedStop, 'ALL');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'ALL'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.bothDirections}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('OUTBOUND');
              fetchTripsData(selectedStop, 'OUTBOUND');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'OUTBOUND'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            → {selectedRouteObj.destination}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('INBOUND');
              fetchTripsData(selectedStop, 'INBOUND');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'INBOUND'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            → {selectedRouteObj.origin}
          </button>
        </div>
      )}

      <div className="flex items-center gap-1.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isOnline && apiConnected ? 'bg-emerald-500' : 'bg-red-500'
                  }`}
                />
                <span className="text-xs font-medium text-slate-500">
                  {t.brandTagline} • {isOnline && apiConnected ? t.live : t.offline}
                </span>
              </div>
            </div>
          </div>

          {selectedRouteObj && (
        <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('ALL');
              fetchTripsData(selectedStop, 'ALL');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'ALL'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.bothDirections}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('OUTBOUND');
              fetchTripsData(selectedStop, 'OUTBOUND');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'OUTBOUND'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            → {selectedRouteObj.destination}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedDirection('INBOUND');
              fetchTripsData(selectedStop, 'INBOUND');
            }}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold truncate transition ${
              selectedDirection === 'INBOUND'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            → {selectedRouteObj.origin}
          </button>
        </div>
      )}

      <div className="flex items-center gap-1.5">
            {renderLanguageToggle()}
            <button
              type="button"
              onClick={() => fetchTripsData(selectedStop)}
              title="Refresh"
              className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {canInstall && (
          <button
            type="button"
            onClick={promptInstall}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 transition"
          >
            <Download className="w-4 h-4" /> {t.installFull}
          </button>
        )}

        {/* Desktop Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className={`py-2 px-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition ${
              activeTab === 'radar'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.tabMap}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('finder')}
            className={`py-2 px-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition ${
              activeTab === 'finder'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.tabFinder}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('checkin')}
            className={`py-2 px-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition ${
              activeTab === 'checkin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.tabOnboard}</span>
          </button>
        </div>

        {activeTab === 'checkin' ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setOnboardPersona('commuter')}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                  onboardPersona === 'commuter'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.personaCommuter}
              </button>
              <button
                type="button"
                onClick={() => setOnboardPersona('driver')}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                  onboardPersona === 'driver'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.personaDriver}
              </button>
            </div>
            {onboardPersona === 'driver' ? (
              <DriverPortalPanel
                routes={routes}
                trips={trips}
                routeColors={routeColors}
                onTripBoarded={handleTripBoarded}
                onTelemetrySent={handleTelemetrySent}
                onIncidentUpdated={handleIncidentUpdated}
                onTripEnded={handleTripEnded}
                t={t}
              />
            ) : (
              <CommuterCheckInPanel
                trips={trips}
                routes={routes}
                stationsByRoute={stationsByRoute}
                initialRouteCode={qrParams.route}
                initialBusId={qrParams.bus}
                initialDirection={qrParams.dir}
                onTripBoarded={handleTripBoarded}
                onTelemetrySent={handleTelemetrySent}
                onCrowdUpdated={handleCrowdUpdated}
                onIncidentUpdated={handleIncidentUpdated}
                t={t}
              />
            )}
          </div>
        ) : activeTab === 'finder' ? (
          <RouteFinderPanel
            routes={routes}
            trips={trips}
            allStations={allStations}
            stationsByRoute={stationsByRoute}
            routeColors={routeColors}
            onSelectFoundRoute={handleSelectFoundRoute}
            t={t}
          />
        ) : (
          <>
            {renderFilterControls()}
            <div className="flex flex-col gap-3">{renderBusCards()}</div>
          </>
        )}
      </aside>

      {/* Main Map / Mobile Content */}
      <main className="relative flex-1 overflow-hidden">
        {isIosSafariHint && !iosHintDismissed && (
          <div className="lg:hidden absolute top-2 left-3 right-3 z-1000 bg-white border border-slate-200 text-xs text-slate-700 px-3 py-2 rounded-xl flex items-center justify-between gap-2 shadow-lg">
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

        <div
          className={`h-full w-full ${
            activeTab === 'radar' ? 'block' : 'hidden lg:block'
          }`}
        >
          <MapContainer
            center={[6.865, 79.925]}
            zoom={11}
            zoomControl={false}
            style={{ height: '100%', width: '100%' }}
          >
            <MapController
              focusTarget={focusTarget}
              isMapVisible={activeTab === 'radar'}
            />
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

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
                    weight={4.5}
                    opacity={0.8}
                  />
                  {routeData.stations.map((st) => {
                    const isMyStop = st.name === selectedStop;
                    return (
                      <CircleMarker
                        key={st.id}
                        center={[st.lat, st.lng]}
                        radius={isMyStop ? 9 : 3.5}
                        pathOptions={{
                          color: isMyStop ? '#059669' : lineColor,
                          fillColor: isMyStop ? '#10b981' : '#ffffff',
                          fillOpacity: 1,
                          weight: isMyStop ? 3 : 1.5,
                        }}
                      >
                        <Popup>
                          <div className="text-slate-900 text-xs font-bold">
                            [{routeData.routeCode}] {st.sequence_order}. {st.name}
                          </div>
                        </Popup>
                      </CircleMarker>
                    );
                  })}
                </div>
              );
            })}

            {filteredTrips.map(
              (trip) =>
                trip.current_lat &&
                trip.current_lng && (
                  <Marker
                    key={trip.id}
                    position={[trip.current_lat, trip.current_lng]}
                    icon={createBusIcon(
                      trip.routes?.route_code,
                      trip.crowd_status,
                      trip.incident?.type
                    )}
                  >
                    <Popup>
                      <div className="text-slate-900 text-xs flex flex-col gap-1">
                        <strong className="text-sm">
                          {trip.routes?.route_code} • {trip.vehicle_identifier}
                        </strong>
                        <span className="text-[11px] font-semibold text-slate-600">
                          {getBusTypeLabel(trip.bus_type, t)} •{' '}
                          {t.crowd[trip.crowd_status]?.label || trip.crowd_status}
                          {trip.is_driver_trip ? ` • ${t.verifiedBusBadge}` : ''}
                        </span>
                        {trip.incident?.type && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold w-fit ${
                              incidentBadgeStyles[trip.incident.type] ||
                              incidentBadgeStyles.HEAVY_TRAFFIC
                            }`}
                          >
                            {getIncidentLabel(trip.incident, t)}
                          </span>
                        )}
                        <span>
                          →{' '}
                          {trip.direction === 'INBOUND'
                            ? trip.routes?.origin
                            : trip.routes?.destination}
                        </span>
                        <span>
                          {t.speedLabel}: {trip.current_speed_kmh || 0} km/h
                        </span>
                        {formatLastUpdatedBadge(trip.last_updated, nowTs, t) && (
                          <span className="text-[11px] text-slate-500">
                            {formatLastUpdatedBadge(trip.last_updated, nowTs, t).label}
                          </span>
                        )}
                      </div>
                    </Popup>
                  </Marker>
                )
            )}
          </MapContainer>

          {/* Mobile Floating Controls + Bottom Bus Sheet */}
          <div className="lg:hidden pointer-events-none absolute inset-0 z-500 flex flex-col justify-between p-2.5 sm:p-3">
            <div className="pointer-events-auto">{renderFilterControls()}</div>

            <div className="pointer-events-auto bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[48dvh]">
              <button
                type="button"
                onClick={() => setSheetExpanded((prev) => !prev)}
                className="w-full px-4 pt-2 pb-2.5 flex flex-col items-center border-b border-slate-100"
              >
                <span className="w-9 h-1 rounded-full bg-slate-300 mb-2" />
                <div className="w-full flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="truncate pr-2">
                    {t.activeBuses(filteredTrips.length)}
                    {selectedStop !== 'ALL' ? ` • ${selectedStop}` : ''}
                  </span>
                  <span className="flex items-center gap-1 text-blue-700 font-semibold shrink-0">
                    {sheetExpanded ? (
                      <>
                        {t.hideList} <ChevronDown className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        {t.showList} <ChevronUp className="w-4 h-4" />
                      </>
                    )}
                  </span>
                </div>
              </button>

              {sheetExpanded ? (
                <div className="p-3 bg-slate-50 overflow-y-auto flex flex-col gap-2.5">
                  {renderBusCards()}
                </div>
              ) : (
                filteredTrips.length > 0 && (
                  <div className="p-2.5 flex gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory bg-slate-50/60">
                    {filteredTrips.map((trip) => {
                      const routeCode = trip.routes?.route_code;
                      const badgeColor = routeColors[routeCode] || routeColors.default;
                      const crowdLabel =
                        t.crowd[trip.crowd_status]?.label || trip.crowd_status;
                      const busTypeKey = trip.bus_type || 'NORMAL';
                      const busTypeLabel = getBusTypeLabel(busTypeKey, t);
                      const updatedBadge = formatLastUpdatedBadge(trip.last_updated, nowTs, t);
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
                          className="min-w-56.25 snap-start text-left bg-white p-3 rounded-xl border border-slate-200 shadow-xs shrink-0 flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                style={{ backgroundColor: badgeColor }}
                                className="text-[11px] font-extrabold px-2 py-0.5 rounded-md text-white"
                              >
                                {routeCode}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                  busTypeBadgeStyles[busTypeKey] || busTypeBadgeStyles.NORMAL
                                }`}
                              >
                                {busTypeLabel}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                crowdBadgeStyles[trip.crowd_status] ||
                                crowdBadgeStyles.MODERATE
                              }`}
                            >
                              {crowdLabel}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-xs font-bold text-slate-900 truncate">
                            <span className="truncate">{trip.vehicle_identifier}</span>
                            {trip.is_driver_trip && (
                              <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] font-medium text-slate-500 truncate">
                            →{' '}
                            {trip.direction === 'INBOUND'
                              ? trip.routes?.origin
                              : trip.routes?.destination}
                          </div>
                          <div className="text-[11px] text-emerald-700 font-semibold">
                            {trip.stopEta
                              ? `${
                                  trip.stopEta.etaMinutes === 0
                                    ? t.arrivingNow
                                    : t.minutes(trip.stopEta.etaMinutes)
                                } • ${t.stopsAway(trip.stopEta.stopsAway)}`
                              : `${trip.current_speed_kmh || 0} km/h • ${t.ridersSharing(
                                  trip.active_commuters_count || 1
                                )}`}
                          </div>
                          {trip.incident?.type && (
                            <div
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold w-fit ${
                                incidentBadgeStyles[trip.incident.type] ||
                                incidentBadgeStyles.HEAVY_TRAFFIC
                              }`}
                            >
                              {trip.incident.type === 'BREAKDOWN' ? (
                                <Wrench className="w-2.5 h-2.5" />
                              ) : (
                                <AlertTriangle className="w-2.5 h-2.5" />
                              )}
                              <span>{getIncidentLabel(trip.incident, t)}</span>
                            </div>
                          )}
                          {updatedBadge && (
                            <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{updatedBadge.label}</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* Mobile Find Bus Tab */}
        {activeTab === 'finder' && (
          <div className="lg:hidden h-full overflow-y-auto p-4 pb-10 bg-slate-50">
            <RouteFinderPanel
              routes={routes}
              trips={trips}
              allStations={allStations}
              stationsByRoute={stationsByRoute}
              routeColors={routeColors}
              onSelectFoundRoute={handleSelectFoundRoute}
              t={t}
            />
          </div>
        )}

        {/* Mobile Onboard Tab */}
        {activeTab === 'checkin' && (
          <div className="lg:hidden h-full overflow-y-auto p-4 pb-10 bg-slate-50 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setOnboardPersona('commuter')}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                  onboardPersona === 'commuter'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.personaCommuter}
              </button>
              <button
                type="button"
                onClick={() => setOnboardPersona('driver')}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                  onboardPersona === 'driver'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.personaDriver}
              </button>
            </div>
            {onboardPersona === 'driver' ? (
              <DriverPortalPanel
                routes={routes}
                trips={trips}
                routeColors={routeColors}
                onTripBoarded={handleTripBoarded}
                onTelemetrySent={handleTelemetrySent}
                onIncidentUpdated={handleIncidentUpdated}
                onTripEnded={handleTripEnded}
                t={t}
              />
            ) : (
              <CommuterCheckInPanel
                trips={trips}
                routes={routes}
                stationsByRoute={stationsByRoute}
                initialRouteCode={qrParams.route}
                initialBusId={qrParams.bus}
                initialDirection={qrParams.dir}
                onTripBoarded={handleTripBoarded}
                onTelemetrySent={handleTelemetrySent}
                onCrowdUpdated={handleCrowdUpdated}
                onIncidentUpdated={handleIncidentUpdated}
                t={t}
              />
            )}
          </div>
        )}
      </main>

      {trendsModalOpen && (
        <CrowdTrendModal
          onClose={() => setTrendsModalOpen(false)}
          routes={routes}
          initialRouteId={selectedRouteObj?.id || ''}
          initialDirection={selectedDirection}
          routeColors={routeColors}
          t={t}
        />
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden grid grid-cols-3 bg-white border-t border-slate-200 shrink-0 pb-[env(safe-area-inset-bottom)]">
        <button
          type="button"
          onClick={() => setActiveTab('radar')}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-xs font-bold transition ${
            activeTab === 'radar' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <MapIcon className="w-5 h-5" />
          <span>{t.tabMap}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('finder')}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-xs font-bold transition ${
            activeTab === 'finder' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span>{t.tabFinder}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('checkin')}
          className={`py-2.5 flex flex-col items-center justify-center gap-1 text-xs font-bold transition ${
            activeTab === 'checkin' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <Bus className="w-5 h-5" />
          <span>{t.tabOnboard}</span>
        </button>
      </nav>
    </div>
  );
}
