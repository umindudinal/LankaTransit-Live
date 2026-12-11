const fs = require('fs');
const os = require('os');
const path = require('path');
const supabase = require('../config/supabase');

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const OSM_FULL_CACHE = path.join(os.tmpdir(), 'lankatransit_osm_full_colombo_v2.json');

// Bounding box covering Kiribathgoda (N) -> Panadura/Horana (S), Galle Rd (W) -> Meegoda (E)
const REGION_BBOX = {
  south: 6.69,
  west: 79.82,
  north: 6.995,
  east: 80.08,
};

const ROUTE_DEFINITIONS = [
  {
    route_code: '138',
    name: 'Homagama - Pettah (High-Level Rd)',
    origin: 'Homagama',
    destination: 'Pettah',
    anchors: [
      [6.844, 80.0024], // Homagama
      [6.8382, 79.9588], // Kottawa
      [6.848, 79.9265], // Maharagama
      [6.8685, 79.8895], // Nugegoda
      [6.8974, 79.8599], // Thummulla
      [6.9158, 79.8632], // Town Hall
      [6.9344, 79.8546], // Pettah
    ],
    stops: [
      'Homagama',
      'Makumbura',
      'Kottawa',
      'Mahalwarawa',
      'Moraketiya',
      'Pannipitiya',
      'Maharagama',
      'Nawinna',
      'Delkanda',
      'Nugegoda',
      'Kirulapone',
      'Havelock Town',
      'Thimbirigasyaya',
      'Thummulla',
      'Public Library',
      'Town Hall',
      'Ibbanwala Junction',
      'Kompanna Veediya',
      'Lake House',
      'Fort',
      'Pettah',
    ],
  },
  {
    route_code: '280',
    name: 'Hathamuna - Maharagama (Diyagama Rd)',
    origin: 'Opposite Hathamuna',
    destination: 'Wattegedara Junction',
    anchors: [
      [6.8164, 79.9825], // Opposite Hathamuna
      [6.8290, 79.9760], // Dolekade
      [6.8291, 79.9656], // Mattegoda Junction
      [6.8382, 79.9588], // Kottawa
      [6.8462, 79.9448], // Pannipitiya
      [6.8480, 79.9265], // Maharagama
      [6.8548, 79.9145], // Wattegedara Junction
    ],
    stops: [
      'Opposite Hathamuna',
      'Hathamuna',
      'Brahmanagama',
      'Opposite Co-operative Shop',
      'Nambuluwa',
      'Near Kande Purana Viharaya',
      'Dolekade',
      'Hiripitiya',
      'Mambulgoda',
      'Mattegoda Junction',
      'Pinhena Junction',
      'Kottawa Town',
      'Kottawa Bus Stand',
      'Kottawa',
      'Mahalwarawa',
      'Moraketiya',
      'Pannipitiya',
      'Maharagama Town',
      'Ananda Maithree Mawatha',
      'Opposite Dharmasoka Primary',
      'Opposite NIE',
      'Maharagama',
      'Wattegedara Junction',
    ],
  },
  {
    route_code: '100',
    name: 'Panadura - Pettah (Galle Rd)',
    origin: 'Panadura',
    destination: 'Pettah',
    anchors: [
      [6.7132, 79.9026], // Panadura
      [6.773, 79.8815], // Moratuwa
      [6.816, 79.882], // Ratmalana
      [6.8332, 79.8674], // Mount Lavinia
      [6.8518, 79.8659], // Dehiwala
      [6.8744, 79.8614], // Wellawatta
      [6.8933, 79.8556], // Bambalapitiya
      [6.9102, 79.8501], // Kollupitiya
      [6.9266, 79.8435], // Galle Face
      [6.9344, 79.8546], // Pettah
    ],
    stops: [
      'Express Bus Stop – Pattiya',
      'Express Bus Stop – Bazaar',
      'Bus Stop near Bazaar',
      'Bus Stop near Bazaar',
      'Town Hall – Pattiya North',
      'Mahanama Road',
      'Keselwatta Bus Stop',
      'Paratta Junction',
      'Gorakana',
      'Bus Stop near Moratuwella South',
      'Moratuwa Police – To Panadura',
      'Moratuwa Police – To Colombo',
      'Moratuwa – To Panadura',
      'Moratuwa',
      'Moratuwa Clock Tower – To Panadura',
      'Moratuwa Clock Tower – To Colombo',
      'Kurusa Junction Bus Stop',
      'Mendis Lane',
      'Mendis Lane Halt',
      'Prince of Wales College, Moratuwa',
      'Rawathawatta',
      'Bus Stop near Laksapatiya',
      'Bus Stop near Laksapatiya',
      'Bus Stop near Laksapatiya',
      'Mallika Bakery Halt',
      'German Tech Halt',
      'Soysa Flat Halt',
      'Golumadama Halt',
      'Golumadama Sathosa',
      'Belek Kade',
      'Vijitha Film Hall Halt',
      'Maliban Junction',
      'Dharmarama Temple Road Halt',
      'Mount Lavinia Police Station Halt',
      'Cargills Food City, Ratmalana',
      'Templers Road',
      'Bus Stop near Wathumulla',
      'Mount Lavinia Bus Stand',
      'Mount Lavinia',
      'Mount Lavinia Magistrate Court',
      'Hotel Road Halt',
      'Bus Stop near Kawdana West',
      'Bus Stop near Jayathilaka',
      'Dehiwala Junction',
      'Waidya Road Halt',
      'William Junction',
      'William Junction – Wellawatta',
      'Roxi Film Hall Halt',
      'Nithyakalyani Jewellery Bus Stop',
      'Wellawatte Arpico Halt',
      'Mangala Halt',
      'Little Asia Bus Stop',
      'Wellawatte Market',
      'Savoy Film Hall Halt',
      'Savoy Bus Stop',
      "St. Peter's College Halt",
      'Bambalapitiya Flats Halt',
      'Bambalapitiya Milagiriya Halt',
      'Bambalapitiya Junction',
      'Bambalapitiya Cargills Bank Halt',
      'Kollupitiya Marino Mall Halt',
      'Kollupitiya Vogue Jewellers Halt',
      'Kollupitiya ACBT Halt',
      'Kollupitiya Junction Halt',
      'Bus Stop near Wekanda',
      'Kollupitiya Crescat Halt',
      'Galle Face Halt 1',
      'Galle Face Halt 2',
      "President's Office Halt",
      "President's Office Halt",
      'Galadari Hotel Halt',
      'Pettah SLT Halt',
      'Bus Stop near L.B. Gate',
      'Route 187 Airport Halt',
      'Fort Bus Stop',
      'Colombo Central Bus Stand',
      'Colombo Central Bus Stand',
    ],
  },
  {
    route_code: '120',
    name: 'Horana - Pettah (B84)',
    origin: 'Horana',
    destination: 'Pettah',
    anchors: [
      [6.7158, 80.0628], // Horana
      [6.7625, 80.0145], // Gonapola
      [6.7825, 79.9925], // Kahathuduwa
      [6.8015, 79.9225], // Piliyandala
      [6.8415, 79.9022], // Boralesgamuwa
      [6.8665, 79.8855], // Kohuwala
      [6.8965, 79.8595], // Thummulla
      [6.9158, 79.8632], // Town Hall
      [6.9348, 79.8562], // Pettah
    ],
    stops: [
      'Horana',
      'Pokunuwita',
      'Kumbuka',
      'Gonapola',
      'Koralaima',
      'Kahathuduwa',
      'Polgasowita',
      'Kesbewa',
      'Piliyandala',
      'Bokundara',
      'Katuwawala',
      'Boralesgamuwa',
      'Raththanapitiya',
      'Pepiliyana',
      'Kohuwala',
      'Dutugemunu Street',
      'Pamankada',
      'Police Park',
      'Havelock Town',
      'Thimbirigasyaya Junction',
      'Thummulla',
      'Kumaratunga Munidasa Road',
      'Cambridge Place',
      'Public Library',
      'Dharmapala Mawatha',
      'Town Hall',
      'Ibbanwala Junction',
      'T.B. Jayah Road (Darley Road)',
      'Gamani Hall Junction',
      'D.R. Wijewardena Mawatha',
      'Lake House',
      'Fort',
      'Pettah',
    ],
  },
  {
    route_code: '154',
    name: 'Kiribathgoda - Angulana',
    origin: 'Kiribathgoda',
    destination: 'Angulana',
    anchors: [
      [6.9781, 79.9274], // Kiribathgoda
      [6.9685, 79.8836], // Peliyagoda
      [6.9451, 79.8815], // Orugodawatta
      [6.9354, 79.8806], // Dematagoda
      [6.9177, 79.8742], // Borella
      [6.8974, 79.8599], // Thummulla
      [6.8933, 79.8556], // Bambalapitiya
      [6.8518, 79.8659], // Dehiwala
      [6.8332, 79.8674], // Mount Lavinia
      [6.816, 79.882], // Ratmalana
      [6.7993, 79.872], // Angulana
    ],
    stops: [
      'Kiribathgoda',
      'Kelani Campus',
      'Dalugama',
      'Himbutuwelgoda',
      'Pattiya Junction',
      'Sedawatta',
      'Kelaniya Bus Depot',
      'Wadulla',
      'Grandpass',
      'Maligawatta',
      'Dematagoda',
      'Borella',
      'YMBA',
      'D. S. Senanayake College',
      'Wijerama',
      'BMICH',
      'Torrington',
      'Jawatta',
      'Thummulla',
      'Milagiriya',
      'Bambalapitiya Junction',
      'Vishaka Vidyalaya',
      'House of Fashion',
      'Hindu College',
      "St. Peter's College",
      'Savoy',
      'Wellawatte Market',
      'Little Asia',
      'Mangala Halt',
      'Nithyakalyani Jewellery',
      'William Junction',
      'Roxi Film Hall',
      'Wellawatte',
      'Dehiwala',
      'Mount Lavinia',
      'Ratmalana',
      'Ratmalana Airport',
      'Golumadama Junction',
      'Soysapura',
      'Angulana',
    ],
  },
  {
    route_code: '174',
    name: 'Kottawa - Borella (Thalawathugoda Rd)',
    origin: 'Kottawa',
    destination: 'Borella',
    anchors: [
      [6.8382, 79.9588], // Kottawa
      [6.85, 79.95], // Pannipitiya
      [6.8763, 79.9354], // Thalawathugoda
      [6.8932, 79.9377], // Pelawatta
      [6.898, 79.9223], // Battaramulla
      [6.9174, 79.8896], // Rajagiriya
      [6.9177, 79.8742], // Borella
    ],
    stops: [
      'Kottawa',
      'Pannipitiya',
      'Polwatta',
      'Thalawathugoda',
      'Wickramasinghepura Junction',
      'Pelawatta',
      'Battaramulla',
      'Welikada',
      'Rajagiriya',
      'Cotta Road',
      'Ayurveda Junction',
      'Borella',
    ],
  },
  {
    route_code: '177',
    name: 'Kaduwela - Kollupitiya (New Kandy Rd)',
    origin: 'Kaduwela',
    destination: 'Kollupitiya (Station Road)',
    anchors: [
      [6.9275, 79.9808], // Kaduwela
      [6.9061, 79.9696], // Malabe
      [6.9082, 79.9301], // Koswatta
      [6.898, 79.9223], // Battaramulla
      [6.9174, 79.8896], // Rajagiriya
      [6.9177, 79.8742], // Borella
      [6.9102, 79.8501], // Kollupitiya
    ],
    stops: [
      'Kaduwela',
      'Kothalawala',
      'Pattiyawatte',
      'Seevali Mawatha',
      'Gamunupura',
      'Welivita',
      'Pittugala',
      'Sudarshana Mawatha',
      'Weva Para',
      'CINEC Campus',
      'Susilarama',
      'Godallawatta',
      'Malabe Junction',
      'Thalangama North',
      'Thalahena',
      'Koswatta',
      'Battaramulla',
      'Pelawatta',
      'Sethsiripaya',
      'Diyatha Uyana',
      'Rajamalwatta',
      'Welikada',
      'Rajagiriya',
      'Ayurveda Junction',
      'Castle Street',
      'Devi Balika Junction',
      'Senanayake Junction (Borella)',
      'Horton Place',
      'Nelum Pokuna',
      'Liberty Junction',
      'Kollupitiya (Station Road)',
    ],
  },
  {
    route_code: '190',
    name: 'Meegoda - Pettah (Malabe Rd)',
    origin: 'Meegoda',
    destination: 'Pettah',
    anchors: [
      [6.8479, 80.0484], // Meegoda
      [6.841, 80.015], // Godagama
      [6.8735, 79.9985], // Athurugiriya
      [6.9061, 79.9696], // Malabe
      [6.898, 79.9223], // Battaramulla
      [6.9174, 79.8896], // Rajagiriya
      [6.9177, 79.8742], // Borella
      [6.9158, 79.8632], // Town Hall
      [6.9344, 79.8546], // Pettah
    ],
    stops: [
      'Meegoda',
      'Meegoda Economic Centre',
      'Godagama',
      'Panagoda',
      'Habarakada',
      'Athurugiriya',
      'Pore Service Station',
      'Hokandara North',
      'Arangala',
      'Malabe',
      'Thalahena',
      'Thalangama North',
      'Koswatta',
      'Battaramulla',
      'Diyatha Uyana',
      'Pelawatta',
      'Ethul Kotte Junction',
      'Rajagiriya',
      'Ayurveda Junction',
      'Borella',
      'Eye Hospital',
      'Town Hall',
      'Gamini Hall Junction',
      'Ibbanwala Junction',
      'Lake House',
      'Fort',
      'Pettah',
    ],
  },
  {
    route_code: '255',
    name: 'Mount Lavinia - Kottawa (Piliyandala Rd)',
    origin: 'Mount Lavinia Police Station',
    destination: 'Kottawa Bus Stop',
    anchors: [
      [6.8332, 79.8674], // Mount Lavinia
      [6.816, 79.882], // Ratmalana
      [6.8003, 79.8975], // Katubedda
      [6.7836, 79.9305], // Piliyandala
      [6.8233, 79.9586], // Siddamulla
      [6.8382, 79.9588], // Kottawa
    ],
    stops: [
      'Mount Lavinia Police Station',
      'Dharmarama Temple Road',
      'Maliban Junction',
      'Vijitha Film Hall',
      'Belek Kade (Belekkade Junction)',
      'Golumadama Sathosa',
      'Golumadama',
      'Soysa Flats',
      'German Tech',
      'Mallika Bakery',
      'Molpe Bus Stop',
      'Molpe Bus Stop (opposite side)',
      'Siddamulla',
      'Nagas Junction',
      'Elvitigala Mawatha',
      'Friday Fair Junction',
      'Digana Junction',
      'Opposite Mahanama Paint Centre',
      'Pinhena Junction',
      'Kottawa Town',
      'Kottawa Bus Stop',
    ],
  },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeStopName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/bus\s*stop\s*near\s*/g, '')
    .replace(/\(([^)]+)\)/g, ' $1 ')
    .replace(/[–—-]/g, ' ')
    .replace(/\b(bus\s*stop|bus\s*halt|bus\s*stand|halt|junction|town|to\s+colombo|to\s+panadura|opposite\s+side)\b/g, ' ')
    .replace(/[^a-z0-9\u0D80-\u0DFF]+/g, ' ')
    .trim();
}

function tokenize(str) {
  return normalizeStopName(str)
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function scoreNameMatch(targetName, candidateName) {
  const tRaw = targetName.toLowerCase().trim();
  const cRaw = candidateName.toLowerCase().trim();
  if (tRaw === cRaw) return 100;

  const tNorm = normalizeStopName(targetName);
  const cNorm = normalizeStopName(candidateName);
  if (!tNorm || !cNorm) return 0;
  if (tNorm === cNorm) return 90;
  if (cNorm.includes(tNorm) || tNorm.includes(cNorm)) return 75;

  const tTokens = tokenize(targetName);
  const cTokens = tokenize(candidateName);
  if (tTokens.length === 0 || cTokens.length === 0) return 0;

  let shared = 0;
  for (const tok of tTokens) {
    if (cTokens.some((ct) => ct === tok || (tok.length >= 4 && ct.startsWith(tok)))) {
      shared++;
    }
  }
  if (shared === 0) return 0;
  return Math.round((shared / Math.max(tTokens.length, cTokens.length)) * 65);
}

async function fetchOsrmPolyline(anchors) {
  const coordsString = anchors.map(([lat, lng]) => `${lng},${lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsString}?overview=full&geometries=geojson`;
  const res = await fetch(url, { headers: { 'User-Agent': 'LankaTransit-Live/1.0' } });
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const json = await res.json();
  const coords = json.routes?.[0]?.geometry?.coordinates;
  if (!coords || coords.length < 2) {
    return anchors.map(([lat, lng]) => [lng, lat]);
  }
  return coords; // [[lng, lat], ...]
}

function buildCumulativePolyline(polyline) {
  const cosLat = Math.cos((6.85 * Math.PI) / 180);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * cosLat;

  const segs = [];
  let totalMeters = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const [lng1, lat1] = polyline[i];
    const [lng2, lat2] = polyline[i + 1];
    const ax = lng1 * metersPerDegLng;
    const ay = lat1 * metersPerDegLat;
    const bx = lng2 * metersPerDegLng;
    const by = lat2 * metersPerDegLat;
    const segLen = Math.hypot(bx - ax, by - ay);
    segs.push({ lng1, lat1, lng2, lat2, ax, ay, bx, by, segLen, startAlong: totalMeters });
    totalMeters += segLen;
  }

  return { segs, totalMeters, metersPerDegLat, metersPerDegLng };
}

function projectPoint(lat, lng, polyMeta) {
  const px = lng * polyMeta.metersPerDegLng;
  const py = lat * polyMeta.metersPerDegLat;
  let bestDist = Infinity;
  let bestAlong = 0;

  for (const s of polyMeta.segs) {
    const abx = s.bx - s.ax;
    const aby = s.by - s.ay;
    const lenSq = abx * abx + aby * aby;
    let t = lenSq > 0 ? ((px - s.ax) * abx + (py - s.ay) * aby) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const projX = s.ax + t * abx;
    const projY = s.ay + t * aby;
    const d = Math.hypot(px - projX, py - projY);
    if (d < bestDist) {
      bestDist = d;
      bestAlong = s.startAlong + t * s.segLen;
    }
  }

  return { distMeters: bestDist, alongMeters: bestAlong };
}

function pointAtAlong(alongMeters, polyMeta) {
  const clamped = Math.max(0, Math.min(polyMeta.totalMeters, alongMeters));
  for (const s of polyMeta.segs) {
    if (clamped <= s.startAlong + s.segLen || s === polyMeta.segs[polyMeta.segs.length - 1]) {
      const ratio = s.segLen > 0 ? (clamped - s.startAlong) / s.segLen : 0;
      const t = Math.max(0, Math.min(1, ratio));
      return {
        lat: Number((s.lat1 + t * (s.lat2 - s.lat1)).toFixed(6)),
        lng: Number((s.lng1 + t * (s.lng2 - s.lng1)).toFixed(6)),
      };
    }
  }
  return { lat: 6.9271, lng: 79.8612 };
}

async function loadOsmNodes() {
  if (fs.existsSync(OSM_FULL_CACHE)) {
    try {
      const cached = JSON.parse(fs.readFileSync(OSM_FULL_CACHE, 'utf8'));
      if (Array.isArray(cached) && cached.length > 0) {
        console.log(`📦 Using cached ${cached.length} OSM features from ${OSM_FULL_CACHE}`);
        return cached;
      }
    } catch {
      // ignore corrupt cache
    }
  }

  const query = `[out:json][timeout:45];(
    node["highway"="bus_stop"](${REGION_BBOX.south},${REGION_BBOX.west},${REGION_BBOX.north},${REGION_BBOX.east});
    node["amenity"="bus_station"](${REGION_BBOX.south},${REGION_BBOX.west},${REGION_BBOX.north},${REGION_BBOX.east});
    node["place"](${REGION_BBOX.south},${REGION_BBOX.west},${REGION_BBOX.north},${REGION_BBOX.east});
    node["highway"="traffic_signals"]["name"](${REGION_BBOX.south},${REGION_BBOX.west},${REGION_BBOX.north},${REGION_BBOX.east});
    nwr["amenity"~"school|college|hospital|cinema|marketplace|bank"]["name"](${REGION_BBOX.south},${REGION_BBOX.west},${REGION_BBOX.north},${REGION_BBOX.east});
  );out center;`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'User-Agent': 'LankaTransit-Live/1.0',
          },
          body: `data=${encodeURIComponent(query)}`,
        });
        if (!res.ok) {
          console.warn(`⚠️ Attempt ${attempt} (${endpoint}): HTTP ${res.status}`);
          continue;
        }
        const json = await res.json();
        const elements = (json.elements || [])
          .map((el) => {
            const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
            const lng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
            const name =
              el.tags?.['name:en'] ||
              el.tags?.name ||
              el.tags?.['name:si'] ||
              el.tags?.alt_name ||
              null;
            const isBusStop = el.tags?.highway === 'bus_stop' || el.tags?.amenity === 'bus_station';
            if (typeof lat !== 'number' || typeof lng !== 'number' || !name) return null;
            return { lat, lng, name: name.trim(), isBusStop };
          })
          .filter(Boolean);

        if (elements.length > 0) {
          fs.writeFileSync(OSM_FULL_CACHE, JSON.stringify(elements));
          console.log(`🌍 Fetched & cached ${elements.length} named OSM features.`);
          return elements;
        }
      } catch (err) {
        console.warn(`⚠️ Attempt ${attempt} (${endpoint}): ${err.message}`);
      }
    }
    if (attempt < 3) await sleep(3000 * attempt);
  }
  throw new Error('Failed to fetch OSM features from Overpass');
}

function resolveRouteStops(routeDef, polyMeta, allCandidates) {
  // Pre-project candidates within 700m of this route's OSRM polyline
  const routeCandidates = allCandidates
    .map((c) => {
      const proj = projectPoint(c.lat, c.lng, polyMeta);
      return { ...c, ...proj };
    })
    .filter((c) => c.distMeters <= 700);

  const usedIds = new Set();
  const resolved = routeDef.stops.map((stopName) => ({
    name: stopName,
    lat: null,
    lng: null,
    alongMeters: null,
    source: 'pending',
  }));

  // Pass 1: Match named stops greedily in strictly non-decreasing alongMeters order
  let minAlong = 0;
  for (let i = 0; i < resolved.length; i++) {
    const stopName = resolved[i].name;
    let bestCandidate = null;
    let bestScore = 0;

    for (let idx = 0; idx < routeCandidates.length; idx++) {
      const c = routeCandidates[idx];
      const key = `${c.lat.toFixed(5)},${c.lng.toFixed(5)},${c.name}`;
      if (usedIds.has(key)) continue;
      if (c.alongMeters < minAlong) continue;

      const nameScore = scoreNameMatch(stopName, c.name);
      if (nameScore < 45) continue;
      // Avoid matching "Maharagama Town" to "Maharagama" when "Maharagama" itself appears later
      if (
        stopName.toLowerCase() === 'maharagama town' &&
        c.name.toLowerCase() === 'maharagama'
      ) {
        continue;
      }

      // Prefer closer to road and bus_stop tags
      const roadBonus = c.distMeters <= 120 ? 12 : c.distMeters <= 300 ? 6 : 0;
      const busBonus = c.isBusStop ? 8 : 0;
      const dbBonus = c.isDb ? 5 : 0;
      const totalScore = nameScore + roadBonus + busBonus + dbBonus;

      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestCandidate = { ...c, key };
      }
    }

    if (bestCandidate) {
      const snapped = pointAtAlong(bestCandidate.alongMeters, polyMeta);
      resolved[i] = {
        name: stopName,
        lat: snapped.lat,
        lng: snapped.lng,
        alongMeters: bestCandidate.alongMeters,
        source: bestCandidate.isDb ? 'db' : 'osm',
      };
      usedIds.add(bestCandidate.key);
      minAlong = bestCandidate.alongMeters;
    }
  }

  // Pass 2: Enforce strictly increasing alongMeters (drop out-of-order matches)
  for (let i = 1; i < resolved.length - 1; i++) {
    if (resolved[i].alongMeters === null) continue;
    let prevAlong = 0;
    for (let p = i - 1; p >= 0; p--) {
      if (resolved[p].alongMeters !== null) {
        prevAlong = resolved[p].alongMeters;
        break;
      }
    }
    let nextAlong = polyMeta.totalMeters;
    for (let n = i + 1; n < resolved.length; n++) {
      if (resolved[n].alongMeters !== null) {
        nextAlong = resolved[n].alongMeters;
        break;
      }
    }
    if (resolved[i].alongMeters < prevAlong || resolved[i].alongMeters > nextAlong) {
      resolved[i].alongMeters = null;
      resolved[i].source = 'interpolated';
    }
  }

  // Ensure endpoints are anchored
  if (resolved[0].alongMeters === null) {
    const pt = pointAtAlong(0, polyMeta);
    resolved[0] = { name: resolved[0].name, ...pt, alongMeters: 0, source: 'anchor' };
  }
  const lastIdx = resolved.length - 1;
  if (resolved[lastIdx].alongMeters === null) {
    const pt = pointAtAlong(polyMeta.totalMeters, polyMeta);
    resolved[lastIdx] = {
      name: resolved[lastIdx].name,
      ...pt,
      alongMeters: polyMeta.totalMeters,
      source: 'anchor',
    };
  }

  // Pass 3: Interpolate any unmatched stops smoothly along the exact OSRM road polyline
  let i = 0;
  while (i < resolved.length) {
    if (resolved[i].alongMeters !== null) {
      i++;
      continue;
    }
    const startAnchorIdx = i - 1;
    let endAnchorIdx = i + 1;
    while (endAnchorIdx < resolved.length && resolved[endAnchorIdx].alongMeters === null) {
      endAnchorIdx++;
    }
    const startAlong = resolved[startAnchorIdx].alongMeters;
    const endAlong = resolved[endAnchorIdx].alongMeters;
    const gapCount = endAnchorIdx - startAnchorIdx;

    for (let k = 1; k < gapCount; k++) {
      const targetAlong = startAlong + ((endAlong - startAlong) * k) / gapCount;
      const pt = pointAtAlong(targetAlong, polyMeta);
      resolved[startAnchorIdx + k] = {
        name: resolved[startAnchorIdx + k].name,
        lat: pt.lat,
        lng: pt.lng,
        alongMeters: targetAlong,
        source: 'road-interp',
      };
    }
    i = endAnchorIdx;
  }

  return resolved;
}

async function run() {
  const applyChanges = process.argv.includes('--apply');
  console.log(
    applyChanges
      ? '🚀 Syncing all 9 user-curated routes (285 stops) to Supabase...'
      : '👀 DRY-RUN preview for all 9 user-curated routes...'
  );

  // Load existing Supabase stations as trusted candidates
  const { data: existingRoutes, error: routesErr } = await supabase
    .from('routes')
    .select('id, route_code');
  if (routesErr) throw new Error(routesErr.message);

  const dbRouteMap = new Map((existingRoutes || []).map((r) => [r.route_code, r.id]));
  const dbCandidates = [];
  for (const r of existingRoutes || []) {
    const { data: sts } = await supabase.rpc('get_route_stations', { p_route_id: r.id });
    for (const s of sts || []) {
      dbCandidates.push({
        lat: s.lat,
        lng: s.lng,
        name: s.name,
        isBusStop: true,
        isDb: true,
      });
    }
  }

  const osmCandidates = await loadOsmNodes();
  const allCandidates = [...dbCandidates, ...osmCandidates];

  for (const routeDef of ROUTE_DEFINITIONS) {
    const polyline = await fetchOsrmPolyline(routeDef.anchors);
    const polyMeta = buildCumulativePolyline(polyline);
    const resolvedStops = resolveRouteStops(routeDef, polyMeta, allCandidates);

    const counts = resolvedStops.reduce((acc, s) => {
      acc[s.source] = (acc[s.source] || 0) + 1;
      return acc;
    }, {});

    console.log(
      `\nRoute ${routeDef.route_code} (${routeDef.origin} -> ${routeDef.destination}): ${resolvedStops.length} stops | matches: ${JSON.stringify(counts)}`
    );
    console.log(
      resolvedStops.map((s, idx) => `  ${idx + 1}. ${s.name} [${s.source}]`).join('\n')
    );

    if (applyChanges) {
      let routeId = dbRouteMap.get(routeDef.route_code);
      if (!routeId) {
        const { data: inserted, error: insRouteErr } = await supabase
          .from('routes')
          .insert({
            route_code: routeDef.route_code,
            name: routeDef.name,
            transit_type: 'BUS',
            origin: routeDef.origin,
            destination: routeDef.destination,
          })
          .select('id')
          .single();
        if (insRouteErr) throw new Error(insRouteErr.message);
        routeId = inserted.id;
      } else {
        await supabase
          .from('routes')
          .update({
            name: routeDef.name,
            origin: routeDef.origin,
            destination: routeDef.destination,
          })
          .eq('id', routeId);
      }

      const { error: delErr } = await supabase
        .from('stations')
        .delete()
        .eq('route_id', routeId);
      if (delErr) throw new Error(delErr.message);

      const stationRows = resolvedStops.map((st, idx) => ({
        route_id: routeId,
        name: st.name,
        sequence_order: idx + 1,
        location: `SRID=4326;POINT(${st.lng} ${st.lat})`,
      }));

      const { error: insStErr } = await supabase.from('stations').insert(stationRows);
      if (insStErr) throw new Error(insStErr.message);
      console.log(`  ✅ Saved ${stationRows.length} stops for Route ${routeDef.route_code}.`);
    }

    await sleep(600);
  }

  console.log('\nDone!');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Error:', err.message);
    process.exit(1);
  });
