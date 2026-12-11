const supabase = require('../config/supabase');

const COLOMBO_ROUTES = [
  {
    route_code: '100',
    name: 'Pettah - Panadura (Galle Rd)',
    transit_type: 'BUS',
    origin: 'Pettah Central Bus Stand',
    destination: 'Panadura Bus Stand',
    stations: [
      { name: 'Pettah', lat: 6.9344, lng: 79.8546 },
      { name: 'Galle Face', lat: 6.9266, lng: 79.8435 },
      { name: 'Kollupitiya', lat: 6.9102, lng: 79.8501 },
      { name: 'Bambalapitiya', lat: 6.8933, lng: 79.8556 },
      { name: 'Wellawatta', lat: 6.8744, lng: 79.8614 },
      { name: 'Dehiwala', lat: 6.8518, lng: 79.8659 },
      { name: 'Mount Lavinia', lat: 6.8332, lng: 79.8674 },
      { name: 'Ratmalana', lat: 6.8160, lng: 79.8820 },
      { name: 'Rawathawatta', lat: 6.7909, lng: 79.8869 },
      { name: 'Moratuwa', lat: 6.7730, lng: 79.8815 },
      { name: 'Gorakana', lat: 6.7635, lng: 79.8991 },
      { name: 'Egoda Uyana', lat: 6.7350, lng: 79.8942 },
      { name: 'Panadura', lat: 6.7132, lng: 79.9026 },
    ],
  },
  {
    route_code: '154',
    name: 'Kiribathgoda - Angulana',
    transit_type: 'BUS',
    origin: 'Kiribathgoda Bus Stand',
    destination: 'Angulana',
    stations: [
      { name: 'Kiribathgoda', lat: 6.9781, lng: 79.9274 },
      { name: 'Thorana Junction', lat: 6.9669, lng: 79.8998 },
      { name: 'Peliyagoda', lat: 6.9685, lng: 79.8836 },
      { name: 'Orugodawatta', lat: 6.9451, lng: 79.8815 },
      { name: 'Dematagoda', lat: 6.9354, lng: 79.8806 },
      { name: 'Borella', lat: 6.9177, lng: 79.8742 },
      { name: 'Thummulla', lat: 6.8974, lng: 79.8599 },
      { name: 'Bambalapitiya', lat: 6.8933, lng: 79.8556 },
      { name: 'Wellawatta', lat: 6.8744, lng: 79.8614 },
      { name: 'Dehiwala', lat: 6.8518, lng: 79.8659 },
      { name: 'Mount Lavinia', lat: 6.8332, lng: 79.8674 },
      { name: 'Ratmalana', lat: 6.8160, lng: 79.8820 },
      { name: 'Angulana', lat: 6.7993, lng: 79.8720 },
    ],
  },
  {
    route_code: '190',
    name: 'Pettah - Meegoda (Malabe Rd)',
    transit_type: 'BUS',
    origin: 'Pettah Central Bus Stand',
    destination: 'Meegoda',
    stations: [
      { name: 'Pettah', lat: 6.9344, lng: 79.8546 },
      { name: 'Maradana', lat: 6.9237, lng: 79.8585 },
      { name: 'Borella', lat: 6.9177, lng: 79.8742 },
      { name: 'Rajagiriya', lat: 6.9174, lng: 79.8896 },
      { name: 'Battaramulla', lat: 6.8980, lng: 79.9223 },
      { name: 'Koswatta', lat: 6.9082, lng: 79.9301 },
      { name: 'Thalahena', lat: 6.9145, lng: 79.9508 },
      { name: 'Malabe', lat: 6.9061, lng: 79.9696 },
      { name: 'Hokandara', lat: 6.8803, lng: 79.9667 },
      { name: 'Athurugiriya', lat: 6.8735, lng: 79.9985 },
      { name: 'Godagama', lat: 6.8410, lng: 80.0150 },
      { name: 'Meegoda', lat: 6.8479, lng: 80.0484 },
    ],
  },
  {
    route_code: '174',
    name: 'Borella - Kottawa (Thalawathugoda Rd)',
    transit_type: 'BUS',
    origin: 'Borella',
    destination: 'Kottawa Bus Stand',
    stations: [
      { name: 'Borella', lat: 6.9177, lng: 79.8742 },
      { name: 'Rajagiriya', lat: 6.9174, lng: 79.8896 },
      { name: 'Battaramulla', lat: 6.8980, lng: 79.9223 },
      { name: 'Pelawatta', lat: 6.8932, lng: 79.9377 },
      { name: 'Thalawathugoda', lat: 6.8763, lng: 79.9354 },
      { name: 'Pannipitiya', lat: 6.8500, lng: 79.9500 },
      { name: 'Polwatta', lat: 6.8433, lng: 79.9553 },
      { name: 'Kottawa', lat: 6.8382, lng: 79.9588 },
    ],
  },
  {
    route_code: '255',
    name: 'Kottawa - Mount Lavinia (Piliyandala Rd)',
    transit_type: 'BUS',
    origin: 'Kottawa Bus Stand',
    destination: 'Mount Lavinia',
    stations: [
      { name: 'Kottawa', lat: 6.8382, lng: 79.9588 },
      { name: 'Siddamulla', lat: 6.8233, lng: 79.9586 },
      { name: 'Kudamaduwa', lat: 6.8058, lng: 79.9600 },
      { name: 'Mawiththara', lat: 6.8039, lng: 79.9406 },
      { name: 'Miriswatta', lat: 6.7956, lng: 79.9325 },
      { name: 'Piliyandala', lat: 6.7836, lng: 79.9305 },
      { name: 'Suwarapola', lat: 6.7965, lng: 79.9128 },
      { name: 'Katubedda', lat: 6.8003, lng: 79.8975 },
      { name: 'Ratmalana', lat: 6.8160, lng: 79.8820 },
      { name: 'Mount Lavinia', lat: 6.8332, lng: 79.8674 },
    ],
  },
  {
    route_code: '280',
    name: 'Maharagama - Horana (via Moragahahena)',
    transit_type: 'BUS',
    origin: 'Maharagama Bus Stand',
    destination: 'Horana Bus Station',
    stations: [
      { name: 'Maharagama', lat: 6.8480, lng: 79.9265 },
      { name: 'Pannipitiya', lat: 6.8462, lng: 79.9448 },
      { name: 'Kottawa', lat: 6.8382, lng: 79.9588 },
      { name: 'Dolekade', lat: 6.8290, lng: 79.9760 },
      { name: 'Diyagama', lat: 6.8104, lng: 79.9954 },
      { name: 'Kiriwaththuduwa', lat: 6.8000, lng: 79.9900 },
      { name: 'Moragahahena', lat: 6.7840, lng: 80.0514 },
      { name: 'Horana', lat: 6.7143, lng: 80.0592 },
    ],
  },
];

async function seedRoutes() {
  for (const routeDef of COLOMBO_ROUTES) {
    const { data: existing, error: lookupError } = await supabase
      .from('routes')
      .select('id, route_code')
      .eq('route_code', routeDef.route_code)
      .maybeSingle();

    if (lookupError) {
      throw new Error(`Lookup failed for route ${routeDef.route_code}: ${lookupError.message}`);
    }

    let routeId = existing?.id;

    if (!routeId) {
      const { data: insertedRoute, error: routeError } = await supabase
        .from('routes')
        .insert({
          route_code: routeDef.route_code,
          name: routeDef.name,
          transit_type: routeDef.transit_type,
          origin: routeDef.origin,
          destination: routeDef.destination,
        })
        .select('id')
        .single();

      if (routeError) {
        throw new Error(`Insert failed for route ${routeDef.route_code}: ${routeError.message}`);
      }
      routeId = insertedRoute.id;
    } else {
      const { count } = await supabase
        .from('stations')
        .select('id', { count: 'exact', head: true })
        .eq('route_id', routeId);

      if (count >= routeDef.stations.length) {
        console.log(`Route ${routeDef.route_code} already has ${count} stations, skipping.`);
        continue;
      }

      const { error: deleteError } = await supabase
        .from('stations')
        .delete()
        .eq('route_id', routeId);

      if (deleteError) {
        throw new Error(
          `Failed clearing old stations for ${routeDef.route_code}: ${deleteError.message}`
        );
      }
    }

    const stationRows = routeDef.stations.map((st, idx) => ({
      route_id: routeId,
      name: st.name,
      sequence_order: idx + 1,
      location: `SRID=4326;POINT(${st.lng} ${st.lat})`,
    }));

    const { error: stationsError } = await supabase.from('stations').insert(stationRows);
    if (stationsError) {
      throw new Error(
        `Station insert failed for route ${routeDef.route_code}: ${stationsError.message}`
      );
    }

    console.log(
      `Synced Route ${routeDef.route_code} (${routeDef.name}) with ${stationRows.length} stations.`
    );
  }
}

seedRoutes()
  .then(() => {
    console.log('Done seeding Colombo routes.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
