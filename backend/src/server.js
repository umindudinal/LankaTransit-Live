const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const supabase = require('./config/supabase');
const transitHandler = require('./sockets/transitHandler');
const { getApproachingBusesForStop } = require('./services/etaCalculator');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Socket.io handlers initialize කරන්න
transitHandler(io);

// Active trips list එක ගන්න REST endpoint එක
app.get('/api/trips', async (req, res) => {
  const { data, error } = await supabase
    .from('active_trips')
    .select('*, routes(route_code, name, transit_type, origin, destination)')
    .eq('status', 'ACTIVE');

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Route එකක stations list එක ගන්න endpoint එක
app.get('/api/routes/:routeId/stations', async (req, res) => {
  const { data, error } = await supabase.rpc('get_route_stations', {
    p_route_id: req.params.routeId,
  });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// සියලුම Bus Halts list එක ගන්න (Dropdown එකට)
app.get('/api/stations', async (req, res) => {
  const { data, error } = await supabase
    .from('stations')
    .select('id, name, sequence_order, route_id, routes(route_code)')
    .order('sequence_order', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// තෝරගත්ත Bus Halt එකට එන බස් ටික විතරක් filter කරලා ETA එක්ක ගන්න
app.get('/api/stops/:stationName/approaching', async (req, res) => {
  try {
    const buses = await getApproachingBusesForStop(req.params.stationName);
    res.json(buses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// සියලුම Routes list එක ගන්න
app.get('/api/routes', async (req, res) => {
  const { data, error } = await supabase
    .from('routes')
    .select('*')
    .order('route_code', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Transit Telemetry Server running on port ${PORT}`);
});