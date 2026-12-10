const { io } = require('socket.io-client');

// Supabase එකෙන් ලැබුණු Route 120 බස් එකේ UUID එක මෙතනට දාන්න
const TRIP_ID = 'PASTE_YOUR_120_TRIP_UUID_HERE';

const socket = io('http://localhost:5000');

// Colombo (Olcott Mawatha) සිට Horana Bus Station දක්වා B84 Waypoints
const route120Waypoints = [
  { lat: 6.9348, lng: 79.8562, speed: 18 }, // Pettah (Olcott Mawatha)
  { lat: 6.9158, lng: 79.8632, speed: 24 }, // Town Hall
  { lat: 6.8965, lng: 79.8595, speed: 26 }, // Thummulla
  { lat: 6.8798, lng: 79.8748, speed: 28 }, // Pamankada
  { lat: 6.8665, lng: 79.8855, speed: 22 }, // Kohuwala
  { lat: 6.8415, lng: 79.9022, speed: 30 }, // Boralesgamuwa
  { lat: 6.8015, lng: 79.9225, speed: 25 }, // Piliyandala
  { lat: 6.7955, lng: 79.9465, speed: 32 }, // Kesbewa
  { lat: 6.7895, lng: 79.9745, speed: 38 }, // Polgasowita
  { lat: 6.7825, lng: 79.9925, speed: 40 }, // Kahathuduwa
  { lat: 6.7625, lng: 80.0145, speed: 42 }, // Gonapola
  { lat: 6.7385, lng: 80.0365, speed: 35 }, // Pokunuwita
  { lat: 6.7158, lng: 80.0628, speed: 15 }, // Horana Bus Station
];

let index = 0;

socket.on('connect', () => {
  console.log('Route 120 Simulator connected:', socket.id);
  socket.emit('checkin_trip', TRIP_ID);

  setInterval(() => {
    const point = route120Waypoints[index % route120Waypoints.length];
    console.log(`Sending 120 ping [${index + 1}]:`, point);

    socket.emit('send_ping', {
      tripId: TRIP_ID,
      lat: point.lat,
      lng: point.lng,
      speed: point.speed,
    });

    index++;
  }, 3000);
});