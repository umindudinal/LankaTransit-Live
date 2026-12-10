const geolib = require('geolib');

// Active trip pings memory store: { tripId: Map<socketId, { lat, lng, speed, timestamp }> }
const activeTripPings = new Map();

function addCommuterPing(tripId, socketId, data) {
  if (!activeTripPings.has(tripId)) {
    activeTripPings.set(tripId, new Map());
  }
  const tripMap = activeTripPings.get(tripId);
  tripMap.set(socketId, {
    latitude: data.lat,
    longitude: data.lng,
    speed: data.speed || 0,
    timestamp: Date.now(),
  });
}

function removeCommuter(tripId, socketId) {
  if (activeTripPings.has(tripId)) {
    activeTripPings.get(tripId).delete(socketId);
    if (activeTripPings.get(tripId).size === 0) {
      activeTripPings.delete(tripId);
    }
  }
}

function calculateAggregatedTelemetry(tripId) {
  const tripMap = activeTripPings.get(tripId);
  if (!tripMap || tripMap.size === 0) return null;

  const now = Date.now();
  const validPings = [];

  // තත්පර 45කට වඩා පරණ pings අයින් කරන්න
  for (const [socketId, ping] of tripMap.entries()) {
    if (now - ping.timestamp > 45000) {
      tripMap.delete(socketId);
    } else {
      validPings.push(ping);
    }
  }

  if (validPings.length === 0) return null;

  // මුලින්ම සියලු points වල මධ්‍ය ලක්ෂ්‍යය (Initial Center) ගන්න
  const initialCenter = geolib.getCenter(validPings);

  // Initial center එකේ සිට මීටර් 300ක් ඇතුළත ඉන්න අය විතරක් තෝරගන්න (Outlier filtering)
  const filteredPings = validPings.filter((ping) => {
    const distance = geolib.getDistance(initialCenter, ping);
    return distance <= 300;
  });

  const finalPings = filteredPings.length > 0 ? filteredPings : validPings;
  const accurateCenter = geolib.getCenter(finalPings);

  const avgSpeed =
    finalPings.reduce((sum, p) => sum + p.speed, 0) / finalPings.length;

  return {
    lat: accurateCenter.latitude,
    lng: accurateCenter.longitude,
    speed: Math.round(avgSpeed * 10) / 10,
    commuterCount: finalPings.length,
  };
}

module.exports = {
  addCommuterPing,
  removeCommuter,
  calculateAggregatedTelemetry,
};