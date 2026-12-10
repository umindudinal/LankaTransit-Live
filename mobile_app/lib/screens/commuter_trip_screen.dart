import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import '../services/socket_service.dart';

class CommuterTripScreen extends StatefulWidget {
  const CommuterTripScreen({super.key});

  @override
  State<CommuterTripScreen> createState() => _CommuterTripScreenState();
}

class _CommuterTripScreenState extends State<CommuterTripScreen> {
  final SocketService _socketService = SocketService();
  List<dynamic> _activeTrips = [];
  String? _selectedTripId;
  bool _isCheckedIn = false;
  String _selectedCrowd = 'MODERATE';
  StreamSubscription<Position>? _positionStream;
  String _statusText = 'Select a bus or train to check in';

  @override
  void initState() {
    super.initState();
    _socketService.connect();
    _fetchActiveTrips();
  }

  Future<void> _fetchActiveTrips() async {
    try {
      final res = await http.get(Uri.parse('${_socketService.serverUrl}/api/trips'));
      if (res.statusCode == 200) {
        setState(() {
          _activeTrips = jsonDecode(res.body);
          if (_activeTrips.isNotEmpty) {
            _selectedTripId = _activeTrips[0]['id'];
          }
        });
      }
    } catch (e) {
      setState(() => _statusText = 'Error connecting to server: $e');
    }
  }

  Future<void> _toggleCheckIn() async {
    if (_selectedTripId == null) return;

    if (_isCheckedIn) {
      await _positionStream?.cancel();
      setState(() {
        _isCheckedIn = false;
        _statusText = 'Checked out from trip.';
      });
      return;
    }

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.denied) return;
    }

    _socketService.checkInTrip(_selectedTripId!);

    const LocationSettings locationSettings = LocationSettings(
      accuracy: LocationAccuracy.high,
      distanceFilter: 10, // මීටර් 10කින් location වෙනස් වෙද්දී ping යවන්න
    );

    _positionStream = Geolocator.getPositionStream(locationSettings: locationSettings)
        .listen((Position position) {
      double speedKmh = (position.speed * 3.6); // m/s to km/h
      _socketService.sendLocationPing(
        _selectedTripId!,
        position.latitude,
        position.longitude,
        speedKmh < 0 ? 0 : speedKmh,
      );

      setState(() {
        _statusText =
            'Live GPS Pinging: ${position.latitude.toStringAsFixed(4)}, ${position.longitude.toStringAsFixed(4)}';
      });
    });

    setState(() {
      _isCheckedIn = true;
      _statusText = 'Checked in! Sharing live telemetry...';
    });
  }

  void _submitCrowdVote(String level) {
    if (_selectedTripId == null) return;
    setState(() => _selectedCrowd = level);
    _socketService.voteCrowd(_selectedTripId!, level);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Crowd status voted: $level')),
    );
  }

  @override
  void dispose() {
    _positionStream?.cancel();
    _socketService.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('LankaTransit Commuter'),
        backgroundColor: Colors.blue.shade800,
        foregroundColor: Colors.white,
      ),
      body: Padding(
        padding: const EdgeInsets.all(20.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Active Route / Vehicle',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              value: _selectedTripId,
              decoration: const InputDecoration(border: OutlineInputBorder()),
              items: _activeTrips.map<DropdownMenuItem<String>>((trip) {
                return DropdownMenuItem<String>(
                  value: trip['id'],
                  child: Text('${trip['routes']['route_code']} - ${trip['vehicle_identifier']}'),
                );
              }).toList(),
              onChanged: _isCheckedIn
                  ? null
                  : (val) => setState(() => _selectedTripId = val),
            ),
            const SizedBox(height: 24),
            ElevatedButton.icon(
              onPressed: _toggleCheckIn,
              icon: Icon(_isCheckedIn ? Icons.stop_circle : Icons.my_location),
              label: Text(_isCheckedIn ? 'Stop Sharing (Check Out)' : 'Board & Share Live GPS'),
              style: ElevatedButton.styleFrom(
                backgroundColor: _isCheckedIn ? Colors.red : Colors.blue.shade700,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 16),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              _statusText,
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.grey.shade700, fontSize: 13),
            ),
            const Divider(height: 40),
            const Text(
              'How crowded is it inside?',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: ['LOW', 'MODERATE', 'HIGH', 'PACKED'].map((level) {
                final isSelected = _selectedCrowd == level;
                return ChoiceChip(
                  label: Text(level),
                  selected: isSelected,
                  selectedColor: Colors.blue.shade200,
                  onSelected: (_) => _submitCrowdVote(level),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
  }
}