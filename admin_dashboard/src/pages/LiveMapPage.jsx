import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  LocateFixed,
  MapPin,
  Users,
  XCircle,
} from 'lucide-react';
import { fetchRouteGeometryData } from '../services/adminApi';
import {
  BUS_TYPE_LABELS,
  CROWD_META,
  formatRelativeTime,
  getRouteColor,
} from '../utils/adminHelpers';

const CROWD_DOT_HEX = {
  LOW: '#10b981',
  MODERATE: '#f59e0b',
  HIGH: '#f97316',
  PACKED: '#ef4444',
};

const DEFAULT_CENTER = [6.865, 79.925];

function createBusIcon(routeCode, crowdStatus, incidentType = null) {
  const bg = getRouteColor(routeCode);
  const dot = CROWD_DOT_HEX[crowdStatus] || CROWD_DOT_HEX.MODERATE;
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
}

function AdminMapController({ focusTarget, fitPoints }) {
  const map = useMap();

  useEffect(() => {
    setTimeout(() => map.invalidateSize(), 100);
  }, [map]);

  useEffect(() => {
    if (focusTarget?.lat && focusTarget?.lng) {
      map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom || 14, {
        duration: 0.65,
      });
    }
  }, [focusTarget, map]);

  useEffect(() => {
    if (Array.isArray(fitPoints) && fitPoints.length >= 2) {
      map.fitBounds(fitPoints, { padding: [36, 36], maxZoom: 14 });
    }
  }, [fitPoints, map]);

  return null;
}

export default function LiveMapPage({
  routes = [],
  buses = [],
  activeTrips = [],
  nowTs,
  selectedRoute,
  onSelectRoute,
  busyId,
  onClearIncident,
  onForceEndTrip,
  onInspectRouteFleet,
}) {
  const [stationsByRoute, setStationsByRoute] = useState({});
  const [showStops, setShowStops] = useState(true);
  const [focusTarget, setFocusTarget] = useState(null);
  const inFlightRef = useRef({});
  const loadedIdsRef = useRef(new Set());

  useEffect(() => {
    let cancelled = false;

    routes.forEach((route) => {
      if (!route?.id || loadedIdsRef.current.has(route.id)) return;

      if (!inFlightRef.current[route.id]) {
        inFlightRef.current[route.id] = fetchRouteGeometryData(
          route.id,
          route.route_code
        ).finally(() => {
          delete inFlightRef.current[route.id];
        });
      }

      inFlightRef.current[route.id]
        .then((geom) => {
          if (cancelled || !geom) return;
          loadedIdsRef.current.add(route.id);
          setStationsByRoute((prev) => ({
            ...prev,
            [route.id]: geom,
          }));
        })
        .catch(() => {
          // Will retry on next refresh if needed
        });
    });

    return () => {
      cancelled = true;
    };
  }, [routes]);

  const filteredTrips = useMemo(() => {
    if (selectedRoute === 'ALL') return activeTrips;
    return activeTrips.filter((t) => t.routes?.route_code === selectedRoute);
  }, [activeTrips, selectedRoute]);

  const selectedRouteObj = useMemo(
    () => routes.find((r) => r.route_code === selectedRoute) || null,
    [routes, selectedRoute]
  );

  const selectedRouteGeom = selectedRouteObj
    ? stationsByRoute[selectedRouteObj.id]
    : null;

  const fitPoints = useMemo(() => {
    if (!selectedRouteObj) return null;
    if (selectedRouteGeom?.roadGeometry?.length >= 2) {
      return selectedRouteGeom.roadGeometry;
    }
    if (selectedRouteGeom?.stations?.length >= 2) {
      return selectedRouteGeom.stations.map((s) => [s.lat, s.lng]);
    }
    return null;
  }, [selectedRouteGeom, selectedRouteObj]);

  const selectedRouteBusCount = selectedRouteObj
    ? buses.filter((b) => b.route_id === selectedRouteObj.id).length
    : buses.length;

  return (
    <div className="flex flex-col gap-4">
      {/* Route Filter Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => {
              onSelectRoute('ALL');
              setFocusTarget({ lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1], zoom: 11, ts: Date.now() });
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              selectedRoute === 'ALL'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Routes ({routes.length})
          </button>

          {routes.map((route) => {
            const active = selectedRoute === route.route_code;
            const liveCount = activeTrips.filter((t) => t.route_id === route.id).length;
            const routeColor = getRouteColor(route.route_code);
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => onSelectRoute(route.route_code)}
                style={active ? { backgroundColor: routeColor } : undefined}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 border transition ${
                  active
                    ? 'text-white border-transparent shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {!active && (
                  <span
                    style={{ backgroundColor: routeColor }}
                    className="w-2 h-2 rounded-full shrink-0"
                  />
                )}
                <span>{route.route_code}</span>
                {liveCount > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {liveCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowStops((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
              showStops
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Bus Stops</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setFocusTarget({
                lat: DEFAULT_CENTER[0],
                lng: DEFAULT_CENTER[1],
                zoom: 11,
                ts: Date.now(),
              })
            }
            title="Reset map zoom"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Map + Inspector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden relative h-115 lg:h-152">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={11}
            style={{ height: '100%', width: '100%' }}
          >
            <AdminMapController focusTarget={focusTarget} fitPoints={fitPoints} />
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {Object.entries(stationsByRoute).map(([routeId, routeData]) => {
              if (selectedRoute !== 'ALL' && routeData.routeCode !== selectedRoute) {
                return null;
              }
              const lineColor = getRouteColor(routeData.routeCode);
              return (
                <Fragment key={routeId}>
                  <Polyline
                    positions={routeData.roadGeometry}
                    color={lineColor}
                    weight={selectedRoute === 'ALL' ? 4 : 5}
                    opacity={selectedRoute === 'ALL' ? 0.78 : 0.9}
                  />
                  {showStops &&
                    routeData.stations.map((st) => (
                      <CircleMarker
                        key={st.id}
                        center={[st.lat, st.lng]}
                        radius={selectedRoute === 'ALL' ? 3 : 4.5}
                        pathOptions={{
                          color: lineColor,
                          fillColor: '#ffffff',
                          fillOpacity: 1,
                          weight: 1.8,
                        }}
                      >
                        <Popup>
                          <div className="text-slate-900 text-xs font-bold">
                            [{routeData.routeCode}] {st.sequence_order}. {st.name}
                          </div>
                        </Popup>
                      </CircleMarker>
                    ))}
                </Fragment>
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
                      <div className="text-slate-900 text-xs flex flex-col gap-1.5 min-w-44">
                        <div className="flex items-center gap-1.5">
                          <span
                            style={{
                              backgroundColor: getRouteColor(trip.routes?.route_code),
                            }}
                            className="px-1.5 py-0.5 rounded text-white text-[10px] font-extrabold"
                          >
                            {trip.routes?.route_code || 'BUS'}
                          </span>
                          <strong className="text-sm">
                            {trip.vehicle_identifier}
                          </strong>
                          {trip.is_driver_trip && (
                            <BadgeCheck className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                        </div>

                        <div className="text-[11px] text-slate-600 font-semibold">
                          {BUS_TYPE_LABELS[trip.bus_type] || trip.bus_type} •{' '}
                          {(CROWD_META[trip.crowd_status] || CROWD_META.MODERATE).label}
                        </div>

                        <div className="text-[11px] text-slate-600">
                          →{' '}
                          {trip.direction === 'INBOUND'
                            ? trip.routes?.origin
                            : trip.routes?.destination}
                        </div>

                        <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
                          <span>{trip.current_speed_kmh || 0} km/h</span>
                          <span>{trip.active_commuters_count || 0} riders</span>
                          <span>{formatRelativeTime(trip.last_updated, nowTs)}</span>
                        </div>

                        {trip.incident?.type && (
                          <button
                            type="button"
                            disabled={busyId === trip.id}
                            onClick={() => onClearIncident(trip)}
                            className="w-full py-1 px-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold"
                          >
                            Clear{' '}
                            {trip.incident.type === 'BREAKDOWN'
                              ? 'Breakdown'
                              : 'Traffic'}{' '}
                            Alert
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busyId === trip.id}
                          onClick={() => onForceEndTrip(trip)}
                          className="w-full py-1 px-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold"
                        >
                          Force End Trip
                        </button>
                      </div>
                    </Popup>
                  </Marker>
                )
            )}
          </MapContainer>
        </div>

        {/* Right Side Inspector */}
        <div className="xl:col-span-4 flex flex-col gap-3">
          {selectedRouteObj && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{
                      backgroundColor: getRouteColor(selectedRouteObj.route_code),
                    }}
                    className="px-2.5 py-1 rounded-lg text-white text-xs font-extrabold shrink-0"
                  >
                    {selectedRouteObj.route_code}
                  </span>
                  <div className="text-xs font-extrabold text-slate-900 truncate">
                    {selectedRouteObj.origin} - {selectedRouteObj.destination}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500">
                {selectedRouteGeom?.stations?.length || 0} bus stops •{' '}
                {selectedRouteBusCount} registered bus(es) •{' '}
                {filteredTrips.length} live now
              </div>
              <button
                type="button"
                onClick={() => onInspectRouteFleet(selectedRouteObj.route_code)}
                className="self-start inline-flex items-center gap-1 text-xs font-bold text-slate-800 hover:text-slate-950"
              >
                <span>Open Fleet Registry</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-slate-900">
                Live Buses on Map ({filteredTrips.length})
              </h2>
              <span className="text-[11px] text-slate-400 font-medium">
                Click to locate
              </span>
            </div>

            {filteredTrips.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 text-center text-xs text-slate-500">
                No active live buses on{' '}
                {selectedRoute === 'ALL' ? 'any route' : `Route ${selectedRoute}`}.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-108 overflow-y-auto pr-0.5">
                {filteredTrips.map((trip) => {
                  const crowd = CROWD_META[trip.crowd_status] || CROWD_META.MODERATE;
                  const routeCode = trip.routes?.route_code || 'BUS';
                  return (
                    <div
                      key={trip.id}
                      onClick={() => {
                        if (trip.current_lat && trip.current_lng) {
                          setFocusTarget({
                            lat: trip.current_lat,
                            lng: trip.current_lng,
                            zoom: 15,
                            ts: Date.now(),
                          });
                        }
                      }}
                      className="cursor-pointer rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50/70 hover:bg-slate-50 p-3 flex flex-col gap-2 transition"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            style={{ backgroundColor: getRouteColor(routeCode) }}
                            className="px-1.5 py-0.5 rounded text-white text-[10px] font-extrabold shrink-0"
                          >
                            {routeCode}
                          </span>
                          <span className="text-xs font-extrabold text-slate-900 truncate">
                            {trip.vehicle_identifier}
                          </span>
                          {trip.is_driver_trip && (
                            <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${crowd.badgeClass}`}
                        >
                          {crowd.shortLabel}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate">
                          →{' '}
                          {trip.direction === 'INBOUND'
                            ? trip.routes?.origin
                            : trip.routes?.destination}
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0 font-semibold text-slate-700">
                          <Users className="w-3 h-3" />{' '}
                          {trip.active_commuters_count || 0}
                        </span>
                      </div>

                      <div
                        className="flex items-center justify-between pt-1.5 border-t border-slate-200/70 text-[11px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-slate-500">
                          {trip.current_speed_kmh || 0} km/h •{' '}
                          {formatRelativeTime(trip.last_updated, nowTs)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {trip.incident?.type && (
                            <button
                              type="button"
                              disabled={busyId === trip.id}
                              onClick={() => onClearIncident(trip)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold"
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === trip.id}
                            onClick={() => onForceEndTrip(trip)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold"
                          >
                            <XCircle className="w-3 h-3" />
                            End
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
