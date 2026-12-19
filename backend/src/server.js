const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const supabase = require('./config/supabase');
const transitHandler = require('./sockets/transitHandler');
const {
  calculateNextStationETA,
  getApproachingBusesForStop,
} = require('./services/etaCalculator');
const { getRouteGeometry } = require('./services/routeGeometryService');
const { removeCommuterFromTrip } = require('./services/telemetryAggregator');
const {
  findOrCreateTrip,
  ensureRecentCleanup,
  startTripCleanupJob,
} = require('./services/tripManager');
const {
  processTelemetryPing,
  processCrowdVote,
  processIncidentReport,
  syncTripAfterCheckout,
} = require('./services/transitService');
const {
  DIRECTIONS,
  enrichTripWithDirection,
} = require('./services/directionHelper');
const { findRoutesBetweenStops } = require('./services/routeFinderService');
const { fetchRouteCrowdTrends } = require('./services/crowdPredictionService');
const {
  isDriverSelfRegisterEnabled,
  registerDriverBus,
  loginDriverBus,
  startDriverShift,
  endDriverShift,
} = require('./services/driverService');
const {
  verifyAdminSecret,
  getAdminAuthStatus,
  registerFirstAdmin,
  loginAdmin,
  getAdminOverview,
  createVerifiedBusByAdmin,
  setBusVerificationStatus,
  deleteRegisteredBus,
  forceEndTrip,
  clearTripIncidentAdmin,
} = require('./services/adminService');

const app = express();
app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-secret'],
  })
);
app.use(express.json());

let io = null;

app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'lankatransit-api' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Driver Bus Registration & Shift Endpoints
app.get('/api/drivers/config', (req, res) => {
  res.json({ allowSelfRegister: isDriverSelfRegisterEnabled() });
});

app.post('/api/drivers/register', async (req, res) => {
  try {
    const result = await registerDriverBus(req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message, code: err.code });
  }
});

app.post('/api/drivers/login', async (req, res) => {
  try {
    const result = await loginDriverBus(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({
      error: err.message,
      code: err.code,
      retryAfterMinutes: err.retryAfterMinutes,
    });
  }
});

app.post('/api/drivers/start-trip', async (req, res) => {
  try {
    const result = await startDriverShift(req.body || {});
    if (result.created && result.trip) {
      io?.emit('trip_started', result.trip);
    }
    res.status(result.created ? 201 : 200).json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({
      error: err.message,
      code: err.code,
      retryAfterMinutes: err.retryAfterMinutes,
    });
  }
});

app.post('/api/drivers/end-trip', async (req, res) => {
  try {
    const result = await endDriverShift(req.body || {});
    io?.emit('trip_ended', { tripIds: [result.tripId] });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message, code: err.code });
  }
});

// Admin Email/Password Authentication & First-Admin Bootstrap
app.get('/api/admin/auth/status', async (req, res) => {
  try {
    const status = await getAdminAuthStatus();
    res.json(status);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message, code: err.code });
  }
});

app.post('/api/admin/auth/register', async (req, res) => {
  try {
    const result = await registerFirstAdmin(req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message, code: err.code });
  }
});

app.post('/api/admin/auth/login', async (req, res) => {
  try {
    const clientIp =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const result = await loginAdmin(req.body || {}, clientIp);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message, code: err.code });
  }
});

// Protected Admin Endpoints (require Bearer token or x-admin-secret)
app.get('/api/admin/overview', verifyAdminSecret, async (req, res) => {
  try {
    const data = await getAdminOverview();
    res.json(data);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.post('/api/admin/buses', verifyAdminSecret, async (req, res) => {
  try {
    const result = await createVerifiedBusByAdmin(req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message, code: err.code });
  }
});

app.post('/api/admin/buses/:busId/verify', verifyAdminSecret, async (req, res) => {
  try {
    const { isVerified = true } = req.body || {};
    const result = await setBusVerificationStatus(req.params.busId, isVerified);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.delete('/api/admin/buses/:busId', verifyAdminSecret, async (req, res) => {
  try {
    const result = await deleteRegisteredBus(req.params.busId);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.post('/api/admin/trips/:tripId/end', verifyAdminSecret, async (req, res) => {
  try {
    const result = await forceEndTrip(req.params.tripId);
    io?.emit('trip_ended', { tripIds: [result.tripId] });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.post('/api/admin/trips/:tripId/clear-incident', verifyAdminSecret, async (req, res) => {
  try {
    const result = await clearTripIncidentAdmin(req.params.tripId);
    io?.emit('incident_update', result);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Auto-match commuter onto a nearby active trip or create a new trip on the route
app.post('/api/trips/board', async (req, res) => {
  try {
    const { routeId, lat, lng, vehicleIdentifier, speed, direction, busType } =
      req.body || {};

    if (!routeId || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({
        error: 'routeId, numeric lat, and numeric lng are required.',
      });
    }

    const result = await findOrCreateTrip({
      routeId,
      lat,
      lng,
      vehicleIdentifier,
      speed,
      direction,
      busType,
    });

    if (result.created && result.trip) {
      io?.emit('trip_started', result.trip);
    }

    res.status(result.created ? 201 : 200).json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message, code: err.code });
  }
});

// REST live GPS ping endpoint (Vercel serverless compatible)
app.post('/api/trips/:tripId/ping', async (req, res) => {
  try {
    const { tripId } = req.params;
    const { lat, lng, speed, sessionId } = req.body || {};

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Numeric lat and lng are required.' });
    }

    const result = await processTelemetryPing({
      tripId,
      sessionId,
      lat,
      lng,
      speed,
    });

    if (result) {
      io?.to(`trip_${tripId}`).emit('telemetry_update', result);
    }

    res.json(result || { tripId, lat, lng, speed: speed || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// REST crowd vote endpoint (Vercel serverless compatible, 500m GPS proximity validated)
app.post('/api/trips/:tripId/vote', async (req, res) => {
  try {
    const { tripId } = req.params;
    const { crowdLevel, sessionId, lat, lng } = req.body || {};

    const result = await processCrowdVote({
      tripId,
      sessionId,
      crowdLevel,
      lat,
      lng,
    });

    io?.to(`trip_${tripId}`).emit('crowd_update', result);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    if (err.retryAfterSeconds) {
      res.set('Retry-After', String(err.retryAfterSeconds));
    }
    res.status(status).json({
      error: err.message,
      code: err.code,
      distanceMeters: err.distanceMeters,
      maxDistanceMeters: err.maxDistanceMeters,
      retryAfterSeconds: err.retryAfterSeconds,
      retryAfterMinutes: err.retryAfterMinutes,
      nextVoteAt: err.nextVoteAt,
      previousCrowdLevel: err.previousCrowdLevel,
    });
  }
});

// REST Traffic / Breakdown incident alert endpoint (500m GPS proximity validated)
app.post('/api/trips/:tripId/incident', async (req, res) => {
  try {
    const { tripId } = req.params;
    const { incidentType, sessionId, lat, lng } = req.body || {};

    const result = await processIncidentReport({
      tripId,
      sessionId,
      incidentType,
      lat,
      lng,
    });

    io?.emit('incident_update', result);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    if (err.retryAfterSeconds) {
      res.set('Retry-After', String(err.retryAfterSeconds));
    }
    res.status(status).json({
      error: err.message,
      code: err.code,
      distanceMeters: err.distanceMeters,
      maxDistanceMeters: err.maxDistanceMeters,
      retryAfterSeconds: err.retryAfterSeconds,
    });
  }
});

app.post('/api/trips/:tripId/checkout', async (req, res) => {
  try {
    const { tripId } = req.params;
    const { sessionId } = req.body || {};
    if (sessionId) {
      await removeCommuterFromTrip(tripId, sessionId);
      const updated = await syncTripAfterCheckout(tripId);
      io?.to(`trip_${tripId}`).emit('telemetry_update', updated);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Active trips list with direction & next-station ETA
app.get('/api/trips', async (req, res) => {
  try {
    await ensureRecentCleanup(io).catch(() => {});
    const directionFilter = String(req.query.direction || 'ALL').toUpperCase();

    const { data, error } = await supabase
      .from('active_trips')
      .select('*, routes(route_code, name, transit_type, origin, destination)')
      .eq('status', 'ACTIVE');

    if (error) return res.status(500).json({ error: error.message });

    const enriched = await Promise.all(
      (data || [])
        .map(enrichTripWithDirection)
        .filter((trip) => {
          if (
            directionFilter === DIRECTIONS.OUTBOUND ||
            directionFilter === DIRECTIONS.INBOUND
          ) {
            return trip.direction === directionFilter;
          }
          return true;
        })
        .map(async (trip) => {
          if (trip.current_lat == null || trip.current_lng == null || !trip.route_id) {
            return trip;
          }
          const eta = await calculateNextStationETA(
            trip.route_id,
            trip.current_lat,
            trip.current_lng,
            trip.current_speed_kmh || 0,
            trip.direction
          );
          return { ...trip, eta };
        })
    );

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Origin -> Destination route finder (direct + 1-transfer buses)
app.get('/api/routes/find', async (req, res) => {
  try {
    await ensureRecentCleanup(io).catch(() => {});
    const { origin, destination } = req.query;
    const result = await findRoutesBetweenStops({ origin, destination });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Historical peak-hour crowd prediction trends for a route
app.get('/api/routes/:routeId/crowd-trends', async (req, res) => {
  try {
    const { direction = 'ALL', days = '30' } = req.query;
    const result = await fetchRouteCrowdTrends({
      routeId: req.params.routeId,
      direction,
      days,
    });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Ordered stations for a single route
app.get('/api/routes/:routeId/stations', async (req, res) => {
  const { data, error } = await supabase.rpc('get_route_stations', {
    p_route_id: req.params.routeId,
  });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Cached OSRM road-aligned route geometry + ordered stations
app.get('/api/routes/:routeId/geometry', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1';
    const data = await getRouteGeometry(req.params.routeId, { forceRefresh });
    if (!data) {
      return res.status(404).json({ error: 'Route not found' });
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// All bus stops across routes
app.get('/api/stations', async (req, res) => {
  const { data, error } = await supabase
    .from('stations')
    .select('id, name, sequence_order, route_id, routes(route_code)')
    .order('sequence_order', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Approaching buses filtered for a specific bus stop & optional direction
app.get('/api/stops/:stationName/approaching', async (req, res) => {
  try {
    await ensureRecentCleanup(io).catch(() => {});
    const directionFilter = req.query.direction || 'ALL';
    const buses = await getApproachingBusesForStop(
      req.params.stationName,
      directionFilter
    );
    res.json(buses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// All transit routes
app.get('/api/routes', async (req, res) => {
  const { data, error } = await supabase
    .from('routes')
    .select('*')
    .order('route_code', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

if (require.main === module) {
  const server = http.createServer(app);
  io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  transitHandler(io);
  startTripCleanupJob(io);

  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => {
    console.log(`Transit Telemetry Server running on port ${PORT}`);
  });
}

module.exports = app;
