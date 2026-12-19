import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  ArrowRight,
  ArrowUpDown,
  Bus,
  Compass,
  Footprints,
  LocateFixed,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { getDistanceMeters } from '../utils/geo';

const MAX_TRANSFER_WALK_METERS = 350;

function normalizeText(value) {
  return String(value || '').trim().toLowerCase();
}

function stationMatches(name, queryNorm) {
  const n = normalizeText(name);
  return Boolean(queryNorm) && (n === queryNorm || n.includes(queryNorm));
}

function matchRank(name, queryNorm) {
  const n = normalizeText(name);
  if (n === queryNorm) return 0;
  if (n.startsWith(queryNorm)) return 1;
  return 2;
}

function countLiveForRoute(trips, routeId, direction) {
  return trips.filter(
    (tr) => tr.route_id === routeId && (tr.direction || 'OUTBOUND') === direction
  ).length;
}

function computeClientRouteFallback({
  routes,
  stationsByRoute,
  trips,
  origin,
  destination,
}) {
  const origNorm = normalizeText(origin);
  const destNorm = normalizeText(destination);
  const direct = [];
  const originLegs = [];
  const destLegs = [];

  for (const route of routes) {
    const stations = [...(stationsByRoute[route.id]?.stations || [])].sort(
      (a, b) => a.sequence_order - b.sequence_order
    );
    if (stations.length < 2) continue;

    const origIdxList = [];
    const destIdxList = [];
    stations.forEach((st, idx) => {
      if (stationMatches(st.name, origNorm)) origIdxList.push(idx);
      if (stationMatches(st.name, destNorm)) destIdxList.push(idx);
    });

    let bestDirect = null;
    for (const oi of origIdxList) {
      for (const di of destIdxList) {
        if (oi === di) continue;
        const stopCount = Math.abs(di - oi);
        const score =
          matchRank(stations[oi].name, origNorm) * 100 +
          matchRank(stations[di].name, destNorm) * 100 +
          stopCount;
        if (!bestDirect || score < bestDirect.score) {
          bestDirect = { oi, di, stopCount, score };
        }
      }
    }

    if (bestDirect) {
      const direction = bestDirect.di > bestDirect.oi ? 'OUTBOUND' : 'INBOUND';
      direct.push({
        type: 'DIRECT',
        route,
        direction,
        towards: direction === 'OUTBOUND' ? route.destination : route.origin,
        originStop: stations[bestDirect.oi],
        destinationStop: stations[bestDirect.di],
        stopCount: bestDirect.stopCount,
        liveBusCount: countLiveForRoute(trips, route.id, direction),
      });
    }

    if (origIdxList.length > 0) {
      origIdxList.sort(
        (a, b) =>
          matchRank(stations[a].name, origNorm) - matchRank(stations[b].name, origNorm)
      );
      originLegs.push({ route, stations, idx: origIdxList[0] });
    }
    if (destIdxList.length > 0) {
      destIdxList.sort(
        (a, b) =>
          matchRank(stations[a].name, destNorm) - matchRank(stations[b].name, destNorm)
      );
      destLegs.push({ route, stations, idx: destIdxList[0] });
    }
  }

  direct.sort((a, b) => b.liveBusCount - a.liveBusCount || a.stopCount - b.stopCount);
  const directIds = new Set(direct.map((d) => d.route.id));
  const transfers = [];

  for (const legA of originLegs) {
    if (directIds.has(legA.route.id)) continue;
    for (const legB of destLegs) {
      if (legA.route.id === legB.route.id || directIds.has(legB.route.id)) continue;
      let best = null;

      for (let i = 0; i < legA.stations.length; i++) {
        if (i === legA.idx) continue;
        const stA = legA.stations[i];
        for (let j = 0; j < legB.stations.length; j++) {
          if (j === legB.idx) continue;
          const stB = legB.stations[j];
          const exactName = normalizeText(stA.name) === normalizeText(stB.name);
          let walkMeters = 0;
          if (!exactName) {
            if (
              !Number.isFinite(stA.lat) ||
              !Number.isFinite(stA.lng) ||
              !Number.isFinite(stB.lat) ||
              !Number.isFinite(stB.lng)
            ) {
              continue;
            }
            walkMeters = Math.round(getDistanceMeters(stA.lat, stA.lng, stB.lat, stB.lng));
            if (walkMeters > MAX_TRANSFER_WALK_METERS) continue;
          }
          const totalStops = Math.abs(i - legA.idx) + Math.abs(legB.idx - j);
          const score = totalStops + Math.round(walkMeters / 80);
          if (!best || score < best.score) {
            best = { i, j, stA, stB, totalStops, walkMeters, score };
          }
        }
      }

      if (best) {
        const dirA = best.i > legA.idx ? 'OUTBOUND' : 'INBOUND';
        const dirB = legB.idx > best.j ? 'OUTBOUND' : 'INBOUND';
        const liveA = countLiveForRoute(trips, legA.route.id, dirA);
        const liveB = countLiveForRoute(trips, legB.route.id, dirB);
        transfers.push({
          type: 'TRANSFER',
          totalStops: best.totalStops,
          walkMeters: best.walkMeters,
          totalLiveBuses: liveA + liveB,
          score: best.score,
          legs: [
            {
              route: legA.route,
              direction: dirA,
              towards: dirA === 'OUTBOUND' ? legA.route.destination : legA.route.origin,
              originStop: legA.stations[legA.idx],
              destinationStop: best.stA,
              stopCount: Math.abs(best.i - legA.idx),
              liveBusCount: liveA,
            },
            {
              route: legB.route,
              direction: dirB,
              towards: dirB === 'OUTBOUND' ? legB.route.destination : legB.route.origin,
              originStop: best.stB,
              destinationStop: legB.stations[legB.idx],
              stopCount: Math.abs(legB.idx - best.j),
              liveBusCount: liveB,
            },
          ],
        });
      }
    }
  }

  transfers.sort((a, b) => b.totalLiveBuses - a.totalLiveBuses || a.score - b.score);
  return { origin, destination, direct, transfers: transfers.slice(0, 4) };
}

function StopAutocompleteInput({
  label,
  placeholder,
  value,
  onChange,
  groupedStops,
  routeColors,
  onRightAction,
  rightActionContent,
  rightActionDisabled = false,
  rightActionTitle = '',
  noMatchText,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return groupedStops.slice(0, 35);
    return groupedStops
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.routeCodes.some((c) => c.toLowerCase().includes(q))
      )
      .slice(0, 35);
  }, [groupedStops, value]);

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
          {label}
        </label>
        {onRightAction && (
          <button
            type="button"
            onClick={onRightAction}
            disabled={rightActionDisabled}
            title={rightActionTitle}
            className="text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-lg inline-flex items-center gap-1 transition disabled:opacity-50"
          >
            {rightActionContent}
          </button>
        )}
      </div>

      <div className="relative flex items-center">
        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
              inputRef.current?.blur();
            } else if (e.key === 'Enter' && matches.length > 0 && value.trim()) {
              e.preventDefault();
              onChange(matches[0].name);
              setIsOpen(false);
            }
          }}
          placeholder={placeholder}
          className="w-full min-h-[42px] bg-slate-50 text-slate-900 text-base lg:text-xs font-semibold rounded-xl pl-9 pr-8 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400 focus:bg-white placeholder:text-slate-400 placeholder:font-medium"
        />
        {value && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={() => {
              onChange('');
              setIsOpen(true);
              inputRef.current?.focus();
            }}
            className="absolute right-2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 z-[750] bg-white rounded-2xl border border-slate-200 shadow-xl max-h-52 overflow-y-auto divide-y divide-slate-100">
          {matches.length === 0 ? (
            <div className="px-3 py-3 text-center text-xs text-slate-500">
              {noMatchText}
            </div>
          ) : (
            matches.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onChange(item.name);
                  setIsOpen(false);
                }}
                className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 active:bg-slate-100 transition"
              >
                <span className="text-xs font-semibold text-slate-800 truncate">
                  {item.name}
                </span>
                <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                  {item.routeCodes.slice(0, 4).map((code) => (
                    <span
                      key={code}
                      style={{
                        backgroundColor: routeColors[code] || routeColors.default,
                      }}
                      className="text-[10px] font-extrabold px-1.5 py-0.5 rounded text-white"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function RouteFinderPanel({
  routes = [],
  trips = [],
  allStations = [],
  stationsByRoute = {},
  routeColors,
  onSelectFoundRoute,
  t,
}) {
  const [originInput, setOriginInput] = useState('');
  const [destInput, setDestInput] = useState('');
  const [locatingOrigin, setLocatingOrigin] = useState(false);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [results, setResults] = useState(null);

  // Deduplicate stops by lowercase name while preserving all route badges serving that stop
  const groupedStops = useMemo(() => {
    const map = new Map();
    for (const st of allStations) {
      const key = String(st.name || '').trim().toLowerCase();
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: st.name,
          routeCodes: [],
        });
      }
      const code = st.routes?.route_code;
      const entry = map.get(key);
      if (code && !entry.routeCodes.includes(code)) {
        entry.routeCodes.push(code);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allStations]);

  const handleUseNearestOrigin = () => {
    if (!('geolocation' in navigator)) return;
    setLocatingOrigin(true);
    setErrorMsg('');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingOrigin(false);
        const { latitude, longitude } = pos.coords;
        let closestName = '';
        let minDistance = Infinity;

        Object.values(stationsByRoute).forEach((routeData) => {
          (routeData?.stations || []).forEach((st) => {
            const dist = getDistanceMeters(latitude, longitude, st.lat, st.lng);
            if (dist < minDistance) {
              minDistance = dist;
              closestName = st.name;
            }
          });
        });

        if (closestName) {
          setOriginInput(closestName);
        }
      },
      (err) => {
        setLocatingOrigin(false);
        setErrorMsg(err.message);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSwapStops = () => {
    setOriginInput(destInput);
    setDestInput(originInput);
    setResults(null);
    setErrorMsg('');
  };

  const runRouteSearch = async (e) => {
    if (e) e.preventDefault();
    const o = originInput.trim();
    const d = destInput.trim();
    setErrorMsg('');

    if (!o || !d) {
      setErrorMsg(t.finderBothRequired);
      return;
    }
    if (o.toLowerCase() === d.toLowerCase()) {
      setErrorMsg(t.finderSameStopError);
      return;
    }

    setSearching(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/api/routes/find`, {
        params: { origin: o, destination: d },
      });
      setResults(res.data);
    } catch {
      // Fallback to loaded route geometry/stations if backend endpoint is unavailable
      setResults(
        computeClientRouteFallback({
          routes,
          stationsByRoute,
          trips,
          origin: o,
          destination: d,
        })
      );
    } finally {
      setSearching(false);
    }
  };

  const handleOpenLegOnMap = (leg) => {
    onSelectFoundRoute?.({
      routeCode: leg.route.route_code,
      direction: leg.direction,
      stopName: leg.originStop.name,
      stationObj: {
        ...leg.originStop,
        route_id: leg.route.id,
      },
    });
  };

  const hasAnyResults =
    results && (results.direct?.length > 0 || results.transfers?.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={runRouteSearch}
        className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3"
      >
        <div>
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
            <Compass className="w-4 h-4 text-slate-800" />
            <span>{t.finderTitle}</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
            {t.finderSubtitle}
          </p>
        </div>

        <StopAutocompleteInput
          label={t.finderOriginLabel}
          placeholder={t.finderOriginPlaceholder}
          value={originInput}
          onChange={setOriginInput}
          groupedStops={groupedStops}
          routeColors={routeColors}
          noMatchText={t.noMatchingStops}
          onRightAction={handleUseNearestOrigin}
          rightActionDisabled={locatingOrigin}
          rightActionTitle={t.nearestStop}
          rightActionContent={
            <>
              <LocateFixed className={`w-3.5 h-3.5 ${locatingOrigin ? 'animate-spin' : ''}`} />
              <span>{locatingOrigin ? t.locating : t.finderUseGps}</span>
            </>
          }
        />

        <div className="flex items-center justify-center -my-1">
          <button
            type="button"
            onClick={handleSwapStops}
            title={t.finderSwap}
            className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 transition"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>

        <StopAutocompleteInput
          label={t.finderDestLabel}
          placeholder={t.finderDestPlaceholder}
          value={destInput}
          onChange={setDestInput}
          groupedStops={groupedStops}
          routeColors={routeColors}
          noMatchText={t.noMatchingStops}
        />

        <button
          type="submit"
          disabled={searching}
          className="w-full min-h-11 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-3 px-4 flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition disabled:opacity-60"
        >
          <Search className="w-4 h-4" />
          <span>{searching ? t.finderSearching : t.finderSearchCta}</span>
        </button>
      </form>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs font-medium px-3 py-2.5 rounded-xl">
          {errorMsg}
        </div>
      )}

      {results && !hasAnyResults && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-xs text-slate-500">
          {t.finderNoResults}
        </div>
      )}

      {results?.direct?.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wide px-1">
            {t.finderDirectTitle} ({results.direct.length})
          </div>
          {results.direct.map((item) => {
            const color = routeColors[item.route.route_code] || routeColors.default;
            return (
              <div
                key={`${item.route.id}-${item.direction}`}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ backgroundColor: color }}
                      className="px-2.5 py-1 rounded-lg text-white text-xs font-extrabold shrink-0"
                    >
                      {item.route.route_code}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 truncate">
                        {t.towards(item.towards)}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {item.originStop.name} → {item.destinationStop.name}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      item.liveBusCount > 0
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {item.liveBusCount > 0
                      ? t.finderLiveCount(item.liveBusCount)
                      : t.finderNoLive}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <span className="font-semibold text-slate-600">
                    {t.finderStopsCount(item.stopCount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenLegOnMap(item)}
                    className="inline-flex items-center gap-1 font-bold text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg transition"
                  >
                    <span>{t.finderViewOnMap}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {results?.transfers?.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wide px-1">
            {t.finderTransferTitle} ({results.transfers.length})
          </div>
          {results.transfers.map((plan, idx) => {
            const [leg1, leg2] = plan.legs;
            const color1 = routeColors[leg1.route.route_code] || routeColors.default;
            const color2 = routeColors[leg2.route.route_code] || routeColors.default;
            return (
              <div
                key={`${leg1.route.id}-${leg2.route.id}-${idx}`}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 flex flex-col gap-2.5"
              >
                {/* Leg 1 */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ backgroundColor: color1 }}
                      className="px-2 py-0.5 rounded-md text-white text-[11px] font-extrabold shrink-0"
                    >
                      {leg1.route.route_code}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {leg1.originStop.name} → {leg1.destinationStop.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {t.towards(leg1.towards)} · {t.finderStopsCount(leg1.stopCount)}
                        {leg1.liveBusCount > 0 ? ` · ${t.finderLiveCount(leg1.liveBusCount)}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenLegOnMap(leg1)}
                    className="text-[11px] font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-lg transition shrink-0"
                  >
                    {t.finderCheckLeg}
                  </button>
                </div>

                {/* Interchange Banner */}
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200/80 px-2.5 py-1 rounded-lg">
                  <Footprints className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                  <span>{t.finderWalkMeters(plan.walkMeters)}</span>
                </div>

                {/* Leg 2 */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ backgroundColor: color2 }}
                      className="px-2 py-0.5 rounded-md text-white text-[11px] font-extrabold shrink-0"
                    >
                      {leg2.route.route_code}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {leg2.originStop.name} → {leg2.destinationStop.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {t.towards(leg2.towards)} · {t.finderStopsCount(leg2.stopCount)}
                        {leg2.liveBusCount > 0 ? ` · ${t.finderLiveCount(leg2.liveBusCount)}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenLegOnMap(leg2)}
                    className="text-[11px] font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-lg transition shrink-0"
                  >
                    {t.finderCheckLeg}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[10px] text-slate-500 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Bus className="w-3 h-3" /> {t.finderStopsCount(plan.totalStops)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
