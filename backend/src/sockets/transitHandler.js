const {
  removeCommuter,
  removeCommuterFromTrip,
} = require('../services/telemetryAggregator');
const {
  processTelemetryPing,
  processCrowdVote,
  processIncidentReport,
  syncTripAfterCheckout,
} = require('../services/transitService');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);

    socket.on('watch_trip', (tripId) => {
      socket.join(`trip_${tripId}`);
    });

    socket.on('checkin_trip', (tripId) => {
      socket.tripId = tripId;
      socket.join(`trip_${tripId}`);
    });

    socket.on('send_ping', async ({ tripId, lat, lng, speed }) => {
      try {
        const result = await processTelemetryPing({
          tripId,
          sessionId: socket.id,
          lat,
          lng,
          speed,
        });
        if (result?.autoCheckedOut) {
          socket.tripId = null;
          socket.emit('auto_checked_out', result);
        }
        if (result) {
          io.to(`trip_${tripId}`).emit('telemetry_update', result);
        }
      } catch (err) {
        console.error('❌ Telemetry Ping Error:', err.message);
      }
    });

    socket.on('vote_crowd', async ({ tripId, sessionId, crowdLevel, lat, lng }) => {
      try {
        const result = await processCrowdVote({
          tripId,
          sessionId: sessionId || socket.id,
          crowdLevel,
          lat,
          lng,
        });
        io.to(`trip_${tripId}`).emit('crowd_update', result);
      } catch (err) {
        socket.emit('vote_error', {
          error: err.message,
          code: err.code,
          distanceMeters: err.distanceMeters,
          retryAfterSeconds: err.retryAfterSeconds,
          retryAfterMinutes: err.retryAfterMinutes,
          nextVoteAt: err.nextVoteAt,
        });
        console.error('❌ Crowd Vote Error:', err.message);
      }
    });

    socket.on('report_incident', async ({ tripId, sessionId, incidentType, lat, lng }) => {
      try {
        const result = await processIncidentReport({
          tripId,
          sessionId: sessionId || socket.id,
          incidentType,
          lat,
          lng,
        });
        io.emit('incident_update', result);
      } catch (err) {
        socket.emit('incident_error', {
          error: err.message,
          code: err.code,
          distanceMeters: err.distanceMeters,
          retryAfterSeconds: err.retryAfterSeconds,
        });
      }
    });

    socket.on('disconnect', async () => {
      if (socket.tripId) {
        removeCommuter(socket.tripId, socket.id);
        await removeCommuterFromTrip(socket.tripId, socket.id).catch(() => {});
        await syncTripAfterCheckout(socket.tripId).catch(() => {});
      }
      console.log(`Client disconnected: ${socket.id}`);
    });
  });
};
