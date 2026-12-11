const fs = require('fs');
const os = require('os');
const path = require('path');
const geolib = require('geolib');
const supabase = require('../config/supabase');

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const OSM_CACHE_PATH = path.join(os.tmpdir(), 'lankatransit_osm_stops_cache.json');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MAX_DISTANCE_FROM_ROAD_METERS = 75;
const DEDUPE_RADIUS_METERS = 220;
const SAME_NAME_DEDUPE_METERS = 1200;
const SIMILAR_NAME_DEDUPE_METERS = 500;

function isLowQualityStopName(name) {
  const s = String(name || '').trim();
  if (s.length < 3) return true;
  if (/^bus\s*stop$/i.test(s)) return true;
  if (/^buss?es?\s+to\s+/i.test(s)) return true;
  if (/^[\d,\s/-]+(\s*bus[\s-]*stop)?$/i.test(s)) return true;
  if (/^\d{2,3}\s+[a-z]/i.test(s)) return true; // e.g. "170 Athurugiriya, 190 Meegoda..."
  if (/route\s*\d+|#187|airport/i.test(s)) return true;
  return false;
}

function isSimilarName(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  // Simple edit-distance <= 2 for spelling variants (Dematagoda/Demetagoda, Rawathawatta/Rawatawatta)
  if (Math.abs(a.length - b.length) > 2 || Math.min(a.length, b.length) < 5) return false;
  let diffs = 0;
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    if (a[i] !== b[i]) diffs++;
    if (diffs > 2) return false;
  }
  return true;
}

function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(bus\s*stop|bus\s*halt|halt|stand|junction)\b/g, '')
    .replace(/[^a-z0-9\u0D80-\u0DFF]+/g, ' ')
    .trim();
}

function pickOsmStopName(tags = {}) {
  const candidates = [
    tags['name:en'],
    tags.name,
    tags['name:si'],
    tags.alt_name,
    tags.loc_name,
  ];
  for (const c of candidates) {
    if (c && typeof c === 'string' && c.trim().length >= 2) {
      return c.trim();
    }
  }
  return null;
}

async function fetchOsrmPolyline(stations) {
  if (stations.length < 2) {
    return stations.map((s) => [s.lng, s.lat]);
  }
  const coordsString = stations.map((s) => `${s.lng},${s.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsString}?overview=full&geometries=geojson`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'LankaTransit-Live/1.0' },
  });
  if (!res.ok) {
    throw new Error(`OSRM HTTP ${res.status}`);
  }
  const json = await res.json();
  const coords = json.routes?.[0]?.geometry?.coordinates;
  if (!coords || coords.length < 2) {
    return stations.map((s) => [s.lng, s.lat]);
  }
  return coords;
}

function mergeBoundingBoxes(polylines, padDeg = 0.008) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const poly of polylines) {
    for (const [lng, lat] of poly) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }
  }

  return {
    south: minLat - padDeg,
    west: minLng - padDeg,
    north: maxLat + padDeg,
    east: maxLng + padDeg,
  };
}

async function queryOverpassStops(bbox) {
  if (fs.existsSync(OSM_CACHE_PATH)) {
    try {
      const cached = JSON.parse(fs.readFileSync(OSM_CACHE_PATH, 'utf8'));
      if (Array.isArray(cached) && cached.length > 0) {
        console.log(`📦 Using cached ${cached.length} OSM stops from ${OSM_CACHE_PATH}`);
        return cached;
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  const query = `[out:json][timeout:30];(node["highway"="bus_stop"](${bbox.south},${bbox.west},${bbox.north},${bbox.east});node["amenity"="bus_station"](${bbox.south},${bbox.west},${bbox.north},${bbox.east}););out body;`;

  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'User-Agent': 'LankaTransit-Live/1.0',
            Accept: 'application/json',
          },
          body: `data=${encodeURIComponent(query)}`,
        });
        if (!res.ok) {
          lastErr = new Error(`Overpass ${endpoint} returned HTTP ${res.status}`);
          console.warn(`⚠️ Attempt ${attempt}: ${lastErr.message}`);
          continue;
        }
        const data = await res.json();
        const elements = data.elements || [];
        console.log(`🌍 Overpass (${endpoint}) returned ${elements.length} bus stop nodes.`);
        if (elements.length > 0) {
          fs.writeFileSync(OSM_CACHE_PATH, JSON.stringify(elements));
          return elements;
        }
      } catch (err) {
        lastErr = err;
        console.warn(`⚠️ Attempt ${attempt} (${endpoint}): ${err.message}`);
      }
    }
    if (attempt < 3) {
      await sleep(3000 * attempt);
    }
  }
  throw lastErr || new Error('All Overpass endpoints returned 0 stops');
}

function projectOntoPolyline(lat, lng, polyline) {
  const cosLat = Math.cos((6.9 * Math.PI) / 180);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * cosLat;

  const px = lng * metersPerDegLng;
  const py = lat * metersPerDegLat;

  let bestDistSq = Infinity;
  let bestAlong = 0;
  let cumulative = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const [lng1, lat1] = polyline[i];
    const [lng2, lat2] = polyline[i + 1];

    const ax = lng1 * metersPerDegLng;
    const ay = lat1 * metersPerDegLat;
    const bx = lng2 * metersPerDegLng;
    const by = lat2 * metersPerDegLat;

    const abx = bx - ax;
    const aby = by - ay;
    const segLenSq = abx * abx + aby * aby;
    const segLen = Math.sqrt(segLenSq);

    let t = 0;
    if (segLenSq > 0) {
      t = ((px - ax) * abx + (py - ay) * aby) / segLenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const projX = ax + t * abx;
    const projY = ay + t * aby;
    const dx = px - projX;
    const dy = py - projY;
    const distSq = dx * dx + dy * dy;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestAlong = cumulative + t * segLen;
    }

    cumulative += segLen;
  }

  return {
    distMeters: Math.sqrt(bestDistSq),
    alongMeters: bestAlong,
  };
}

function mergeAndDeduplicateStops(backboneStations, osmElements, polyline) {
  const candidates = [];

  for (const st of backboneStations) {
    const { alongMeters } = projectOntoPolyline(st.lat, st.lng, polyline);
    candidates.push({
      name: st.name,
      lat: st.lat,
      lng: st.lng,
      alongMeters,
      isCurated: true,
    });
  }

  for (const el of osmElements) {
    const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const lng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;

    const name = pickOsmStopName(el.tags);
    if (!name || isLowQualityStopName(name)) continue;

    const { distMeters, alongMeters } = projectOntoPolyline(lat, lng, polyline);
    if (distMeters <= MAX_DISTANCE_FROM_ROAD_METERS) {
      candidates.push({
        name,
        lat,
        lng,
        alongMeters,
        isCurated: false,
      });
    }
  }

  candidates.sort((a, b) => a.alongMeters - b.alongMeters);

  const finalStops = [];
  for (const item of candidates) {
    const itemNorm = normalizeName(item.name);
    let duplicateIdx = -1;

    for (let i = 0; i < finalStops.length; i++) {
      const existing = finalStops[i];
      const dist = geolib.getDistance(
        { latitude: item.lat, longitude: item.lng },
        { latitude: existing.lat, longitude: existing.lng }
      );

      const existingNorm = normalizeName(existing.name);
      const sameNormalizedName = itemNorm && itemNorm === existingNorm;
      const similarNearName = isSimilarName(itemNorm, existingNorm);

      if (
        dist <= DEDUPE_RADIUS_METERS ||
        (sameNormalizedName && dist <= SAME_NAME_DEDUPE_METERS) ||
        (similarNearName && dist <= SIMILAR_NAME_DEDUPE_METERS)
      ) {
        duplicateIdx = i;
        break;
      }
    }

    if (duplicateIdx === -1) {
      finalStops.push(item);
    } else if (item.isCurated && !finalStops[duplicateIdx].isCurated) {
      finalStops[duplicateIdx] = item;
    }
  }

  return finalStops;
}

async function run() {
  const applyChanges = process.argv.includes('--apply');
  const routeArg = process.argv.find((a) => a.startsWith('--route='));
  const targetRouteCode = routeArg ? routeArg.split('=')[1] : null;
  console.log(
    applyChanges
      ? '🚀 Running OSM Bus Stop Importer in APPLY mode (will update Supabase)...'
      : '👀 Running OSM Bus Stop Importer in DRY-RUN mode (pass --apply to write to DB)...'
  );

  let routesQuery = supabase
    .from('routes')
    .select('id, route_code, name')
    .order('route_code', { ascending: true });

  if (targetRouteCode) {
    routesQuery = routesQuery.eq('route_code', targetRouteCode);
  }

  const { data: routes, error: routesErr } = await routesQuery;

  if (routesErr) throw new Error(routesErr.message);

  const routePayloads = [];
  for (const route of routes || []) {
    const { data: existingStations, error: stErr } = await supabase.rpc(
      'get_route_stations',
      { p_route_id: route.id }
    );
    if (stErr || !existingStations || existingStations.length < 2) {
      console.log(`⚠️ Skipping route ${route.route_code}: insufficient backbone stations.`);
      continue;
    }
    const polyline = await fetchOsrmPolyline(existingStations);
    routePayloads.push({ route, existingStations, polyline });
  }

  const regionalBbox = mergeBoundingBoxes(routePayloads.map((p) => p.polyline));
  const osmElements = await queryOverpassStops(regionalBbox);

  for (const { route, existingStations, polyline } of routePayloads) {
    const mergedStops = mergeAndDeduplicateStops(
      existingStations,
      osmElements,
      polyline
    );

    console.log(
      `\nRoute ${route.route_code} (${route.name}): ${existingStations.length} existing -> ${mergedStops.length} merged stops`
    );
    console.log(
      '  Stops:',
      mergedStops.map((s, idx) => `${idx + 1}.${s.name}`).join(' | ')
    );

    if (applyChanges && mergedStops.length > existingStations.length) {
      const { error: delErr } = await supabase
        .from('stations')
        .delete()
        .eq('route_id', route.id);

      if (delErr) {
        throw new Error(`Delete stations failed for ${route.route_code}: ${delErr.message}`);
      }

      const rows = mergedStops.map((st, idx) => ({
        route_id: route.id,
        name: st.name,
        sequence_order: idx + 1,
        location: `SRID=4326;POINT(${st.lng} ${st.lat})`,
      }));

      const { error: insErr } = await supabase.from('stations').insert(rows);
      if (insErr) {
        throw new Error(`Insert stations failed for ${route.route_code}: ${insErr.message}`);
      }
      console.log(`  ✅ Updated ${rows.length} stations in Supabase for Route ${route.route_code}.`);
    }
  }

  console.log('\nFinished!');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Importer error:', err.message);
    process.exit(1);
  });
