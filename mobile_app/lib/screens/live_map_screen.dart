import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import '../services/socket_service.dart';

class LiveMapScreen extends StatefulWidget {
  const LiveMapScreen({super.key});

  @override
  State<LiveMapScreen> createState() => _LiveMapScreenState();
}

class _LiveMapScreenState extends State<LiveMapScreen> {
  final SocketService _socketService = SocketService();
  final MapController _mapController = MapController();

  List<dynamic> _trips = [];
  List<dynamic> _routes = [];
  String _selectedRoute = 'ALL';
  List<dynamic> _allStops = [];
  String _selectedStop = 'ALL';
  Map<String, dynamic>? _focusedTrip;

  // routeId -> { 'routeCode': '138', 'points': List<LatLng>, 'stations': List<dynamic> }
  final Map<String, Map<String, dynamic>> _routeGeometries = {};

  @override
  void initState() {
    super.initState();
    _socketService.connect();
    _loadInitialData();
    _setupSocketListeners();
  }

  Future<void> _loadInitialData() async {
    try {
      final routesRes = await http.get(Uri.parse('${_socketService.serverUrl}/api/routes'));
      final stopsRes = await http.get(Uri.parse('${_socketService.serverUrl}/api/stations'));

      if (routesRes.statusCode == 200 && stopsRes.statusCode == 200) {
        setState(() {
          _routes = jsonDecode(routesRes.body);
          _allStops = jsonDecode(stopsRes.body);
        });
      }
      await _loadTrips();
    } catch (e) {
      debugPrint('Error loading initial data: $e');
    }
  }

  Future<void> _loadTrips() async {
    try {
      final url = _selectedStop == 'ALL'
          ? '${_socketService.serverUrl}/api/trips'
          : '${_socketService.serverUrl}/api/stops/${Uri.encodeComponent(_selectedStop)}/approaching';

      final res = await http.get(Uri.parse(url));
      if (res.statusCode == 200) {
        final List<dynamic> data = jsonDecode(res.body);
        setState(() => _trips = data);

        for (final trip in data) {
          _socketService.watchTrip(trip['id']);
          final routeId = trip['route_id'];
          if (routeId != null && !_routeGeometries.containsKey(routeId)) {
            await _fetchRouteGeometry(routeId, trip['routes']?['route_code'] ?? '');
          }
        }

        if (data.isNotEmpty && _focusedTrip == null) {
          setState(() => _focusedTrip = data[0]);
        }
      }
    } catch (e) {
      debugPrint('Error loading trips: $e');
    }
  }

  Future<void> _fetchRouteGeometry(String routeId, String routeCode) async {
    final stRes = await http.get(
      Uri.parse('${_socketService.serverUrl}/api/routes/$routeId/stations'),
    );
    if (stRes.statusCode == 200) {
      final List<dynamic> stData = jsonDecode(stRes.body);
      List<LatLng> roadPoints = stData
          .map((s) => LatLng((s['lat'] as num).toDouble(), (s['lng'] as num).toDouble()))
          .toList();

      if (stData.length >= 2) {
        try {
          final coordsString = stData.map((s) => '${s['lng']},${s['lat']}').join(';');
          final osrmRes = await http.get(
            Uri.parse(
              'https://router.project-osrm.org/route/v1/driving/$coordsString?overview=full&geometries=geojson',
            ),
          );
          if (osrmRes.statusCode == 200) {
            final osrmData = jsonDecode(osrmRes.body);
            final List<dynamic> coords = osrmData['routes'][0]['geometry']['coordinates'];
            roadPoints = coords
                .map((c) => LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble()))
                .toList();
          }
        } catch (e) {
          debugPrint('OSRM fallback: $e');
        }
      }

      setState(() {
        _routeGeometries[routeId] = {
          'routeCode': routeCode,
          'points': roadPoints,
          'stations': stData,
        };
      });
    }
  }

  void _setupSocketListeners() {
    _socketService.socket.on('telemetry_update', (data) {
      if (!mounted) return;
      _loadTrips();
    });

    _socketService.socket.on('crowd_update', (data) {
      if (!mounted) return;
      _loadTrips();
    });
  }

  Color _getRouteColor(String? code) {
    switch (code) {
      case '138':
        return Colors.blue.shade700;
      case '120':
        return Colors.purple.shade700;
      case '177':
        return Colors.deepOrange.shade700;
      default:
        return Colors.teal.shade700;
    }
  }

  Color _getCrowdColor(String? status) {
    switch (status) {
      case 'LOW':
        return Colors.green;
      case 'MODERATE':
        return Colors.amber.shade700;
      case 'HIGH':
        return Colors.deepOrange;
      case 'PACKED':
        return Colors.red;
      default:
        return Colors.blueGrey;
    }
  }

  @override
  Widget build(BuildContext context) {
    final filteredTrips = _selectedRoute == 'ALL'
        ? _trips
        : _trips.where((t) => t['routes']?['route_code'] == _selectedRoute).toList();

    final filteredStops = _selectedRoute == 'ALL'
        ? _allStops
        : _allStops.where((s) => s['routes']?['route_code'] == _selectedRoute).toList();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Colombo Multi-Route Radar'),
        backgroundColor: Colors.blue.shade900,
        foregroundColor: Colors.white,
        actions: [
          IconButton(icon: const Icon(Icons.refresh), onPressed: _loadTrips),
        ],
      ),
      body: Stack(
        children: [
          FlutterMap(
            mapController: _mapController,
            options: const MapOptions(
              initialCenter: LatLng(6.8650, 79.9250),
              initialZoom: 11.2,
            ),
            children: [
              TileLayer(
                urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.example.mobile_app',
              ),
              // Multi-Route Polylines
              PolylineLayer(
                polylines: _routeGeometries.values
                    .where((g) => _selectedRoute == 'ALL' || g['routeCode'] == _selectedRoute)
                    .map((g) => Polyline(
                          points: g['points'] as List<LatLng>,
                          color: _getRouteColor(g['routeCode']),
                          strokeWidth: 4.5,
                        ))
                    .toList(),
              ),
              // Station Pins & Bus Markers
              MarkerLayer(
                markers: [
                  ..._routeGeometries.values
                      .where((g) => _selectedRoute == 'ALL' || g['routeCode'] == _selectedRoute)
                      .expand((g) {
                    final List<dynamic> sts = g['stations'];
                    final color = _getRouteColor(g['routeCode']);
                    return sts.map((st) {
                      final bool isMyStop = st['name'] == _selectedStop;
                      return Marker(
                        point: LatLng(
                          (st['lat'] as num).toDouble(),
                          (st['lng'] as num).toDouble(),
                        ),
                        width: isMyStop ? 30 : 18,
                        height: isMyStop ? 30 : 18,
                        child: Tooltip(
                          message: '[${g['routeCode']}] ${st['name']}',
                          child: Container(
                            decoration: BoxDecoration(
                              color: isMyStop ? Colors.greenAccent : Colors.white,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: isMyStop ? Colors.green.shade900 : color,
                                width: 3,
                              ),
                            ),
                          ),
                        ),
                      );
                    });
                  }),
                  ...filteredTrips.where((t) => t['current_lat'] != null).map((trip) {
                    final routeCode = trip['routes']?['route_code'] ?? 'BUS';
                    return Marker(
                      point: LatLng(
                        (trip['current_lat'] as num).toDouble(),
                        (trip['current_lng'] as num).toDouble(),
                      ),
                      width: 85,
                      height: 38,
                      child: GestureDetector(
                        onTap: () {
                          setState(() => _focusedTrip = trip);
                          _mapController.move(
                            LatLng(
                              (trip['current_lat'] as num).toDouble(),
                              (trip['current_lng'] as num).toDouble(),
                            ),
                            13.0,
                          );
                        },
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(
                            color: _getRouteColor(routeCode),
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: Colors.white, width: 2),
                            boxShadow: const [
                              BoxShadow(color: Colors.black38, blurRadius: 6)
                            ],
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(Icons.directions_bus, color: Colors.white, size: 14),
                              const SizedBox(width: 4),
                              Text(
                                routeCode,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.bold,
                                  fontSize: 11,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }),
                ],
              ),
            ],
          ),

          // Top Route Filter Chips + Stop Selector
          Positioned(
            top: 10,
            left: 14,
            right: 14,
            child: Column(
              children: [
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      ChoiceChip(
                        label: const Text('All Routes'),
                        selected: _selectedRoute == 'ALL',
                        onSelected: (_) {
                          setState(() {
                            _selectedRoute = 'ALL';
                            _selectedStop = 'ALL';
                          });
                          _loadTrips();
                        },
                      ),
                      const SizedBox(width: 8),
                      ..._routes.map((r) {
                        final code = r['route_code'];
                        return Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text('Route $code'),
                            selected: _selectedRoute == code,
                            selectedColor: _getRouteColor(code).withOpacity(0.25),
                            onSelected: (_) {
                              setState(() {
                                _selectedRoute = code;
                                _selectedStop = 'ALL';
                              });
                              _loadTrips();
                            },
                          ),
                        );
                      }),
                    ],
                  ),
                ),
                const SizedBox(height: 6),
                Card(
                  elevation: 4,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: DropdownButtonHideUnderline(
                      child: DropdownButton<String>(
                        isExpanded: true,
                        value: _selectedStop,
                        items: [
                          const DropdownMenuItem(
                            value: 'ALL',
                            child: Text('All Bus Stops (Show All Buses)'),
                          ),
                          ...filteredStops.map<DropdownMenuItem<String>>((st) {
                            return DropdownMenuItem<String>(
                              value: st['name'],
                              child: Text('${st['name']} (${st['routes']?['route_code']})'),
                            );
                          }),
                        ],
                        onChanged: (val) {
                          if (val != null) {
                            setState(() => _selectedStop = val);
                            _loadTrips();
                          }
                        },
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Bottom Approaching Buses List
          Positioned(
            bottom: 16,
            left: 0,
            right: 0,
            height: 150,
            child: filteredTrips.isEmpty
                ? const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 16),
                    child: Card(
                      child: Center(child: Text('No active buses on this selection')),
                    ),
                  )
                : ListView.builder(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    itemCount: filteredTrips.length,
                    itemBuilder: (context, idx) {
                      final trip = filteredTrips[idx];
                      final stopEta = trip['stopEta'];
                      final routeCode = trip['routes']?['route_code'] ?? '';

                      return GestureDetector(
                        onTap: () {
                          if (trip['current_lat'] != null) {
                            _mapController.move(
                              LatLng(
                                (trip['current_lat'] as num).toDouble(),
                                (trip['current_lng'] as num).toDouble(),
                              ),
                              13.5,
                            );
                          }
                        },
                        child: Container(
                          width: 285,
                          margin: const EdgeInsets.symmetric(horizontal: 6),
                          child: Card(
                            elevation: 5,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(16),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                          vertical: 3,
                                        ),
                                        decoration: BoxDecoration(
                                          color: _getRouteColor(routeCode),
                                          borderRadius: BorderRadius.circular(8),
                                        ),
                                        child: Text(
                                          'Route $routeCode',
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontWeight: FontWeight.bold,
                                            fontSize: 11,
                                          ),
                                        ),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                          vertical: 3,
                                        ),
                                        decoration: BoxDecoration(
                                          color: _getCrowdColor(trip['crowd_status']),
                                          borderRadius: BorderRadius.circular(12),
                                        ),
                                        child: Text(
                                          trip['crowd_status'] ?? 'MODERATE',
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontSize: 11,
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  Text(
                                    trip['vehicle_identifier'],
                                    style: const TextStyle(
                                      fontWeight: FontWeight.bold,
                                      fontSize: 14,
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  if (stopEta != null)
                                    Text(
                                      'At ${stopEta['stationName']}: '
                                      '${stopEta['etaMinutes'] == 0 ? 'Now' : '${stopEta['etaMinutes']} min'}',
                                      style: const TextStyle(
                                        color: Colors.green,
                                        fontWeight: FontWeight.bold,
                                        fontSize: 12,
                                      ),
                                    )
                                  else
                                    Text(
                                      '${trip['routes']?['name'] ?? ''} • ${trip['current_speed_kmh'] ?? 0} km/h',
                                      style: TextStyle(
                                        color: Colors.grey.shade600,
                                        fontSize: 11,
                                      ),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}