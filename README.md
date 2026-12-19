# LankaTransit Live - Commuter Crowd Tracker

![React 19](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite 8](https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=for-the-badge&logo=leaflet&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)
![Socket.IO 4](https://img.shields.io/badge/Socket.IO_4-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
![Axios](https://img.shields.io/badge/Axios-5A29E4?style=for-the-badge&logo=axios&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express 5](https://img.shields.io/badge/Express_5-000000?style=for-the-badge&logo=express&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![PostgreSQL PostGIS](https://img.shields.io/badge/PostgreSQL_%2B_PostGIS-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-7EBC6F?style=for-the-badge&logo=openstreetmap&logoColor=white)
![ESLint 10](https://img.shields.io/badge/ESLint_10-4B32C3?style=for-the-badge&logo=eslint&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

**LankaTransit Live** is a real-time, crowdsourced public transit radar and crowd-density tracking platform built for Sri Lankan (Colombo district) bus corridors. Instead of relying on dedicated onboard GPS hardware, passengers inside a bus share live location telemetry and cabin occupancy reports from a mobile-first **Progressive Web App (PWA)**, enabling waiting commuters to view live bus positions, approaching ETAs, and crowd levels in real time.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Key Features](#key-features)
- [Covered Colombo Bus Routes](#covered-colombo-bus-routes)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [API & WebSocket Reference](#api--websocket-reference)
- [Deployment & PWA Notes](#deployment--pwa-notes)

---

## Architecture Overview

```mermaid
flowchart LR
    PWA["Web PWA (React 19 + Vite 8 + Leaflet)"] <-->|"REST & Socket.IO"| API["Telemetry Server (Node.js + Express 5)"]
    API -->|"PostGIS Queries & Telemetry"| DB[("Supabase / PostgreSQL + PostGIS")]
    PWA -->|"Road Geometry"| OSRM["OSRM Routing API"]
    PWA -->|"Map Tiles"| OSM["OpenStreetMap"]
    SEED["OSM Importer (importOsmBusStops.js)"] -->|"Overpass API + OSRM"| DB
```

### How Crowdsourced Tracking Works

1. **Smart Boarding & Proximity Auto-Match (`POST /api/trips/board`):**
   - When a commuter selects a route and taps **"I'm on this bus"**, the server checks for an existing `ACTIVE` trip on that route matching either the entered vehicle registration plate or within **250 meters** of the rider's GPS coordinates.
   - If a nearby match exists, the rider joins that bus's live telemetry room (preventing duplicate markers). Otherwise, a new `active_trips` record is created and broadcast via `trip_started`.
2. **Outlier-Filtered Telemetry Aggregation (`telemetryAggregator.js`):**
   - Multiple commuters on the same bus stream GPS pings over Socket.IO (`send_ping`).
   - Pings older than **45 seconds** are discarded, an initial geographic center is computed via `geolib.getCenter`, outlier pings beyond **300 meters** from the center are filtered out, and the refined position, average speed, and active rider count are broadcast via `telemetry_update`.
3. **Road-Distance ETA & Stop Filtering (`etaCalculator.js` & `roadDistanceHelper.js`):**
   - Projects the bus GPS and ordered bus stops onto the cached OSRM road polyline (falling back to ordered station segments) so `distanceKm` and ETA reflect actual along-road distance instead of straight-line crow-flies distance (using live speed when `>= 5 km/h`, or a `28 km/h` fallback).
   - For waiting passengers selecting a specific halt (`/api/stops/:stationName/approaching`), buses that have already passed the halt by more than **200 meters** along the road toward the route terminal are filtered out, and remaining buses are sorted by earliest ETA.
4. **Automated Stale Trip Cleanup (`tripManager.js`):**
   - A background job runs every **60 seconds** to mark trips as `COMPLETED` if no pings have arrived for **10 minutes** or if a bus remains stationary (`< 5 km/h`) within **200 meters** of the final terminal for **2 minutes**, emitting `trip_ended` to connected clients.

---

## Key Features

- **Mobile-First Installable PWA:** Includes `manifest.webmanifest`, PNG app icons (`192x192`, `512x512`, `180x180`), and a Service Worker (`sw.js`) for app-shell caching, offline resilience, and notification clicks.
- **Bilingual UI (`EN` / `සිං`):** Instant language toggle across map controls, ETA cards, crowd levels, and onboarding flows.
- **Live Map Radar:** OpenStreetMap tiles with OSRM road-aligned route polylines (waypoint-sampled), custom SVG bus markers with live crowd indicator dots, **Bus Service Type** badges (`Normal`, `Semi-Luxury`, `AC`, `Express`), live **"Updated 10s ago"** freshness indicators, route dropdown selector, instant bus-stop autocomplete search (`StopSearchBar`), nearest-stop GPS detection, and browser arrival alerts (`<= 3 min`).
- **Origin → Destination Route Finder (`Find Bus`):** Lets commuters search from any origin stop (or nearest GPS stop) to any destination without knowing route numbers, returning **direct buses** (with required `OUTBOUND`/`INBOUND` direction and live active bus count) plus **1-transfer connections** (`<= 350m` walk) with one-tap map filtering.
- **Onboard Live Sharing, Wake Lock & 250m Auto Check-Out (Geofencing):** Browser `Geolocation.watchPosition` telemetry streaming paired with the **Screen Wake Lock API** so the screen stays awake while sharing, plus automatic **250m route geofencing** on both the client and backend that ends sharing (`autoCheckedOut: true`) if a rider walks > 250m off the bus corridor after alighting.
- **4-Tier Crowd Voting with GPS Proximity & Rate-Limiting:** Commuters report cabin occupancy as `LOW`, `MODERATE`, `HIGH`, or `PACKED`; the backend verifies voter `(lat, lng)` is within **500m** of the active bus, rate-limits each `sessionId` to **1 vote per bus every 15 minutes** (`429 VOTE_RATE_LIMITED`), and broadcasts the dominant occupancy status.
- **Traffic & Breakdown Quick Alerts:** Commuters within **500m** can tap quick buttons to report **Heavy Traffic** (auto-expires after 20 min) or **Breakdown** (45 min) or clear resolved alerts, displaying warning badges on bus cards and map markers.
- **Peak-Hour Crowd Prediction (`Trends`):** Aggregates historical `crowd_votes` by **Asia/Colombo (`UTC+05:30`)** local hour over the past 30 days to render an interactive hourly crowd trend chart and peak-hour insight per route & direction.
- **Two-Way Direction Support (`OUTBOUND` / `INBOUND`):** Riders choose their destination direction when boarding, preventing opposite-direction buses from colliding during 250m proximity matching, while reversing stop sequences and ETA calculations dynamically.
- **Standalone Installable Driver PWA (`driver_dashboard/`):** Dedicated mobile-first PWA for bus drivers and conductors (`manifest.webmanifest`, `sw.js`, Wake Lock) to register their bus plate (`WP NB-4521`), route, bus type, phone, and strong 4–6 digit PIN (`scrypt`-hashed with weak-PIN rejection and 5-attempt lockout). Registrations start in **Pending Approval** until verified in **Admin Dashboard**, then drivers launch **Verified Bus** live GPS shifts (`POST /api/drivers/start-trip`) and download/print **QR Stickers** linking passengers to the Commuter PWA (`VITE_COMMUTER_APP_URL`). With `DRIVER_ONLY_TRIPS=true` (default), commuters can only join live driver-started buses—preventing ghost/fake bus creation.
- **Separate Admin Moderation Dashboard (`admin_dashboard/`):** Standalone React + Vite app protected by `ADMIN_SECRET` (`x-admin-secret` header with constant-time check and IP lockout) to approve/revoke/delete bus registrations, force-end stale/fake active trips, and clear incident alerts without exposing admin code in the commuter PWA bundle.
- **QR Sticker Deep-Linking:** Opening the PWA with `?route=138&bus=WP-NB-4521&dir=INBOUND` opens the **Onboard** tab pre-filled for one-tap bus check-in.

---

## Covered Colombo Bus Routes

| Route | Corridor | Key Terminals | Seeded Stops |
| :---: | :--- | :--- | :---: |
| **100** | Galle Road | Pattiya (Panadura) – Pettah | 61 |
| **120** | Horana Road (B84) | Horana – Pettah | 33 |
| **138** | High-Level Road (A4) | Homagama – Pettah | 21 |
| **154** | Baseline / Galle Road | Kiribathgoda – Angulana | 40 |
| **174** | Thalawathugoda Road | Kottawa – Borella | 12 |
| **177** | New Kandy Road | Kaduwela – Kollupitiya | 31 |
| **190** | Malabe / Low-Level Connector | Meegoda – Pettah | 27 |
| **255** | Piliyandala Road | Mount Lavinia – Kottawa | 18 |
| **280** | Diyagama / High-Level Connector | Hathamuna – Wattegedara | 19 |

---

## Tech Stack

### Frontend & PWA (`web_dashboard`)
- **UI Framework:** React 19 (`react`, `react-dom`), JavaScript (ES Modules)
- **Build Tool & Dev Server:** Vite 8 (`vite`, `@vitejs/plugin-react`)
- **Styling & Icons:** Tailwind CSS v4 (`tailwindcss`, `@tailwindcss/vite`), Lucide React (`lucide-react`), Google Fonts (`Plus Jakarta Sans`, `Noto Sans Sinhala`)
- **Maps & Geospatial UI:** Leaflet (`leaflet`), React Leaflet (`react-leaflet`), Haversine distance utility (`src/utils/geo.js`)
- **Networking & Real-Time:** Supabase Realtime (`@supabase/supabase-js` `postgres_changes`), Axios (`axios`), Socket.IO Client (`socket.io-client`)
- **Browser & PWA Platform APIs:**
  - Service Worker API (`public/sw.js`) & Web App Manifest (`public/manifest.webmanifest`)
  - `BeforeInstallPrompt` & Standalone Detection (`usePwaInstall.js`)
  - Geolocation API (`getCurrentPosition`, `watchPosition`)
  - Screen Wake Lock API (`navigator.wakeLock`)
  - Web Notifications API & `localStorage`

### Backend & Real-Time Engine (`backend`)
- **Runtime & Framework:** Node.js (CommonJS), Express 5 (`express`)
- **Real-Time WebSockets:** Socket.IO 4 (`socket.io`)
- **Geospatial Processing:** Geolib (`geolib`) + custom equirectangular polyline projection (`importOsmBusStops.js`)
- **Database SDK & Middleware:** Supabase JS (`@supabase/supabase-js`), CORS (`cors`), `dotenv`
- **Dev Tooling:** Nodemon (`nodemon`), `socket.io-client` (for simulation)

### Database & Spatial Storage
- **Platform:** Supabase (Managed PostgreSQL)
- **Spatial Extension:** PostGIS (`SRID=4326` `POINT` geometry, `ST_SetSRID`, `ST_MakePoint`, `get_route_stations` RPC)

### Maps, Routing & Open Data Services
- **Map Tiles:** OpenStreetMap (`tile.openstreetmap.org`)
- **Road Routing Geometry:** OSRM (`router.project-osrm.org`)
- **Stop Data Extraction:** OpenStreetMap Overpass API (`overpass-api.de`, `highway=bus_stop` & `amenity=bus_station` nodes)

### Code Quality & Deployment
- **Linting:** ESLint 10 (`eslint`, `@eslint/js`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`)
- **Frontend Hosting:** Vercel (`web_dashboard/vercel.json` with SPA rewrites & PWA cache headers)
- **Backend Hosting:** Vercel Serverless Functions (`backend/api/index.js` + `backend/vercel.json`), with optional local Socket.IO support (`npm run dev` / `npm start`)

---

## Project Structure

```text
Commuter Crowd Tracker/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── vercel.json                     # Vercel Serverless rewrites to /api/index
│   ├── simulate.js                     # Route 120 GPS ping simulator for local testing
│   ├── api/
│   │   └── index.js                    # Vercel Serverless Express entrypoint
│   ├── sql/
│   │   ├── add_route_geometry_cache.sql # Optional road_geometry jsonb cache column on routes
│   │   ├── add_trip_direction.sql      # Optional direction column migration for active_trips
│   │   ├── add_trip_pings_table.sql    # Serverless trip_pings storage + Supabase Realtime setup
│   │   └── seed_colombo_routes.sql     # Idempotent PostGIS seed for routes 100, 154, 174, 190, 255
│   └── src/
│       ├── server.js                   # Express REST API, /health, & local Socket.IO server
│       ├── config/
│       │   └── supabase.js             # Supabase client setup
│       ├── scripts/
│       │   ├── cacheRouteGeometries.js # Pre-warm OSRM road polylines into Supabase routes
│       │   ├── seedColomboRoutes.js    # Node.js route/station seeder
│       │   ├── importOsmBusStops.js    # OSM Overpass + OSRM intermediate bus-halt importer
│       │   └── syncUserRoutesAndStops.js # Full 9-route (262-stop) unified sync script
│       ├── services/
│       │   ├── adminService.js           # x-admin-secret middleware, fleet approval & trip moderation
│       │   ├── busTypeHelper.js          # Normal / Semi-Luxury / AC / Express normalization & tag fallback
│       │   ├── crowdPredictionService.js # Historical Asia/Colombo hourly crowd trend aggregation
│       │   ├── directionHelper.js      # Two-way direction normalization & station reversal
│       │   ├── driverService.js        # Driver bus registration (scrypt PIN), verified shifts & lifecycle
│       │   ├── etaCalculator.js        # Road-distance & direction-aware next-stop / approaching-bus ETA
│       │   ├── incidentHelper.js       # Heavy Traffic / Breakdown alert normalization, TTL & tag fallback
│       │   ├── roadDistanceHelper.js   # Along-road polyline projection & geometry cache
│       │   ├── routeFinderService.js   # Origin -> Destination direct & 1-transfer route finder
│       │   ├── routeGeometryService.js # Memory + Supabase + OSRM polyline cache service
│       │   ├── telemetryAggregator.js  # 45s TTL + 300m outlier filtering
│       │   ├── transitService.js       # Shared REST & Socket telemetry/vote logic
│       │   └── tripManager.js          # Proximity auto-match, dynamic creation & stale cleanup
│       └── sockets/
│           └── transitHandler.js       # Optional local Socket.IO handlers
└── web_dashboard/
    ├── .env.example
    ├── vercel.json                     # Vercel SPA rewrites & PWA Service Worker headers
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── public/
    │   ├── manifest.webmanifest
    │   ├── sw.js
    │   ├── favicon.svg
    │   ├── icon-192.png
    │   ├── icon-512.png
    │   └── apple-touch-icon.png
    └── src/
        ├── config.js                   # VITE_API_URL configuration
        ├── index.css
        ├── main.jsx                    # Service Worker registration in production
        ├── components/
        │   ├── CommuterCheckInPanel.jsx
        │   ├── CrowdTrendModal.jsx     # Interactive hourly peak-crowd trend bar chart
        │   ├── RouteFinderPanel.jsx    # Bilingual Origin -> Destination bus finder
        │   └── StopSearchBar.jsx       # Instant bus-stop autocomplete search
        ├── hooks/
        │   └── usePwaInstall.js
        ├── i18n/
        │   └── translations.js         # EN & Sinhala UI strings
        ├── pages/
        │   └── LiveMapPage.jsx
        ├── services/
        │   ├── socket.js
        │   └── supabaseClient.js       # Optional Supabase Realtime browser client
│       └── utils/
│           ├── geo.js                  # Haversine & polyline distance utilities
│           ├── session.js              # Persistent browser commuter session ID
│           └── tripMeta.js             # Bus service type badges & relative last-updated formatting
└── driver_dashboard/                   # Standalone Installable Driver PWA (deploy on Vercel)
    ├── .env.example
    ├── vercel.json
    ├── package.json
    ├── public/                         # manifest.webmanifest, sw.js & PWA icons
    └── src/
        ├── config.js                   # VITE_API_URL & VITE_COMMUTER_APP_URL
        ├── main.jsx                    # Driver Service Worker registration
        ├── hooks/usePwaInstall.js
        ├── i18n/translations.js        # EN & Sinhala Driver UI strings
        └── App.jsx                     # Bus registration, verified shift GPS & QR sticker generator
└── admin_dashboard/                    # Standalone Admin Console (deploy as separate Vercel project)
    ├── .env.example
    ├── vercel.json
    ├── package.json
    └── src/
        ├── config.js                   # VITE_API_URL configuration
        └── App.jsx                     # Passkey login, bus approvals & live trip moderation
```

---

## Getting Started

### Prerequisites

- **Node.js** (v18+ recommended) and **npm**
- A **Supabase** project with PostGIS enabled, tables (`routes`, `stations`, `active_trips`, `crowd_votes`), and the `get_route_stations(p_route_id uuid)` RPC function returning `lat` and `lng`

### 1. Configure & Run the Backend

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` with your credentials:

```env
PORT=5000
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
```

Seed the Colombo routes (`100`, `154`, `174`, `190`, `255`) and optionally import all intermediate bus halts from OpenStreetMap:

```bash
node src/scripts/seedColomboRoutes.js
node src/scripts/importOsmBusStops.js          # Dry-run preview
node src/scripts/importOsmBusStops.js --apply  # Write stops to Supabase
```

*(Alternatively, execute [backend/sql/seed_colombo_routes.sql](backend/sql/seed_colombo_routes.sql) in the Supabase SQL Editor.)*

Start the backend server:

```bash
npm run dev    # Development (nodemon)
npm start      # Production (node src/server.js)
```

### 2. Configure & Run the Web PWA

```bash
cd web_dashboard
npm install
cp .env.example .env
```

Edit `web_dashboard/.env` if your backend is hosted elsewhere:

```env
VITE_API_URL=http://localhost:5000
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

Run in development mode:

```bash
npm run dev
```

Or build and preview the production PWA (with Service Worker active):

```bash
npm run lint
npm run build
npm run preview
```

---

## API & WebSocket Reference

### REST Endpoints (`backend/src/server.js`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check (`{ status: "ok" }`) for deployment platforms |
| `GET` | `/api/trips` | List all `ACTIVE` trips with route metadata and live next-stop ETAs |
| `POST` | `/api/trips/board` | Match rider to an active trip (by plate or within `250m`) or start a new trip |
| `POST` | `/api/trips/:tripId/ping` | Submit live GPS coordinates & speed for a trip (enforces 250m route geofence auto check-out) |
| `POST` | `/api/trips/:tripId/vote` | Submit cabin crowd vote (`LOW`, `MODERATE`, `HIGH`, `PACKED`) with 500m GPS proximity check and 15-min rate limit |
| `POST` | `/api/trips/:tripId/incident` | Report or clear `HEAVY_TRAFFIC` / `BREAKDOWN` / `CLEAR` alert (500m GPS proximity verified) |
| `POST` | `/api/trips/:tripId/checkout` | Remove commuter session from active trip telemetry |
| `GET` | `/api/drivers/config` | Return driver onboarding config (`{ allowSelfRegister }`) |
| `POST` | `/api/drivers/register` | Register a bus plate (`WP NB-4521`), route, service tier, and hashed PIN |
| `POST` | `/api/drivers/login` | Authenticate driver/conductor using bus plate and PIN |
| `POST` | `/api/drivers/start-trip` | Start a verified driver shift trip with live GPS (`OUTBOUND` \| `INBOUND`) |
| `POST` | `/api/drivers/end-trip` | End the active driver shift trip and clear pings |
| `GET` | `/api/admin/overview` | Fetch admin KPIs, routes, registered buses, and active trips (`x-admin-secret` required) |
| `POST` | `/api/admin/buses` | Directly add and verify a new bus (`x-admin-secret` required) |
| `POST` | `/api/admin/buses/:busId/verify` | Approve (`isVerified: true`) or revoke a registered bus (`x-admin-secret` required) |
| `DELETE` | `/api/admin/buses/:busId` | Delete/reject a registered bus (`x-admin-secret` required) |
| `POST` | `/api/admin/trips/:tripId/end` | Force-end an active trip (`x-admin-secret` required) |
| `POST` | `/api/admin/trips/:tripId/clear-incident` | Clear active traffic/breakdown alert (`x-admin-secret` required) |
| `GET` | `/api/routes` | List all transit routes ordered by `route_code` |
| `GET` | `/api/routes/find` | Find direct and 1-transfer bus routes between `origin` and `destination` stops |
| `GET` | `/api/routes/:routeId/crowd-trends` | Aggregate 30-day historical `crowd_votes` by Colombo local hour for a route |
| `GET` | `/api/routes/:routeId/stations` | Fetch ordered stations (`lat`, `lng`) for a route |
| `GET` | `/api/routes/:routeId/geometry` | Fetch cached OSRM road-aligned polyline + ordered stations |
| `GET` | `/api/stations` | List all stations across routes |
| `GET` | `/api/stops/:stationName/approaching` | Filter active approaching buses for a stop sorted by ETA |

### Socket.IO Events

| Direction | Event | Payload |
| :--- | :--- | :--- |
| Client → Server | `watch_trip` | `tripId` |
| Client → Server | `checkin_trip` | `tripId` |
| Client → Server | `send_ping` | `{ tripId, lat, lng, speed }` |
| Client → Server | `vote_crowd` | `{ tripId, crowdLevel }` (`LOW` \| `MODERATE` \| `HIGH` \| `PACKED`) |
| Server → Client | `telemetry_update` | `{ tripId, lat, lng, speed, commuterCount, eta }` |
| Server → Client | `crowd_update` | `{ tripId, crowdStatus }` |
| Server → Client | `trip_started` | Newly created trip object |
| Server → Client | `trip_ended` | `{ tripIds }` |

---

## Deployment & PWA Notes

- **100% Vercel Deployment (Recommended 2-Project Setup):**
  1. **Backend Project on Vercel:** Import the repo with `Root Directory: backend`, set `SUPABASE_URL` and `SUPABASE_ANON_KEY`, and deploy. `backend/vercel.json` routes all API traffic to `backend/api/index.js`.
  2. **Frontend PWA Project on Vercel:** Import the repo again with `Root Directory: web_dashboard`, set `VITE_API_URL` (plus optional `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` for instant Supabase Realtime updates), and deploy. The PWA uses Supabase Realtime (`postgres_changes`) when configured and falls back to REST polling automatically.
- **HTTPS Required:** Browser Geolocation (`watchPosition`), Service Worker registration (`sw.js`), Screen Wake Lock, and Web Notifications require HTTPS in production (`localhost` is exempt for local testing).
- **Supabase RLS Policies:** Ensure Row Level Security policies on `active_trips`, `crowd_votes`, `routes`, and `stations` permit the required operations.
- **Environment Security:** Never commit `.env` files containing live keys; use `.env.example` templates for configuration.
