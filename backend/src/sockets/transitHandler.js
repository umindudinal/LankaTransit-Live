const supabase = require('../config/supabase');
const {
  addCommuterPing,
  removeCommuter,
  calculateAggregatedTelemetry,
} = require('../services/telemetryAggregator');
const { calculateNextStationETA } = require('../services/etaCalculator');

// Trip ID එකට අදාළ Route ID එක cache කරගන්න
const tripRouteCache = new Map();

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);

    // 1. User කෙනෙක් trip එකක් watch කරන්න join වීම
    socket.on('watch_trip', (tripId) => {
      socket.join(`trip_${tripId}`);
    });

    // 2. Bus/Train එක ඇතුළේ ඉන්න commuter කෙනෙක් Check-in වීම
    socket.on('checkin_trip', (tripId) => {
      socket.tripId = tripId;
      socket.join(`trip_${tripId}`);
    });

    // 3. Commuter ගෙන් live GPS ping එකක් ලැබීම
    socket.on('send_ping', async ({ tripId, lat, lng, speed }) => {
      addCommuterPing(tripId, socket.id, { lat, lng, speed });

      const aggregated = calculateAggregatedTelemetry(tripId);
      if (!aggregated) return;

      // Trip එකට අදාළ route_id එක cache එකෙන් හෝ DB එකෙන් ගන්න
      let routeId = tripRouteCache.get(tripId);
      if (!routeId) {
        const { data: tripData } = await supabase
          .from('active_trips')
          .select('route_id')
          .eq('id', tripId)
          .single();

        if (tripData?.route_id) {
          routeId = tripData.route_id;
          tripRouteCache.set(tripId, routeId);
        }
      }

      // Next Station ETA ගණනය කිරීම
      let etaInfo = null;
      if (routeId) {
        etaInfo = await calculateNextStationETA(
          routeId,
          aggregated.lat,
          aggregated.lng,
          aggregated.speed
        );
      }

      // Map එක බලන් ඉන්න අයට live location + speed + ETA broadcast කරන්න
      io.to(`trip_${tripId}`).emit('telemetry_update', {
        tripId,
        ...aggregated,
        eta: etaInfo,
      });

      // Supabase database එක update කරන්න
      const { data, error } = await supabase
        .from('active_trips')
        .update({
          current_lat: aggregated.lat,
          current_lng: aggregated.lng,
          current_speed_kmh: aggregated.speed,
          active_commuters_count: aggregated.commuterCount,
          last_updated: new Date().toISOString(),
        })
        .eq('id', tripId)
        .select();

      if (error) {
        console.error('❌ Supabase Update Error:', error.message);
      } else {
        console.log(
          `✅ DB Updated | Lat: ${aggregated.lat}, Lng: ${aggregated.lng}` +
            (etaInfo ? ` | Next: ${etaInfo.nextStationName} (${etaInfo.etaMinutes} min)` : '')
        );
      }
    });

    // 4. Crowd density vote එකක් ලැබීම ('LOW', 'MODERATE', 'HIGH', 'PACKED')
    socket.on('vote_crowd', async ({ tripId, crowdLevel }) => {
      const { error: insertError } = await supabase.from('crowd_votes').insert({
        trip_id: tripId,
        user_session_id: socket.id,
        crowd_level: crowdLevel,
      });

      if (insertError) {
        console.error('❌ Crowd Vote Insert Error:', insertError.message);
        return;
      }

      const fifteenMinsAgo = new Date(Date.now() - 15 * 60000).toISOString();
      const { data: recentVotes } = await supabase
        .from('crowd_votes')
        .select('crowd_level')
        .eq('trip_id', tripId)
        .gte('voted_at', fifteenMinsAgo);

      if (recentVotes && recentVotes.length > 0) {
        const counts = recentVotes.reduce((acc, v) => {
          acc[v.crowd_level] = (acc[v.crowd_level] || 0) + 1;
          return acc;
        }, {});

        const dominantCrowd = Object.keys(counts).reduce((a, b) =>
          counts[a] > counts[b] ? a : b
        );

        await supabase
          .from('active_trips')
          .update({ crowd_status: dominantCrowd })
          .eq('id', tripId);

        io.to(`trip_${tripId}`).emit('crowd_update', {
          tripId,
          crowdStatus: dominantCrowd,
        });
      }
    });

    socket.on('disconnect', () => {
      if (socket.tripId) {
        removeCommuter(socket.tripId, socket.id);
      }
      console.log(`Client disconnected: ${socket.id}`);
    });
  });
};