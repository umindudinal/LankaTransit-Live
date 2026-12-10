import 'package:socket_io_client/socket_io_client.dart' as IO;

class SocketService {
  static final SocketService _instance = SocketService._internal();
  factory SocketService() => _instance;
  SocketService._internal();

  late IO.Socket socket;

  // Edge / Web සඳහා localhost (Android Emulator නම් 10.0.2.2 දාන්න)
  final String serverUrl = 'http://localhost:5000';

  void connect() {
    if (socketInitialized && socket.connected) return;
    socket = IO.io(serverUrl, <String, dynamic>{
      'transports': ['websocket'],
      'autoConnect': false,
    });
    socket.connect();
    socketInitialized = true;
  }

  bool socketInitialized = false;

  void watchTrip(String tripId) {
    socket.emit('watch_trip', tripId);
  }

  void checkInTrip(String tripId) {
    socket.emit('checkin_trip', tripId);
  }

  void sendLocationPing(String tripId, double lat, double lng, double speedKmh) {
    socket.emit('send_ping', {
      'tripId': tripId,
      'lat': lat,
      'lng': lng,
      'speed': speedKmh,
    });
  }

  void voteCrowd(String tripId, String crowdLevel) {
    socket.emit('vote_crowd', {
      'tripId': tripId,
      'crowdLevel': crowdLevel,
    });
  }

  void dispose() {
    if (socketInitialized) {
      socket.disconnect();
    }
  }
}