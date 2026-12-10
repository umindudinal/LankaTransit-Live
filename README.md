# LankaTransit Live — Commuter Crowd Tracker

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
- [Production & PWA Notes](#production--pwa-notes)

---

## Architecture Overview

```mermaid
flowchart LR
    PWA["Web PWA (React + Vite + Leaflet)"] <-->|"REST & Socket.IO"| API["Telemetry Server (Node.js + Express 5)"]
    MOB["Companion App (Flutter)"] <-->|"REST & Socket.IO"| API
    API -->|"PostGIS Queries & Telemetry"| DB[("Supabase / PostgreSQL + PostGIS")]
    PWA -->|"Road Geometry"| OSRM["OSRM Routing API"]
    PWA -->|"Map Tiles"| OSM["OpenStreetMap"]
```

### How Crowdsourced Tracking Works

1. **Smart Boarding & Proximity Auto-Match (`POST /api/trips/board`):**
   - When a commuter selects a route and taps **"I'm on this bus"**, the server checks for an existing `ACTIVE` trip on that route matching either the entered vehicle registration plate or within **250 meters** of the rider's GPS coordinates.
   - If a nearby match exists, the rider joins that bus's live telemetry room (preventing duplicate markers). Otherwise, a new `active_trips` record is created and broadcast via `trip_started`.
2. **Outlier-Filtered Telemetry Aggregation (`telemetryAggregator.js`):**
   - Multiple commuters on the same bus stream GPS pings over Socket.IO (`send_ping`).
   - Pings older than **45 seconds** are discarded, an initial geographic center is computed via `geolib.getCenter`, outlier pings beyond **300 meters** from the center are filtered out, and the refined position, average speed, and active rider count are broadcast via `telemetry_update`.
3. **ETA & Stop Filtering (`etaCalculator.js`):**
   - Computes next-stop distance and ETA (using live speed when `>= 5 km/h`, or a `28 km/h` fallback).
   - For waiting passengers selecting a specific halt (`/api/stops/:stationName/approaching`), buses that have already passed the halt by more than **200 meters** toward the route terminal are filtered out, and remaining buses are sorted by earliest ETA.
4. **Automated Stale Trip Cleanup (`tripManager.js`):**
   - A background job runs every **60 seconds** to mark trips as `COMPLETED` if no pings have arrived for **10 minutes** or if a bus remains stationary (`< 5 km/h`) within **200 meters** of the final terminal for **2 minutes**, emitting `trip_ended` to connected clients.

---

## Key Features

- **Mobile-First Installable PWA:** Includes `manifest.webmanifest`, PNG app icons (`192x192`, `512x512`, `180x180`), and a Service Worker (`sw.js`) for app-shell caching, offline resilience, and notification clicks.
- **Bilingual UI (`EN` / `සිං`):** Instant language toggle across map controls, ETA cards, crowd levels, and onboarding flows.
- **Live Map Radar:** OpenStreetMap tiles with OSRM road-aligned route polylines, custom SVG bus markers with live crowd indicator dots, route filter pills, nearest-stop GPS detection, and browser arrival alerts (`<= 3 min`).
- **Onboard Live Sharing & Wake Lock:** Browser `Geolocation.watchPosition` telemetry streaming paired with the **Screen Wake Lock API** so the screen stays awake while sharing.
- **4-Tier Crowd Voting:** Commuters report cabin occupancy as `LOW`, `MODERATE`, `HIGH`, or `PACKED`; the server computes the dominant vote over the last **15 minutes** and broadcasts `crowd_update`.
- **QR Sticker Deep-Linking:** Opening the PWA with `?route=138&bus=WP-NB-4521` opens the **Onboard** tab pre-filled for one-tap bus check-in.

---

## Covered Colombo Bus Routes

| Route | Corridor | Key Terminals |
| :---: | :--- | :--- |
| **100** | Galle Road | Pettah – Panadura |
| **120** | Horana Road (B84) | Colombo (Pettah) – Horana |
| **138** | High-Level Road (A4) | Homagama – Pettah |
| **154** | Baseline / Galle Road | Kiribathgoda – Angulana |
| **174** | Thalawathugoda Road | Borella – Kottawa |
| **177** | New Kandy Road | Kaduwela – Kollupitiya |
| **190** | Malabe / Low-Level Connector | Pettah – Meegoda |
| **255** | Piliyandala Road | Kottawa – Mount Lavinia |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Web PWA (`web_dashboard`)** | React 19, Vite 8, Tailwind CSS v4, React Leaflet, Leaflet, Socket.IO Client, Axios, Lucide React |
| **Backend (`backend`)** | Node.js, Express 5, Socket.IO 4, Supabase JS (`@supabase/supabase-js`), Geolib, dotenv |
| **Database** | Supabase (PostgreSQL + PostGIS `SRID=4326` geometry + `get_route_stations` RPC) |
| **Mobile Companion (`mobile_app`)** | Flutter / Dart, `flutter_map`, `geolocator`, `socket_io_client`, `http` |

---

## Project Structure

```text
Commuter Crowd Tracker/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── simulate.js                     # Route 120 GPS ping simulator for local testing
│   ├── sql/
│   │   └── seed_colombo_routes.sql     # Idempotent PostGIS seed for routes 100, 154, 174, 190, 255
│   └── src/
│       ├── server.js                   # Express REST API + Socket.IO initialization
│       ├── config/
│       │   └── supabase.js             # Supabase client setup
│       ├── scripts/
│       │   └── seedColomboRoutes.js    # Node.js route/station seeder
│       ├── services/
│       │   ├── etaCalculator.js        # Next-stop & approaching-bus ETA calculation
│       │   ├── telemetryAggregator.js  # 45s TTL + 300m outlier filtering
│       │   └── tripManager.js          # Proximity auto-match, dynamic creation & stale cleanup
│       └── sockets/
│           └── transitHandler.js       # Socket.IO handlers (ping, check-in, crowd vote)
├── web_dashboard/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── public/
│   │   ├── manifest.webmanifest
│   │   ├── sw.js
│   │   ├── favicon.svg
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── apple-touch-icon.png
│   └── src/
│       ├── config.js                   # VITE_API_URL configuration
│       ├── index.css
│       ├── main.jsx                    # Service Worker registration in production
│       ├── components/
│       │   └── CommuterCheckInPanel.jsx
│       ├── hooks/
│       │   └── usePwaInstall.js
│       ├── i18n/
│       │   └── translations.js         # EN & Sinhala UI strings
│       ├── pages/
│       │   └── LiveMapPage.jsx
│       ├── services/
│       │   └── socket.js
│       └── utils/
│           └── geo.js                  # Haversine distance utility
└── mobile_app/                         # Companion Flutter client
    ├── pubspec.yaml
    └── lib/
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

Seed the additional Colombo routes (`100`, `154`, `174`, `190`, `255`) into Supabase if needed:

```bash
node src/scripts/seedColomboRoutes.js
```

*(Alternatively, execute [backend/sql/seed_colombo_routes.sql](backend/sql/seed_colombo_routes.sql) in the Supabase SQL Editor.)*

Start the backend server:

```bash
npm run dev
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
| `GET` | `/api/trips` | List all `ACTIVE` trips joined with route details |
| `POST` | `/api/trips/board` | Match rider to an active trip (by plate or within `250m`) or start a new trip |
| `GET` | `/api/routes` | List all transit routes ordered by `route_code` |
| `GET` | `/api/routes/:routeId/stations` | Fetch ordered stations (`lat`, `lng`) for a route |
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

## Production & PWA Notes

- **HTTPS Required:** Browser Geolocation (`watchPosition`), Service Worker registration (`sw.js`), Screen Wake Lock, and Web Notifications require HTTPS in production (`localhost` is exempt for local testing).
- **Supabase RLS Policies:** Ensure Row Level Security policies on `active_trips` and `crowd_votes` permit the operations required by the backend service/key (`SELECT`, `INSERT`, `UPDATE`).
- **Environment Security:** Never commit `.env` files containing live keys; use `.env.example` templates for configuration.
