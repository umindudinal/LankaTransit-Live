-- Seed script for major Colombo Bus Routes: 100, 154, 190, 174, 255
-- Run in Supabase SQL Editor. Idempotent per route_code.

DO $$
DECLARE
  v_route_id uuid;
BEGIN
  -- 1. Route 100: Pettah - Panadura (Galle Rd)
  SELECT id INTO v_route_id FROM routes WHERE route_code = '100' LIMIT 1;
  IF v_route_id IS NULL THEN
    INSERT INTO routes (route_code, name, transit_type, origin, destination)
    VALUES ('100', 'Pettah - Panadura (Galle Rd)', 'BUS', 'Pettah Central Bus Stand', 'Panadura Bus Stand')
    RETURNING id INTO v_route_id;
  ELSE
    DELETE FROM stations WHERE route_id = v_route_id;
  END IF;

  INSERT INTO stations (route_id, name, sequence_order, location) VALUES
    (v_route_id, 'Pettah', 1, ST_SetSRID(ST_MakePoint(79.8546, 6.9344), 4326)),
    (v_route_id, 'Galle Face', 2, ST_SetSRID(ST_MakePoint(79.8435, 6.9266), 4326)),
    (v_route_id, 'Kollupitiya', 3, ST_SetSRID(ST_MakePoint(79.8501, 6.9102), 4326)),
    (v_route_id, 'Bambalapitiya', 4, ST_SetSRID(ST_MakePoint(79.8556, 6.8933), 4326)),
    (v_route_id, 'Wellawatta', 5, ST_SetSRID(ST_MakePoint(79.8614, 6.8744), 4326)),
    (v_route_id, 'Dehiwala', 6, ST_SetSRID(ST_MakePoint(79.8659, 6.8518), 4326)),
    (v_route_id, 'Mount Lavinia', 7, ST_SetSRID(ST_MakePoint(79.8674, 6.8332), 4326)),
    (v_route_id, 'Ratmalana', 8, ST_SetSRID(ST_MakePoint(79.8820, 6.8160), 4326)),
    (v_route_id, 'Rawathawatta', 9, ST_SetSRID(ST_MakePoint(79.8869, 6.7909), 4326)),
    (v_route_id, 'Moratuwa', 10, ST_SetSRID(ST_MakePoint(79.8815, 6.7730), 4326)),
    (v_route_id, 'Gorakana', 11, ST_SetSRID(ST_MakePoint(79.8991, 6.7635), 4326)),
    (v_route_id, 'Egoda Uyana', 12, ST_SetSRID(ST_MakePoint(79.8942, 6.7350), 4326)),
    (v_route_id, 'Panadura', 13, ST_SetSRID(ST_MakePoint(79.9026, 6.7132), 4326));

  -- 2. Route 154: Kiribathgoda - Angulana
  SELECT id INTO v_route_id FROM routes WHERE route_code = '154' LIMIT 1;
  IF v_route_id IS NULL THEN
    INSERT INTO routes (route_code, name, transit_type, origin, destination)
    VALUES ('154', 'Kiribathgoda - Angulana', 'BUS', 'Kiribathgoda Bus Stand', 'Angulana')
    RETURNING id INTO v_route_id;
  ELSE
    DELETE FROM stations WHERE route_id = v_route_id;
  END IF;

  INSERT INTO stations (route_id, name, sequence_order, location) VALUES
    (v_route_id, 'Kiribathgoda', 1, ST_SetSRID(ST_MakePoint(79.9274, 6.9781), 4326)),
    (v_route_id, 'Thorana Junction', 2, ST_SetSRID(ST_MakePoint(79.8998, 6.9669), 4326)),
    (v_route_id, 'Peliyagoda', 3, ST_SetSRID(ST_MakePoint(79.8836, 6.9685), 4326)),
    (v_route_id, 'Orugodawatta', 4, ST_SetSRID(ST_MakePoint(79.8815, 6.9451), 4326)),
    (v_route_id, 'Dematagoda', 5, ST_SetSRID(ST_MakePoint(79.8806, 6.9354), 4326)),
    (v_route_id, 'Borella', 6, ST_SetSRID(ST_MakePoint(79.8742, 6.9177), 4326)),
    (v_route_id, 'Thummulla', 7, ST_SetSRID(ST_MakePoint(79.8599, 6.8974), 4326)),
    (v_route_id, 'Bambalapitiya', 8, ST_SetSRID(ST_MakePoint(79.8556, 6.8933), 4326)),
    (v_route_id, 'Wellawatta', 9, ST_SetSRID(ST_MakePoint(79.8614, 6.8744), 4326)),
    (v_route_id, 'Dehiwala', 10, ST_SetSRID(ST_MakePoint(79.8659, 6.8518), 4326)),
    (v_route_id, 'Mount Lavinia', 11, ST_SetSRID(ST_MakePoint(79.8674, 6.8332), 4326)),
    (v_route_id, 'Ratmalana', 12, ST_SetSRID(ST_MakePoint(79.8820, 6.8160), 4326)),
    (v_route_id, 'Angulana', 13, ST_SetSRID(ST_MakePoint(79.8720, 6.7993), 4326));

  -- 3. Route 190: Pettah - Meegoda (Malabe Rd)
  SELECT id INTO v_route_id FROM routes WHERE route_code = '190' LIMIT 1;
  IF v_route_id IS NULL THEN
    INSERT INTO routes (route_code, name, transit_type, origin, destination)
    VALUES ('190', 'Pettah - Meegoda (Malabe Rd)', 'BUS', 'Pettah Central Bus Stand', 'Meegoda')
    RETURNING id INTO v_route_id;
  ELSE
    DELETE FROM stations WHERE route_id = v_route_id;
  END IF;

  INSERT INTO stations (route_id, name, sequence_order, location) VALUES
    (v_route_id, 'Pettah', 1, ST_SetSRID(ST_MakePoint(79.8546, 6.9344), 4326)),
    (v_route_id, 'Maradana', 2, ST_SetSRID(ST_MakePoint(79.8585, 6.9237), 4326)),
    (v_route_id, 'Borella', 3, ST_SetSRID(ST_MakePoint(79.8742, 6.9177), 4326)),
    (v_route_id, 'Rajagiriya', 4, ST_SetSRID(ST_MakePoint(79.8896, 6.9174), 4326)),
    (v_route_id, 'Battaramulla', 5, ST_SetSRID(ST_MakePoint(79.9223, 6.8980), 4326)),
    (v_route_id, 'Koswatta', 6, ST_SetSRID(ST_MakePoint(79.9301, 6.9082), 4326)),
    (v_route_id, 'Thalahena', 7, ST_SetSRID(ST_MakePoint(79.9508, 6.9145), 4326)),
    (v_route_id, 'Malabe', 8, ST_SetSRID(ST_MakePoint(79.9696, 6.9061), 4326)),
    (v_route_id, 'Hokandara', 9, ST_SetSRID(ST_MakePoint(79.9667, 6.8803), 4326)),
    (v_route_id, 'Athurugiriya', 10, ST_SetSRID(ST_MakePoint(79.9985, 6.8735), 4326)),
    (v_route_id, 'Godagama', 11, ST_SetSRID(ST_MakePoint(80.0150, 6.8410), 4326)),
    (v_route_id, 'Meegoda', 12, ST_SetSRID(ST_MakePoint(80.0484, 6.8479), 4326));

  -- 4. Route 174: Borella - Kottawa
  SELECT id INTO v_route_id FROM routes WHERE route_code = '174' LIMIT 1;
  IF v_route_id IS NULL THEN
    INSERT INTO routes (route_code, name, transit_type, origin, destination)
    VALUES ('174', 'Borella - Kottawa (Thalawathugoda Rd)', 'BUS', 'Borella', 'Kottawa Bus Stand')
    RETURNING id INTO v_route_id;
  ELSE
    DELETE FROM stations WHERE route_id = v_route_id;
  END IF;

  INSERT INTO stations (route_id, name, sequence_order, location) VALUES
    (v_route_id, 'Borella', 1, ST_SetSRID(ST_MakePoint(79.8742, 6.9177), 4326)),
    (v_route_id, 'Rajagiriya', 2, ST_SetSRID(ST_MakePoint(79.8896, 6.9174), 4326)),
    (v_route_id, 'Battaramulla', 3, ST_SetSRID(ST_MakePoint(79.9223, 6.8980), 4326)),
    (v_route_id, 'Pelawatta', 4, ST_SetSRID(ST_MakePoint(79.9377, 6.8932), 4326)),
    (v_route_id, 'Thalawathugoda', 5, ST_SetSRID(ST_MakePoint(79.9354, 6.8763), 4326)),
    (v_route_id, 'Pannipitiya', 6, ST_SetSRID(ST_MakePoint(79.9500, 6.8500), 4326)),
    (v_route_id, 'Polwatta', 7, ST_SetSRID(ST_MakePoint(79.9553, 6.8433), 4326)),
    (v_route_id, 'Kottawa', 8, ST_SetSRID(ST_MakePoint(79.9588, 6.8382), 4326));

  -- 5. Route 255: Kottawa - Mount Lavinia
  SELECT id INTO v_route_id FROM routes WHERE route_code = '255' LIMIT 1;
  IF v_route_id IS NULL THEN
    INSERT INTO routes (route_code, name, transit_type, origin, destination)
    VALUES ('255', 'Kottawa - Mount Lavinia (Piliyandala Rd)', 'BUS', 'Kottawa Bus Stand', 'Mount Lavinia')
    RETURNING id INTO v_route_id;
  ELSE
    DELETE FROM stations WHERE route_id = v_route_id;
  END IF;

  INSERT INTO stations (route_id, name, sequence_order, location) VALUES
    (v_route_id, 'Kottawa', 1, ST_SetSRID(ST_MakePoint(79.9588, 6.8382), 4326)),
    (v_route_id, 'Siddamulla', 2, ST_SetSRID(ST_MakePoint(79.9586, 6.8233), 4326)),
    (v_route_id, 'Kudamaduwa', 3, ST_SetSRID(ST_MakePoint(79.9600, 6.8058), 4326)),
    (v_route_id, 'Mawiththara', 4, ST_SetSRID(ST_MakePoint(79.9406, 6.8039), 4326)),
    (v_route_id, 'Miriswatta', 5, ST_SetSRID(ST_MakePoint(79.9325, 6.7956), 4326)),
    (v_route_id, 'Piliyandala', 6, ST_SetSRID(ST_MakePoint(79.9305, 6.7836), 4326)),
    (v_route_id, 'Suwarapola', 7, ST_SetSRID(ST_MakePoint(79.9128, 6.7965), 4326)),
    (v_route_id, 'Katubedda', 8, ST_SetSRID(ST_MakePoint(79.8975, 6.8003), 4326)),
    (v_route_id, 'Ratmalana', 9, ST_SetSRID(ST_MakePoint(79.8820, 6.8160), 4326)),
    (v_route_id, 'Mount Lavinia', 10, ST_SetSRID(ST_MakePoint(79.8674, 6.8332), 4326));

  -- 6. Route 280: Maharagama - Horana (via Moragahahena)
  SELECT id INTO v_route_id FROM routes WHERE route_code = '280' LIMIT 1;
  IF v_route_id IS NULL THEN
    INSERT INTO routes (route_code, name, transit_type, origin, destination)
    VALUES ('280', 'Maharagama - Horana (via Moragahahena)', 'BUS', 'Maharagama Bus Stand', 'Horana Bus Station')
    RETURNING id INTO v_route_id;
  ELSE
    DELETE FROM stations WHERE route_id = v_route_id;
  END IF;

  INSERT INTO stations (route_id, name, sequence_order, location) VALUES
    (v_route_id, 'Maharagama', 1, ST_SetSRID(ST_MakePoint(79.9265, 6.8480), 4326)),
    (v_route_id, 'Pannipitiya', 2, ST_SetSRID(ST_MakePoint(79.9448, 6.8462), 4326)),
    (v_route_id, 'Kottawa', 3, ST_SetSRID(ST_MakePoint(79.9588, 6.8382), 4326)),
    (v_route_id, 'Dolekade', 4, ST_SetSRID(ST_MakePoint(79.9760, 6.8290), 4326)),
    (v_route_id, 'Diyagama', 5, ST_SetSRID(ST_MakePoint(79.9954, 6.8104), 4326)),
    (v_route_id, 'Kiriwaththuduwa', 6, ST_SetSRID(ST_MakePoint(79.9900, 6.8000), 4326)),
    (v_route_id, 'Moragahahena', 7, ST_SetSRID(ST_MakePoint(80.0514, 6.7840), 4326)),
    (v_route_id, 'Horana', 8, ST_SetSRID(ST_MakePoint(80.0592, 6.7143), 4326));
END $$;
