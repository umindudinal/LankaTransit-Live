const crypto = require('crypto');
const supabase = require('../config/supabase');
const { enrichTripWithDirection } = require('./directionHelper');
const { purgePingsForTrips } = require('./telemetryAggregator');
const { encodeIncidentTag, setCachedTripIncident } = require('./incidentHelper');
const { registerDriverBus } = require('./driverService');

const ADMIN_MAX_FAILURES = 5;
const ADMIN_LOCKOUT_MS = 15 * 60 * 1000;
const ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const adminAuthFailures = new Map();

function createAdminError(message, statusCode, code) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest();
}

function getTokenSigningKey() {
  const secret =
    process.env.ADMIN_TOKEN_SECRET ||
    process.env.ADMIN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY;
  if (!secret) {
    throw createAdminError(
      'Server token signing secret is not configured.',
      503,
      'ADMIN_NOT_CONFIGURED'
    );
  }
  return sha256Buffer(`lankatransit-admin:${secret}`);
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 255;
}

function hashAdminPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyAdminPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(String(password || ''), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function createAdminToken(admin) {
  const payload = {
    sub: admin.id,
    email: admin.email,
    name: admin.full_name,
    role: admin.role || 'ADMIN',
    exp: Date.now() + ADMIN_TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTokenSigningKey())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getTokenSigningKey())
    .update(encoded)
    .digest('base64url');

  const bufA = Buffer.from(providedSig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed?.sub || !parsed?.email || !parsed?.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(key) {
  const nowMs = Date.now();
  const failRecord = adminAuthFailures.get(key);
  if (failRecord?.lockUntilMs && nowMs < failRecord.lockUntilMs) {
    const mins = Math.max(1, Math.ceil((failRecord.lockUntilMs - nowMs) / 60000));
    throw createAdminError(
      `Too many invalid admin attempts. Try again in ${mins} minute(s).`,
      429,
      'ADMIN_RATE_LIMITED'
    );
  }
}

function recordAuthFailure(key) {
  const nowMs = Date.now();
  const failRecord = adminAuthFailures.get(key);
  const nextCount = (failRecord?.count || 0) + 1;
  adminAuthFailures.set(key, {
    count: nextCount,
    lockUntilMs: nextCount >= ADMIN_MAX_FAILURES ? nowMs + ADMIN_LOCKOUT_MS : 0,
  });
}

function isMissingAdminTableError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.code === 'PGRST205' ||
    (msg.includes('admin_users') && (msg.includes('does not exist') || msg.includes('schema cache')))
  );
}

async function getAdminAuthStatus() {
  const { count, error } = await supabase
    .from('admin_users')
    .select('id', { count: 'exact', head: true });

  if (error) {
    if (isMissingAdminTableError(error)) {
      throw createAdminError(
        "Database table 'admin_users' not found. Run backend/sql/add_admin_users.sql in Supabase SQL Editor.",
        503,
        'ADMIN_TABLE_MISSING'
      );
    }
    throw new Error(error.message);
  }

  return { hasAdmin: (count || 0) > 0 };
}

async function registerFirstAdmin({ fullName, email, password }) {
  const cleanName = String(fullName || '').trim();
  const cleanEmail = normalizeEmail(email);
  const cleanPassword = String(password || '');

  if (cleanName.length < 2) {
    throw createAdminError('Full name is required.', 400, 'INVALID_NAME');
  }
  if (!isValidEmail(cleanEmail)) {
    throw createAdminError('Enter a valid email address.', 400, 'INVALID_EMAIL');
  }
  if (cleanPassword.length < 6) {
    throw createAdminError(
      'Password must be at least 6 characters long.',
      400,
      'WEAK_PASSWORD'
    );
  }

  const { hasAdmin } = await getAdminAuthStatus();
  if (hasAdmin) {
    throw createAdminError(
      'An admin account already exists. Please sign in with email and password.',
      403,
      'ADMIN_ALREADY_EXISTS'
    );
  }

  const passwordHash = hashAdminPassword(cleanPassword);
  const { data: created, error } = await supabase
    .from('admin_users')
    .insert({
      email: cleanEmail,
      full_name: cleanName,
      password_hash: passwordHash,
      role: 'ADMIN',
    })
    .select('id, email, full_name, role, created_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw createAdminError(
        'An admin account already exists. Please sign in.',
        403,
        'ADMIN_ALREADY_EXISTS'
      );
    }
    throw new Error(error.message);
  }

  const token = createAdminToken(created);
  return {
    token,
    admin: {
      id: created.id,
      email: created.email,
      fullName: created.full_name,
      role: created.role,
    },
  };
}

async function loginAdmin({ email, password }, clientIp = 'unknown') {
  const cleanEmail = normalizeEmail(email);
  const cleanPassword = String(password || '');
  const rateKey = `${clientIp}:${cleanEmail || 'anon'}`;

  checkRateLimit(rateKey);

  if (!isValidEmail(cleanEmail) || !cleanPassword) {
    throw createAdminError('Email and password are required.', 400, 'MISSING_CREDENTIALS');
  }

  const { data: adminRow, error } = await supabase
    .from('admin_users')
    .select('id, email, full_name, password_hash, role')
    .eq('email', cleanEmail)
    .maybeSingle();

  if (error) {
    if (isMissingAdminTableError(error)) {
      throw createAdminError(
        "Database table 'admin_users' not found. Run backend/sql/add_admin_users.sql in Supabase SQL Editor.",
        503,
        'ADMIN_TABLE_MISSING'
      );
    }
    throw new Error(error.message);
  }

  if (!adminRow || !verifyAdminPassword(cleanPassword, adminRow.password_hash)) {
    recordAuthFailure(rateKey);
    throw createAdminError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  adminAuthFailures.delete(rateKey);
  const token = createAdminToken(adminRow);
  return {
    token,
    admin: {
      id: adminRow.id,
      email: adminRow.email,
      fullName: adminRow.full_name,
      role: adminRow.role,
    },
  };
}

function verifyAdminSecret(req, res, next) {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const claims = verifyAdminToken(token);
      if (claims) {
        req.admin = claims;
        return next();
      }
    } catch (err) {
      return res.status(err.statusCode || 401).json({
        error: err.message,
        code: err.code || 'INVALID_ADMIN_TOKEN',
      });
    }
    return res.status(401).json({
      error: 'Session expired or invalid. Please sign in again.',
      code: 'INVALID_ADMIN_TOKEN',
    });
  }

  // Fallback legacy x-admin-secret support for scripts/automation
  const expected = process.env.ADMIN_SECRET;
  const clientIp = getClientIp(req);
  try {
    checkRateLimit(clientIp);
  } catch (err) {
    return res.status(err.statusCode || 429).json({
      error: err.message,
      code: err.code,
    });
  }

  const provided = String(req.headers['x-admin-secret'] || '');
  if (!expected || !provided) {
    return res.status(401).json({
      error: 'Admin authentication required. Please sign in.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
  }

  const matches = crypto.timingSafeEqual(sha256Buffer(provided), sha256Buffer(expected));
  if (!matches) {
    recordAuthFailure(clientIp);
    return res.status(401).json({
      error: 'Invalid admin credentials.',
      code: 'INVALID_ADMIN_SECRET',
    });
  }

  adminAuthFailures.delete(clientIp);
  return next();
}

async function getAdminOverview() {
  const since24hIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [busesRes, tripsRes, votesCountRes, routesRes] = await Promise.all([
    supabase
      .from('registered_buses')
      .select('*, routes(route_code, name, origin, destination)')
      .order('created_at', { ascending: false }),
    supabase
      .from('active_trips')
      .select('*, routes(route_code, name, origin, destination)')
      .eq('status', 'ACTIVE')
      .order('last_updated', { ascending: false }),
    supabase
      .from('crowd_votes')
      .select('id', { count: 'exact', head: true })
      .gte('voted_at', since24hIso),
    supabase
      .from('routes')
      .select('id, route_code, name, origin, destination')
      .order('route_code', { ascending: true }),
  ]);

  if (busesRes.error) throw new Error(busesRes.error.message);
  if (tripsRes.error) throw new Error(tripsRes.error.message);
  if (routesRes.error) throw new Error(routesRes.error.message);

  const buses = (busesRes.data || []).map(({ pin_hash: _ignored, ...rest }) => rest);
  const activeTrips = (tripsRes.data || []).map(enrichTripWithDirection);
  const verifiedCount = buses.filter((b) => b.is_verified).length;
  const pendingCount = buses.length - verifiedCount;

  return {
    stats: {
      totalBuses: buses.length,
      verifiedBuses: verifiedCount,
      pendingBuses: pendingCount,
      activeTrips: activeTrips.length,
      votesLast24h: votesCountRes.count || 0,
    },
    buses,
    activeTrips,
    routes: routesRes.data || [],
  };
}

async function createVerifiedBusByAdmin(payload) {
  return registerDriverBus({ ...payload, autoVerify: true });
}

async function setBusVerificationStatus(busId, isVerified) {
  const verifiedBool = Boolean(isVerified);
  const { data: updatedBus, error } = await supabase
    .from('registered_buses')
    .update({ is_verified: verifiedBool, updated_at: new Date().toISOString() })
    .eq('id', busId)
    .select('*, routes(route_code, name, origin, destination)')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!updatedBus) {
    const err = new Error('Registered bus not found.');
    err.statusCode = 404;
    throw err;
  }

  // Sync currently active trip verification badge cleanly (ignore if column missing)
  await supabase
    .from('active_trips')
    .update({ is_driver_trip: verifiedBool })
    .eq('registered_bus_id', busId)
    .eq('status', 'ACTIVE')
    .then(() => {});

  const { pin_hash: _ignored, ...publicBus } = updatedBus;
  return { bus: publicBus };
}

async function deleteRegisteredBus(busId) {
  const { data: deleted, error } = await supabase
    .from('registered_buses')
    .delete()
    .eq('id', busId)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!deleted) {
    const err = new Error('Registered bus not found.');
    err.statusCode = 404;
    throw err;
  }
  return { ok: true, id: busId };
}

async function forceEndTrip(tripId) {
  const { data: updated, error } = await supabase
    .from('active_trips')
    .update({ status: 'COMPLETED', active_commuters_count: 0 })
    .eq('id', tripId)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!updated) {
    const err = new Error('Trip not found.');
    err.statusCode = 404;
    throw err;
  }

  await purgePingsForTrips([tripId]);
  return { ok: true, tripId };
}

async function clearTripIncidentAdmin(tripId) {
  const { data: tripRow, error: fetchErr } = await supabase
    .from('active_trips')
    .select('id, vehicle_identifier')
    .eq('id', tripId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!tripRow) {
    const err = new Error('Trip not found.');
    err.statusCode = 404;
    throw err;
  }

  let { error: updateErr } = await supabase
    .from('active_trips')
    .update({ incident_type: null, incident_reported_at: null })
    .eq('id', tripId);

  if (updateErr) {
    const cleanedId = encodeIncidentTag(tripRow.vehicle_identifier, null);
    ({ error: updateErr } = await supabase
      .from('active_trips')
      .update({ vehicle_identifier: cleanedId })
      .eq('id', tripId));
  }

  if (updateErr) throw new Error(updateErr.message);

  setCachedTripIncident(tripId, null);
  return { tripId, incident: null };
}

module.exports = {
  verifyAdminSecret,
  getAdminAuthStatus,
  registerFirstAdmin,
  loginAdmin,
  getAdminOverview,
  createVerifiedBusByAdmin,
  setBusVerificationStatus,
  deleteRegisteredBus,
  forceEndTrip,
  clearTripIncidentAdmin,
};
