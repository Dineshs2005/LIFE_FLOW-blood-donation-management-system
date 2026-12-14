import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db, initSchema } from './server/db.ts';
import { seedDatabaseIfEmpty } from './server/seed.ts';

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32
  ? process.env.JWT_SECRET
  : crypto.randomBytes(32).toString('hex');
const JWT_EXPIRATION_MS = Number(process.env.JWT_EXPIRATION_MS || 86_400_000);
const LOW_STOCK_THRESHOLD = 5;
const EXPIRING_DAYS_THRESHOLD = 7;

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
const RBC_COMPATIBILITY: Record<string, string[]> = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

const REQUEST_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['APPROVED', 'RESERVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['RESERVED', 'REJECTED', 'CANCELLED'],
  RESERVED: ['ISSUED', 'CANCELLED'],
  ISSUED: [],
  REJECTED: [],
  CANCELLED: [],
};

const revokedTokens = new Map<string, number>();
const authRateWindows = new Map<string, number[]>();

interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: 'ADMIN' | 'DONOR' | 'HOSPITAL';
  active: boolean;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  token?: string;
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysStr(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function normalizeBloodGroup(value: string): string {
  const cleaned = String(value || '').trim().toUpperCase();
  const map: Record<string, string> = {
    'A+': 'A+', A_POS: 'A+',
    'A-': 'A-', A_NEG: 'A-',
    'B+': 'B+', B_POS: 'B+',
    'B-': 'B-', B_NEG: 'B-',
    'AB+': 'AB+', AB_POS: 'AB+',
    'AB-': 'AB-', AB_NEG: 'AB-',
    'O+': 'O+', O_POS: 'O+',
    'O-': 'O-', O_NEG: 'O-',
  };
  if (!map[cleaned]) {
    throw new Error(`Unsupported blood group: ${value}`);
  }
  return map[cleaned];
}

function evaluateDonorEligibility(params: {
  dateOfBirth: string;
  weightKg: number;
  lastDonationDate: string | null;
  hasRecentIllness: boolean;
  hasChronicCondition: boolean;
}): { eligible: boolean; notes: string } {
  const dob = new Date(`${params.dateOfBirth}T00:00:00Z`);
  const ageMs = Date.now() - dob.getTime();
  const age = Math.floor(ageMs / (365.25 * 24 * 3600 * 1000));
  if (Number.isNaN(age) || age < 18 || age > 65) {
    return { eligible: false, notes: 'Donor age must be between 18 and 65 years.' };
  }
  if (params.weightKg < 50) {
    return { eligible: false, notes: 'Minimum weight requirement is 50 kg.' };
  }
  if (params.hasRecentIllness) {
    return { eligible: false, notes: 'Temporarily deferred due to recent acute illness.' };
  }
  if (params.hasChronicCondition) {
    return { eligible: false, notes: 'Deferred pending physician review for chronic medical condition.' };
  }
  if (params.lastDonationDate) {
    const nextEligible = addDaysStr(params.lastDonationDate, 56);
    if (nextEligible > todayStr()) {
      return { eligible: false, notes: `56-day mandatory whole-blood recovery interval until ${nextEligible}.` };
    }
  }
  return { eligible: true, notes: 'Eligible for whole blood donation.' };
}

function recordAudit(actor: AuthUser | null, action: string, entityType: string, entityId: string, details: string): void {
  db.prepare(
    'INSERT INTO audit_logs (actor_user_id, actor_email, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(actor ? actor.id : null, actor ? actor.email : 'system@lifeflow.org', action, entityType, entityId, details);
}

function notifyUser(userId: number, title: string, message: string, category: string, dedupKey: string | null = null): void {
  if (dedupKey) {
    const exists = db.prepare('SELECT id FROM notifications WHERE dedup_key = ?').get(dedupKey);
    if (exists) return;
  }
  db.prepare(
    'INSERT INTO notifications (user_id, title, message, category, is_read, dedup_key) VALUES (?, ?, ?, ?, 0, ?)'
  ).run(userId, title, message, category, dedupKey);
}

function buildUserSummary(userRow: any) {
  let bloodGroup: string | null = null;
  let hospitalName: string | null = null;
  let hospitalApprovalStatus: string | null = null;

  if (userRow.role === 'DONOR') {
    const d = db.prepare('SELECT blood_group FROM donors WHERE user_id = ?').get(userRow.id) as any;
    if (d) bloodGroup = d.blood_group;
  } else if (userRow.role === 'HOSPITAL') {
    const h = db.prepare('SELECT hospital_name, approval_status FROM hospitals WHERE user_id = ?').get(userRow.id) as any;
    if (h) {
      hospitalName = h.hospital_name;
      hospitalApprovalStatus = h.approval_status;
    }
  }

  return {
    id: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    role: userRow.role,
    active: Boolean(userRow.active),
    bloodGroup,
    hospitalName,
    hospitalApprovalStatus,
  };
}

function signToken(user: { id: number; email: string; role: string }): string {
  return jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, {
    subject: user.email,
    expiresIn: Math.floor(JWT_EXPIRATION_MS / 1000),
  });
}

function runScheduledMaintenance(): void {
  const today = todayStr();
  const expiredUnits = db
    .prepare("SELECT id, unit_code, blood_group, expiration_date FROM blood_inventory WHERE status IN ('AVAILABLE', 'RESERVED') AND expiration_date < ?")
    .all(today) as any[];

  const admins = db.prepare("SELECT id FROM users WHERE role = 'ADMIN' AND active = 1").all() as { id: number }[];
  if (expiredUnits.length > 0) {
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const u of expiredUnits) {
        db.prepare("UPDATE blood_inventory SET status = 'EXPIRED', updated_at = datetime('now') WHERE id = ?").run(u.id);
        db.prepare("INSERT INTO inventory_transactions (inventory_unit_id, transaction_type, notes) VALUES (?, 'EXPIRED', ?)")
          .run(u.id, `Automated expiration check on ${today}`);
        for (const a of admins) {
          notifyUser(
            a.id,
            `Blood Unit Expired: ${u.unit_code}`,
            `Unit ${u.unit_code} (${u.blood_group}) expired on ${u.expiration_date}.`,
            'EXPIRATION',
            `EXPIRED_${u.unit_code}_ADMIN_${a.id}`
          );
        }
      }
      recordAudit(null, 'SCHEDULER_EXPIRED_UNITS', 'BloodInventory', 'BATCH', `Marked ${expiredUnits.length} expired blood units`);
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }
  }
}

function rateLimitAuth(req: Request, res: Response, next: NextFunction): void {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'local';
  const key = `${ip}:${req.path}`;
  const now = Date.now();
  const arr = (authRateWindows.get(key) || []).filter((t) => now - t < 60_000);
  if (arr.length >= 30) {
    res.status(429).json({ status: 429, error: 'Too Many Requests', message: 'Rate limit exceeded for authentication endpoints.' });
    return;
  }
  arr.push(now);
  authRateWindows.set(key, arr);
  next();
}

function authenticate(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ status: 401, error: 'Unauthorized', message: 'Authentication required', path: req.originalUrl });
    return;
  }
  const token = header.slice(7);
  const now = Date.now();
  for (const [t, exp] of revokedTokens.entries()) {
    if (exp < now) revokedTokens.delete(t);
  }
  if (revokedTokens.has(token)) {
    res.status(401).json({ status: 401, error: 'Unauthorized', message: 'Session token revoked', path: req.originalUrl });
    return;
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string; userId: number; role: AuthUser['role'] };
    const userRow = db.prepare('SELECT id, full_name, email, role, active FROM users WHERE email = ?').get(payload.sub) as any;
    if (!userRow || !userRow.active) {
      res.status(401).json({ status: 401, error: 'Unauthorized', message: 'User inactive or missing', path: req.originalUrl });
      return;
    }
    req.user = {
      id: userRow.id,
      fullName: userRow.full_name,
      email: userRow.email,
      role: userRow.role,
      active: Boolean(userRow.active),
    };
    req.token = token;
    next();
  } catch {
    res.status(401).json({ status: 401, error: 'Unauthorized', message: 'Invalid or expired token', path: req.originalUrl });
  }
}

function requireRole(...roles: AuthUser['role'][]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ status: 403, error: 'Forbidden', message: 'Insufficient role permissions', path: req.originalUrl });
      return;
    }
    next();
  };
}

function getInventorySummary() {
  const today = todayStr();
  return BLOOD_GROUPS.map((bg) => {
    const avail = (db.prepare("SELECT COUNT(*) AS c FROM blood_inventory WHERE blood_group = ? AND status = 'AVAILABLE' AND verified = 1 AND expiration_date >= ?").get(bg, today) as any).c;
    const reserved = (db.prepare("SELECT COUNT(*) AS c FROM blood_inventory WHERE blood_group = ? AND status = 'RESERVED'").get(bg) as any).c;
    const issued = (db.prepare("SELECT COUNT(*) AS c FROM blood_inventory WHERE blood_group = ? AND status = 'ISSUED'").get(bg) as any).c;
    const expired = (db.prepare("SELECT COUNT(*) AS c FROM blood_inventory WHERE blood_group = ? AND status = 'EXPIRED'").get(bg) as any).c;
    const quarantined = (db.prepare("SELECT COUNT(*) AS c FROM blood_inventory WHERE blood_group = ? AND status = 'QUARANTINED'").get(bg) as any).c;
    return {
      bloodGroup: bg,
      availableUnits: avail,
      reservedUnits: reserved,
      issuedUnits: issued,
      expiredUnits: expired,
      quarantinedUnits: quarantined,
      lowStock: avail < LOW_STOCK_THRESHOLD,
    };
  });
}

function mapDonorRow(row: any) {
  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    bloodGroup: row.blood_group,
    phone: row.phone,
    dateOfBirth: row.date_of_birth,
    weightKg: row.weight_kg,
    city: row.city,
    address: row.address,
    lastDonationDate: row.last_donation_date,
    hasRecentIllness: Boolean(row.has_recent_illness),
    hasChronicCondition: Boolean(row.has_chronic_condition),
    eligible: Boolean(row.eligible),
    eligibilityNotes: row.eligibility_notes,
    active: Boolean(row.active),
  };
}

function mapHospitalRow(row: any) {
  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    hospitalName: row.hospital_name,
    licenseNumber: row.license_number,
    phone: row.phone,
    city: row.city,
    address: row.address,
    contactPerson: row.contact_person,
    approvalStatus: row.approval_status,
    active: Boolean(row.active),
  };
}

function mapInventoryRow(row: any) {
  const today = todayStr();
  const limit = addDaysStr(today, EXPIRING_DAYS_THRESHOLD);
  const expiringSoon = row.status === 'AVAILABLE' && row.expiration_date >= today && row.expiration_date <= limit;
  return {
    id: row.id,
    unitCode: row.unit_code,
    bloodGroup: row.blood_group,
    status: row.status,
    volumeMl: row.volume_ml,
    collectionDate: row.collection_date,
    expirationDate: row.expiration_date,
    storageLocation: row.storage_location,
    verified: Boolean(row.verified),
    expiringSoon,
  };
}

function mapRequestRow(row: any) {
  const allocs = db
    .prepare(
      `SELECT bi.id AS unit_id, bi.unit_code, bi.blood_group, bi.expiration_date, bra.allocation_status
       FROM blood_request_allocations bra
       JOIN blood_inventory bi ON bra.inventory_unit_id = bi.id
       WHERE bra.blood_request_id = ?`
    )
    .all(row.id) as any[];

  return {
    id: row.id,
    requestCode: row.request_code,
    hospitalId: row.hospital_id,
    hospitalName: row.hospital_name,
    bloodGroup: row.blood_group,
    unitsRequested: row.units_requested,
    urgency: row.urgency,
    status: row.status,
    patientReference: row.patient_reference,
    clinicalIndication: row.clinical_indication,
    requiredByDate: row.required_by_date,
    crossmatchVerified: Boolean(row.crossmatch_verified),
    clinicalVerificationNotes: row.clinical_verification_notes,
    reviewedByName: row.reviewed_by_name || null,
    reviewedAt: row.reviewed_at,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
    allocatedUnits: allocs.map((a) => ({
      unitId: a.unit_id,
      unitCode: a.unit_code,
      bloodGroup: a.blood_group,
      expirationDate: a.expiration_date,
      allocationStatus: a.allocation_status,
    })),
  };
}

function csvEscape(v: unknown): string {
  const s = v == null ? '' : String(v);
  const safe = s.replace(/"/g, '""');
  return /[",\n]/.test(safe) ? `"${safe}"` : safe;
}

async function startServer() {
  initSchema();
  seedDatabaseIfEmpty();
  runScheduledMaintenance();
  setInterval(runScheduledMaintenance, 3600_000);

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health
  app.get('/actuator/health', (_req, res) => res.json({ status: 'UP', database: 'sqlite-lifeflow' }));

  // ==================== AUTHENTICATION ====================
  app.post('/api/auth/register/donor', rateLimitAuth, (req, res) => {
    try {
      const { fullName, email, password, bloodGroup, phone, dateOfBirth, weightKg, city, address, hasRecentIllness, hasChronicCondition } = req.body || {};
      if (!fullName || !email || !password || password.length < 8 || !bloodGroup || !phone || !dateOfBirth || !weightKg || !city || !address) {
        res.status(400).json({ status: 400, error: 'Validation Failed', message: 'All required donor fields must be provided (password min 8 chars)' });
        return;
      }
      const cleanEmail = String(email).trim().toLowerCase();
      if (db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(cleanEmail)) {
        res.status(409).json({ status: 409, error: 'Conflict', message: 'An account with this email already exists' });
        return;
      }
      const bg = normalizeBloodGroup(bloodGroup);
      const hash = bcrypt.hashSync(password, 10);
      const elig = evaluateDonorEligibility({
        dateOfBirth,
        weightKg: Number(weightKg),
        lastDonationDate: null,
        hasRecentIllness: Boolean(hasRecentIllness),
        hasChronicCondition: Boolean(hasChronicCondition),
      });

      db.exec('BEGIN IMMEDIATE');
      try {
        const userId = Number(
          db.prepare("INSERT INTO users (full_name, email, password_hash, role, active) VALUES (?, ?, ?, 'DONOR', 1)")
            .run(fullName.trim(), cleanEmail, hash).lastInsertRowid
        );
        const donorId = Number(
          db.prepare(
            `INSERT INTO donors (user_id, blood_group, phone, date_of_birth, weight_kg, city, address,
              has_recent_illness, has_chronic_condition, eligible, eligibility_notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(userId, bg, phone.trim(), dateOfBirth, Number(weightKg), city.trim(), address.trim(),
            hasRecentIllness ? 1 : 0, hasChronicCondition ? 1 : 0, elig.eligible ? 1 : 0, elig.notes).lastInsertRowid
        );
        notifyUser(userId, 'Welcome to LifeFlow', 'Your donor account is active. You can schedule a blood donation appointment when eligible.', 'ACCOUNT');
        const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
        recordAudit({ id: userId, fullName: userRow.full_name, email: cleanEmail, role: 'DONOR', active: true }, 'DONOR_REGISTERED', 'Donor', String(donorId), `Registered donor with blood group ${bg}`);
        db.exec('COMMIT');
        const token = signToken({ id: userId, email: cleanEmail, role: 'DONOR' });
        res.status(201).json({ token, tokenType: 'Bearer', expiresInMs: JWT_EXPIRATION_MS, user: buildUserSummary(userRow) });
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } catch (err: any) {
      res.status(400).json({ status: 400, error: 'Bad Request', message: err.message });
    }
  });

  app.post('/api/auth/register/hospital', rateLimitAuth, (req, res) => {
    try {
      const { fullName, email, password, hospitalName, licenseNumber, phone, city, address, contactPerson } = req.body || {};
      if (!fullName || !email || !password || password.length < 8 || !hospitalName || !licenseNumber || !phone || !city || !address || !contactPerson) {
        res.status(400).json({ status: 400, error: 'Validation Failed', message: 'All required hospital fields must be provided (password min 8 chars)' });
        return;
      }
      const cleanEmail = String(email).trim().toLowerCase();
      const cleanLic = String(licenseNumber).trim().toUpperCase();
      if (db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(cleanEmail)) {
        res.status(409).json({ status: 409, error: 'Conflict', message: 'An account with this email already exists' });
        return;
      }
      if (db.prepare('SELECT id FROM hospitals WHERE UPPER(license_number) = ?').get(cleanLic)) {
        res.status(409).json({ status: 409, error: 'Conflict', message: 'A hospital with this license number is already registered' });
        return;
      }
      const hash = bcrypt.hashSync(password, 10);
      db.exec('BEGIN IMMEDIATE');
      try {
        const userId = Number(
          db.prepare("INSERT INTO users (full_name, email, password_hash, role, active) VALUES (?, ?, ?, 'HOSPITAL', 1)")
            .run(fullName.trim(), cleanEmail, hash).lastInsertRowid
        );
        const hospId = Number(
          db.prepare(
            `INSERT INTO hospitals (user_id, hospital_name, license_number, phone, city, address, contact_person, approval_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')`
          ).run(userId, hospitalName.trim(), cleanLic, phone.trim(), city.trim(), address.trim(), contactPerson.trim()).lastInsertRowid
        );
        notifyUser(userId, 'Hospital Registration Pending', 'Your hospital account is awaiting blood bank administrator verification.', 'ACCOUNT');
        const admins = db.prepare("SELECT id FROM users WHERE role = 'ADMIN'").all() as { id: number }[];
        for (const a of admins) {
          notifyUser(a.id, 'New Hospital Registration', `${hospitalName.trim()} (${cleanLic}) requested verification.`, 'APPROVAL');
        }
        const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
        recordAudit({ id: userId, fullName: userRow.full_name, email: cleanEmail, role: 'HOSPITAL', active: true }, 'HOSPITAL_REGISTERED', 'Hospital', String(hospId), `Hospital registration submitted: ${hospitalName.trim()}`);
        db.exec('COMMIT');
        const token = signToken({ id: userId, email: cleanEmail, role: 'HOSPITAL' });
        res.status(201).json({ token, tokenType: 'Bearer', expiresInMs: JWT_EXPIRATION_MS, user: buildUserSummary(userRow) });
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } catch (err: any) {
      res.status(400).json({ status: 400, error: 'Bad Request', message: err.message });
    }
  });

  app.post('/api/auth/login', rateLimitAuth, (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ status: 400, error: 'Validation Failed', message: 'Email and password are required' });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(cleanEmail) as any;
    if (!userRow || !userRow.active || !bcrypt.compareSync(password, userRow.password_hash)) {
      res.status(401).json({ status: 401, error: 'Unauthorized', message: 'Invalid email or password' });
      return;
    }
    const token = signToken({ id: userRow.id, email: userRow.email, role: userRow.role });
    recordAudit({ id: userRow.id, fullName: userRow.full_name, email: userRow.email, role: userRow.role, active: true }, 'USER_LOGIN', 'User', String(userRow.id), `Authenticated session issued for role ${userRow.role}`);
    res.json({ token, tokenType: 'Bearer', expiresInMs: JWT_EXPIRATION_MS, user: buildUserSummary(userRow) });
  });

  app.post('/api/auth/logout', authenticate, (req: AuthedRequest, res) => {
    if (req.token) {
      revokedTokens.set(req.token, Date.now() + JWT_EXPIRATION_MS);
    }
    recordAudit(req.user!, 'USER_LOGOUT', 'User', String(req.user!.id), 'Session token revoked');
    res.json({ message: 'Logged out successfully' });
  });

  app.get('/api/auth/me', authenticate, (req: AuthedRequest, res) => {
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as any;
    res.json(buildUserSummary(userRow));
  });

  // ==================== DONORS ====================
  app.get('/api/donors', authenticate, requireRole('ADMIN'), (req, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 12)));
    const bg = req.query.bloodGroup ? normalizeBloodGroup(String(req.query.bloodGroup)) : null;
    const search = req.query.search ? `%${String(req.query.search).trim().toLowerCase()}%` : null;

    const where: string[] = [];
    const params: any[] = [];
    if (bg) { where.push('d.blood_group = ?'); params.push(bg); }
    if (search) {
      where.push('(LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(d.city) LIKE ?)');
      params.push(search, search, search);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (db.prepare(`SELECT COUNT(*) AS c FROM donors d JOIN users u ON d.user_id = u.id ${whereSql}`).get(...params) as any).c;
    const rows = db.prepare(
      `SELECT d.*, u.full_name, u.email, u.active FROM donors d JOIN users u ON d.user_id = u.id ${whereSql} ORDER BY d.id DESC LIMIT ? OFFSET ?`
    ).all(...params, size, page * size) as any[];
    res.json({ content: rows.map(mapDonorRow), page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total });
  });

  app.get('/api/donors/me', authenticate, requireRole('DONOR'), (req: AuthedRequest, res) => {
    const row = db.prepare('SELECT d.*, u.full_name, u.email, u.active FROM donors d JOIN users u ON d.user_id = u.id WHERE d.user_id = ?').get(req.user!.id) as any;
    res.json(mapDonorRow(row));
  });

  app.put('/api/donors/me', authenticate, requireRole('DONOR'), (req: AuthedRequest, res) => {
    try {
      const { fullName, bloodGroup, phone, weightKg, city, address, hasRecentIllness, hasChronicCondition } = req.body || {};
      const current = db.prepare('SELECT * FROM donors WHERE user_id = ?').get(req.user!.id) as any;
      const bg = normalizeBloodGroup(bloodGroup);
      const elig = evaluateDonorEligibility({
        dateOfBirth: current.date_of_birth,
        weightKg: Number(weightKg),
        lastDonationDate: current.last_donation_date,
        hasRecentIllness: Boolean(hasRecentIllness),
        hasChronicCondition: Boolean(hasChronicCondition),
      });
      db.prepare("UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?").run(fullName.trim(), req.user!.id);
      db.prepare(
        `UPDATE donors SET blood_group = ?, phone = ?, weight_kg = ?, city = ?, address = ?,
         has_recent_illness = ?, has_chronic_condition = ?, eligible = ?, eligibility_notes = ?, updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(bg, phone.trim(), Number(weightKg), city.trim(), address.trim(), hasRecentIllness ? 1 : 0, hasChronicCondition ? 1 : 0, elig.eligible ? 1 : 0, elig.notes, req.user!.id);

      const updated = db.prepare('SELECT d.*, u.full_name, u.email, u.active FROM donors d JOIN users u ON d.user_id = u.id WHERE d.user_id = ?').get(req.user!.id) as any;
      recordAudit(req.user!, 'DONOR_PROFILE_UPDATED', 'Donor', String(updated.id), `Updated donor profile (eligible=${elig.eligible})`);
      res.json(mapDonorRow(updated));
    } catch (err: any) {
      res.status(400).json({ status: 400, error: 'Bad Request', message: err.message });
    }
  });

  app.get('/api/donors/me/donations', authenticate, requireRole('DONOR'), (req: AuthedRequest, res) => {
    const donor = db.prepare('SELECT id FROM donors WHERE user_id = ?').get(req.user!.id) as any;
    const rows = db.prepare(
      `SELECT bd.*, u.full_name AS donor_name, vu.full_name AS verified_by_name
       FROM blood_donations bd
       JOIN donors d ON bd.donor_id = d.id
       JOIN users u ON d.user_id = u.id
       LEFT JOIN users vu ON bd.verified_by_user_id = vu.id
       WHERE bd.donor_id = ?
       ORDER BY bd.donation_date DESC`
    ).all(donor.id) as any[];
    res.json(rows.map((r) => ({
      id: r.id, donorId: r.donor_id, donorName: r.donor_name, bloodGroup: r.blood_group,
      volumeMl: r.volume_ml, hemoglobinLevel: r.hemoglobin_level, donationDate: r.donation_date,
      verified: Boolean(r.verified), verifiedByName: r.verified_by_name, certificateCode: r.certificate_code,
    })));
  });

  app.get('/api/donors/donations', authenticate, requireRole('ADMIN'), (req, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 15)));
    const total = (db.prepare('SELECT COUNT(*) AS c FROM blood_donations').get() as any).c;
    const rows = db.prepare(
      `SELECT bd.*, u.full_name AS donor_name, vu.full_name AS verified_by_name
       FROM blood_donations bd
       JOIN donors d ON bd.donor_id = d.id
       JOIN users u ON d.user_id = u.id
       LEFT JOIN users vu ON bd.verified_by_user_id = vu.id
       ORDER BY bd.donation_date DESC LIMIT ? OFFSET ?`
    ).all(size, page * size) as any[];
    res.json({
      content: rows.map((r) => ({
        id: r.id, donorId: r.donor_id, donorName: r.donor_name, bloodGroup: r.blood_group,
        volumeMl: r.volume_ml, hemoglobinLevel: r.hemoglobin_level, donationDate: r.donation_date,
        verified: Boolean(r.verified), verifiedByName: r.verified_by_name, certificateCode: r.certificate_code,
      })),
      page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total,
    });
  });

  app.patch('/api/donors/:id/status', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    const donor = db.prepare('SELECT * FROM donors WHERE id = ?').get(Number(req.params.id)) as any;
    if (!donor) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Donor not found' }); return; }
    const active = req.body?.active ? 1 : 0;
    db.prepare("UPDATE users SET active = ?, updated_at = datetime('now') WHERE id = ?").run(active, donor.user_id);
    recordAudit(req.user!, 'DONOR_STATUS_CHANGED', 'Donor', String(donor.id), `Set donor account active=${Boolean(active)}`);
    const updated = db.prepare('SELECT d.*, u.full_name, u.email, u.active FROM donors d JOIN users u ON d.user_id = u.id WHERE d.id = ?').get(donor.id) as any;
    res.json(mapDonorRow(updated));
  });

  // ==================== HOSPITALS ====================
  app.get('/api/hospitals', authenticate, requireRole('ADMIN'), (req, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 12)));
    const status = req.query.status ? String(req.query.status) : null;
    const search = req.query.search ? `%${String(req.query.search).trim().toLowerCase()}%` : null;
    const where: string[] = [];
    const params: any[] = [];
    if (status) { where.push('h.approval_status = ?'); params.push(status); }
    if (search) {
      where.push('(LOWER(h.hospital_name) LIKE ? OR LOWER(h.city) LIKE ? OR LOWER(h.license_number) LIKE ?)');
      params.push(search, search, search);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (db.prepare(`SELECT COUNT(*) AS c FROM hospitals h ${whereSql}`).get(...params) as any).c;
    const rows = db.prepare(
      `SELECT h.*, u.full_name, u.email, u.active FROM hospitals h JOIN users u ON h.user_id = u.id ${whereSql} ORDER BY h.id DESC LIMIT ? OFFSET ?`
    ).all(...params, size, page * size) as any[];
    res.json({ content: rows.map(mapHospitalRow), page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total });
  });

  app.get('/api/hospitals/me', authenticate, requireRole('HOSPITAL'), (req: AuthedRequest, res) => {
    const row = db.prepare('SELECT h.*, u.full_name, u.email, u.active FROM hospitals h JOIN users u ON h.user_id = u.id WHERE h.user_id = ?').get(req.user!.id) as any;
    res.json(mapHospitalRow(row));
  });

  app.put('/api/hospitals/me', authenticate, requireRole('HOSPITAL'), (req: AuthedRequest, res) => {
    const { hospitalName, phone, city, address, contactPerson } = req.body || {};
    db.prepare(
      "UPDATE hospitals SET hospital_name = ?, phone = ?, city = ?, address = ?, contact_person = ?, updated_at = datetime('now') WHERE user_id = ?"
    ).run(hospitalName.trim(), phone.trim(), city.trim(), address.trim(), contactPerson.trim(), req.user!.id);
    const updated = db.prepare('SELECT h.*, u.full_name, u.email, u.active FROM hospitals h JOIN users u ON h.user_id = u.id WHERE h.user_id = ?').get(req.user!.id) as any;
    recordAudit(req.user!, 'HOSPITAL_PROFILE_UPDATED', 'Hospital', String(updated.id), `Updated hospital profile: ${updated.hospital_name}`);
    res.json(mapHospitalRow(updated));
  });

  app.patch('/api/hospitals/:id/approval', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    const hosp = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(Number(req.params.id)) as any;
    if (!hosp) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Hospital not found' }); return; }
    const approvalStatus = String(req.body?.approvalStatus || '');
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(approvalStatus)) {
      res.status(400).json({ status: 400, error: 'Bad Request', message: 'Invalid approval status' });
      return;
    }
    db.prepare("UPDATE hospitals SET approval_status = ?, updated_at = datetime('now') WHERE id = ?").run(approvalStatus, hosp.id);
    notifyUser(
      hosp.user_id,
      `Hospital Verification ${approvalStatus}`,
      approvalStatus === 'APPROVED' ? 'Your hospital registration has been approved. You may now submit blood requests.' : `Hospital status updated to ${approvalStatus}.`,
      'APPROVAL'
    );
    recordAudit(req.user!, 'HOSPITAL_APPROVAL_UPDATED', 'Hospital', String(hosp.id), `Updated hospital approval status to ${approvalStatus}`);
    const updated = db.prepare('SELECT h.*, u.full_name, u.email, u.active FROM hospitals h JOIN users u ON h.user_id = u.id WHERE h.id = ?').get(hosp.id) as any;
    res.json(mapHospitalRow(updated));
  });

  app.patch('/api/hospitals/:id/status', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    const hosp = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(Number(req.params.id)) as any;
    if (!hosp) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Hospital not found' }); return; }
    const active = req.body?.active ? 1 : 0;
    db.prepare("UPDATE users SET active = ?, updated_at = datetime('now') WHERE id = ?").run(active, hosp.user_id);
    recordAudit(req.user!, 'HOSPITAL_STATUS_CHANGED', 'Hospital', String(hosp.id), `Set hospital account active=${Boolean(active)}`);
    const updated = db.prepare('SELECT h.*, u.full_name, u.email, u.active FROM hospitals h JOIN users u ON h.user_id = u.id WHERE h.id = ?').get(hosp.id) as any;
    res.json(mapHospitalRow(updated));
  });

  // ==================== APPOINTMENTS ====================
  app.post('/api/appointments', authenticate, requireRole('DONOR'), (req: AuthedRequest, res) => {
    const { scheduledAt, centerName, notes } = req.body || {};
    if (!scheduledAt || !centerName) {
      res.status(400).json({ status: 400, error: 'Validation Failed', message: 'scheduledAt and centerName are required' });
      return;
    }
    const donor = db.prepare('SELECT * FROM donors WHERE user_id = ?').get(req.user!.id) as any;
    const elig = evaluateDonorEligibility({
      dateOfBirth: donor.date_of_birth,
      weightKg: donor.weight_kg,
      lastDonationDate: donor.last_donation_date,
      hasRecentIllness: Boolean(donor.has_recent_illness),
      hasChronicCondition: Boolean(donor.has_chronic_condition),
    });
    if (!elig.eligible) {
      res.status(400).json({ status: 400, error: 'Business Rule Violation', message: `Donor is currently ineligible: ${elig.notes}` });
      return;
    }
    const apptId = Number(
      db.prepare("INSERT INTO donation_appointments (donor_id, scheduled_at, center_name, status, notes) VALUES (?, ?, ?, 'SCHEDULED', ?)")
        .run(donor.id, scheduledAt, centerName.trim(), notes || null).lastInsertRowid
    );
    notifyUser(req.user!.id, 'Appointment Scheduled', `Your blood donation appointment at ${centerName.trim()} is confirmed for ${scheduledAt}.`, 'APPOINTMENT');
    recordAudit(req.user!, 'APPOINTMENT_CREATED', 'DonationAppointment', String(apptId), `Scheduled donation at ${centerName.trim()}`);
    const row = db.prepare(
      `SELECT da.*, u.full_name AS donor_name, d.blood_group AS donor_blood_group
       FROM donation_appointments da JOIN donors d ON da.donor_id = d.id JOIN users u ON d.user_id = u.id WHERE da.id = ?`
    ).get(apptId) as any;
    res.status(201).json({
      id: row.id, donorId: row.donor_id, donorName: row.donor_name, donorBloodGroup: row.donor_blood_group,
      scheduledAt: row.scheduled_at, centerName: row.center_name, status: row.status, notes: row.notes,
    });
  });

  app.get('/api/appointments/me', authenticate, requireRole('DONOR'), (req: AuthedRequest, res) => {
    const donor = db.prepare('SELECT id FROM donors WHERE user_id = ?').get(req.user!.id) as any;
    const rows = db.prepare(
      `SELECT da.*, u.full_name AS donor_name, d.blood_group AS donor_blood_group
       FROM donation_appointments da JOIN donors d ON da.donor_id = d.id JOIN users u ON d.user_id = u.id
       WHERE da.donor_id = ? ORDER BY da.scheduled_at DESC`
    ).all(donor.id) as any[];
    res.json(rows.map((row) => ({
      id: row.id, donorId: row.donor_id, donorName: row.donor_name, donorBloodGroup: row.donor_blood_group,
      scheduledAt: row.scheduled_at, centerName: row.center_name, status: row.status, notes: row.notes,
    })));
  });

  app.get('/api/appointments', authenticate, requireRole('ADMIN'), (req, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 15)));
    const total = (db.prepare('SELECT COUNT(*) AS c FROM donation_appointments').get() as any).c;
    const rows = db.prepare(
      `SELECT da.*, u.full_name AS donor_name, d.blood_group AS donor_blood_group
       FROM donation_appointments da JOIN donors d ON da.donor_id = d.id JOIN users u ON d.user_id = u.id
       ORDER BY da.scheduled_at DESC LIMIT ? OFFSET ?`
    ).all(size, page * size) as any[];
    res.json({
      content: rows.map((row) => ({
        id: row.id, donorId: row.donor_id, donorName: row.donor_name, donorBloodGroup: row.donor_blood_group,
        scheduledAt: row.scheduled_at, centerName: row.center_name, status: row.status, notes: row.notes,
      })),
      page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total,
    });
  });

  app.patch('/api/appointments/:id/status', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    const apptId = Number(req.params.id);
    const appt = db.prepare('SELECT * FROM donation_appointments WHERE id = ?').get(apptId) as any;
    if (!appt) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Appointment not found' }); return; }
    if (appt.status !== 'SCHEDULED') {
      res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Only SCHEDULED appointments can be updated' });
      return;
    }
    const { status, hemoglobinLevel, volumeMl, storageLocation } = req.body || {};
    if (status === 'COMPLETED') {
      const hb = Number(hemoglobinLevel ?? 13.5);
      if (hb < 12.5) {
        res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Hemoglobin level must be at least 12.5 g/dL for blood collection' });
        return;
      }
      const vol = Number(volumeMl ?? 450);
      const storage = storageLocation ? String(storageLocation).trim() : 'Cold Bank A-1';
      const donor = db.prepare('SELECT * FROM donors WHERE id = ?').get(appt.donor_id) as any;
      const today = todayStr();
      const exp = addDaysStr(today, 42);
      const certCode = `CERT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const unitCode = `LF-${donor.blood_group.replace('+', 'P').replace('-', 'N')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare("UPDATE donation_appointments SET status = 'COMPLETED', updated_at = datetime('now') WHERE id = ?").run(apptId);
        const donationId = Number(
          db.prepare(
            `INSERT INTO blood_donations (donor_id, appointment_id, blood_group, volume_ml, hemoglobin_level, donation_date, verified, verified_by_user_id, certificate_code)
             VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
          ).run(donor.id, apptId, donor.blood_group, vol, hb, today, req.user!.id, certCode).lastInsertRowid
        );
        const elig = evaluateDonorEligibility({
          dateOfBirth: donor.date_of_birth, weightKg: donor.weight_kg, lastDonationDate: today,
          hasRecentIllness: Boolean(donor.has_recent_illness), hasChronicCondition: Boolean(donor.has_chronic_condition),
        });
        db.prepare("UPDATE donors SET last_donation_date = ?, eligible = ?, eligibility_notes = ?, updated_at = datetime('now') WHERE id = ?")
          .run(today, elig.eligible ? 1 : 0, elig.notes, donor.id);
        const unitId = Number(
          db.prepare(
            `INSERT INTO blood_inventory (unit_code, donation_id, blood_group, status, volume_ml, collection_date, expiration_date, storage_location, verified)
             VALUES (?, ?, ?, 'AVAILABLE', ?, ?, ?, ?, 1)`
          ).run(unitCode, donationId, donor.blood_group, vol, today, exp, storage).lastInsertRowid
        );
        db.prepare("INSERT INTO inventory_transactions (inventory_unit_id, performed_by_user_id, transaction_type, notes) VALUES (?, ?, 'ADDED', ?)")
          .run(unitId, req.user!.id, `Verified blood donation #${donationId} (${certCode})`);
        notifyUser(donor.user_id, 'Donation Verified & Certificate Ready', `Thank you! Your ${donor.blood_group} donation was verified. Certificate: ${certCode}`, 'DONATION');
        recordAudit(req.user!, 'DONATION_VERIFIED', 'BloodDonation', String(donationId), `Verified donation and created blood unit ${unitCode}`);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } else {
      db.prepare("UPDATE donation_appointments SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, apptId);
      recordAudit(req.user!, 'APPOINTMENT_STATUS_UPDATED', 'DonationAppointment', String(apptId), `Updated appointment status to ${status}`);
    }
    const row = db.prepare(
      `SELECT da.*, u.full_name AS donor_name, d.blood_group AS donor_blood_group
       FROM donation_appointments da JOIN donors d ON da.donor_id = d.id JOIN users u ON d.user_id = u.id WHERE da.id = ?`
    ).get(apptId) as any;
    res.json({
      id: row.id, donorId: row.donor_id, donorName: row.donor_name, donorBloodGroup: row.donor_blood_group,
      scheduledAt: row.scheduled_at, centerName: row.center_name, status: row.status, notes: row.notes,
    });
  });

  app.delete('/api/appointments/:id', authenticate, requireRole('DONOR'), (req: AuthedRequest, res) => {
    const apptId = Number(req.params.id);
    const donor = db.prepare('SELECT id FROM donors WHERE user_id = ?').get(req.user!.id) as any;
    const appt = db.prepare('SELECT * FROM donation_appointments WHERE id = ?').get(apptId) as any;
    if (!appt) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Appointment not found' }); return; }
    if (appt.donor_id !== donor.id) { res.status(403).json({ status: 403, error: 'Forbidden', message: 'You may only cancel your own appointments' }); return; }
    if (appt.status !== 'SCHEDULED') { res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Only scheduled appointments can be cancelled' }); return; }
    db.prepare("UPDATE donation_appointments SET status = 'CANCELLED', updated_at = datetime('now') WHERE id = ?").run(apptId);
    recordAudit(req.user!, 'APPOINTMENT_CANCELLED', 'DonationAppointment', String(apptId), 'Donor cancelled pending appointment');
    res.json({ message: 'Appointment cancelled' });
  });

  // ==================== BLOOD INVENTORY ====================
  app.get('/api/inventory/summary', (_req, res) => {
    res.json(getInventorySummary());
  });

  app.get('/api/inventory/compatibility', (_req, res) => {
    res.json({
      disclaimer: 'Educational RBC compatibility reference only. Clinical verification and crossmatching are mandatory before any transfusion.',
      recipientToCompatibleDonors: RBC_COMPATIBILITY,
    });
  });

  app.get('/api/inventory', authenticate, requireRole('ADMIN', 'HOSPITAL'), (req, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 15)));
    const bg = req.query.bloodGroup ? normalizeBloodGroup(String(req.query.bloodGroup)) : null;
    const status = req.query.status ? String(req.query.status) : null;
    const search = req.query.search ? `%${String(req.query.search).trim().toLowerCase()}%` : null;
    const where: string[] = [];
    const params: any[] = [];
    if (bg) { where.push('blood_group = ?'); params.push(bg); }
    if (status) { where.push('status = ?'); params.push(status); }
    if (search) { where.push('(LOWER(unit_code) LIKE ? OR LOWER(storage_location) LIKE ?)'); params.push(search, search); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (db.prepare(`SELECT COUNT(*) AS c FROM blood_inventory ${whereSql}`).get(...params) as any).c;
    const rows = db.prepare(`SELECT * FROM blood_inventory ${whereSql} ORDER BY expiration_date ASC LIMIT ? OFFSET ?`).all(...params, size, page * size) as any[];
    res.json({ content: rows.map(mapInventoryRow), page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total });
  });

  app.get('/api/inventory/group/:bloodGroup', authenticate, requireRole('ADMIN', 'HOSPITAL'), (req, res) => {
    const bg = normalizeBloodGroup(req.params.bloodGroup);
    const rows = db.prepare("SELECT * FROM blood_inventory WHERE blood_group = ? AND status = 'AVAILABLE' AND verified = 1 AND expiration_date >= ? ORDER BY expiration_date ASC")
      .all(bg, todayStr()) as any[];
    res.json(rows.map(mapInventoryRow));
  });

  app.post('/api/inventory', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    try {
      const { unitCode, bloodGroup, volumeMl, collectionDate, expirationDate, storageLocation, verified } = req.body || {};
      const code = String(unitCode || '').trim().toUpperCase();
      if (!code || !bloodGroup || !collectionDate || !expirationDate || !storageLocation) {
        res.status(400).json({ status: 400, error: 'Validation Failed', message: 'All blood unit fields are required' });
        return;
      }
      if (db.prepare('SELECT id FROM blood_inventory WHERE UPPER(unit_code) = ?').get(code)) {
        res.status(409).json({ status: 409, error: 'Conflict', message: `Blood unit code already exists: ${code}` });
        return;
      }
      if (expirationDate < todayStr()) {
        res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Cannot register an already expired blood unit' });
        return;
      }
      if (expirationDate < collectionDate) {
        res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Expiration date cannot precede collection date' });
        return;
      }
      const bg = normalizeBloodGroup(bloodGroup);
      db.exec('BEGIN IMMEDIATE');
      try {
        const unitId = Number(
          db.prepare(
            `INSERT INTO blood_inventory (unit_code, blood_group, status, volume_ml, collection_date, expiration_date, storage_location, verified)
             VALUES (?, ?, 'AVAILABLE', ?, ?, ?, ?, ?)`
          ).run(code, bg, Number(volumeMl || 450), collectionDate, expirationDate, storageLocation.trim(), verified !== false ? 1 : 0).lastInsertRowid
        );
        db.prepare("INSERT INTO inventory_transactions (inventory_unit_id, performed_by_user_id, transaction_type, notes) VALUES (?, ?, 'ADDED', ?)")
          .run(unitId, req.user!.id, `Manual blood bank unit intake (${storageLocation.trim()})`);
        recordAudit(req.user!, 'INVENTORY_UNIT_ADDED', 'BloodInventory', String(unitId), `Added blood unit ${code} (${bg})`);
        db.exec('COMMIT');
        const created = db.prepare('SELECT * FROM blood_inventory WHERE id = ?').get(unitId) as any;
        res.status(201).json(mapInventoryRow(created));
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } catch (err: any) {
      res.status(400).json({ status: 400, error: 'Bad Request', message: err.message });
    }
  });

  app.patch('/api/inventory/:id/status', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    const unitId = Number(req.params.id);
    const unit = db.prepare('SELECT * FROM blood_inventory WHERE id = ?').get(unitId) as any;
    if (!unit) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Blood unit not found' }); return; }
    const { status, notes } = req.body || {};
    if (unit.status === 'ISSUED') {
      res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Issued blood units cannot be modified' });
      return;
    }
    if (unit.status === 'RESERVED' && status === 'AVAILABLE') {
      res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Reserved blood units must be released via request cancellation' });
      return;
    }
    if (status === 'AVAILABLE' && unit.expiration_date < todayStr()) {
      res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Expired blood units cannot be restored to AVAILABLE' });
      return;
    }
    const txType = status === 'AVAILABLE' ? 'RELEASED' : status;
    db.prepare("UPDATE blood_inventory SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, unitId);
    db.prepare('INSERT INTO inventory_transactions (inventory_unit_id, performed_by_user_id, transaction_type, notes) VALUES (?, ?, ?, ?)')
      .run(unitId, req.user!.id, txType, notes || `Status updated to ${status}`);
    recordAudit(req.user!, 'INVENTORY_STATUS_UPDATED', 'BloodInventory', String(unitId), `Updated unit ${unit.unit_code} to ${status}`);
    const updated = db.prepare('SELECT * FROM blood_inventory WHERE id = ?').get(unitId) as any;
    res.json(mapInventoryRow(updated));
  });

  app.get('/api/inventory/low-stock', authenticate, requireRole('ADMIN', 'HOSPITAL'), (_req, res) => {
    res.json(getInventorySummary().filter((g) => g.lowStock));
  });

  app.get('/api/inventory/expiring', authenticate, requireRole('ADMIN'), (_req, res) => {
    const today = todayStr();
    const limit = addDaysStr(today, EXPIRING_DAYS_THRESHOLD);
    const rows = db.prepare("SELECT * FROM blood_inventory WHERE status = 'AVAILABLE' AND expiration_date BETWEEN ? AND ? ORDER BY expiration_date ASC")
      .all(today, limit) as any[];
    res.json(rows.map(mapInventoryRow));
  });

  app.get('/api/inventory/transactions', authenticate, requireRole('ADMIN'), (req, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 15)));
    const total = (db.prepare('SELECT COUNT(*) AS c FROM inventory_transactions').get() as any).c;
    const rows = db.prepare(
      `SELECT it.*, bi.unit_code, bi.blood_group, br.request_code, u.full_name AS performed_by_name
       FROM inventory_transactions it
       JOIN blood_inventory bi ON it.inventory_unit_id = bi.id
       LEFT JOIN blood_requests br ON it.blood_request_id = br.id
       LEFT JOIN users u ON it.performed_by_user_id = u.id
       ORDER BY it.id DESC LIMIT ? OFFSET ?`
    ).all(size, page * size) as any[];
    res.json({
      content: rows.map((r) => ({
        id: r.id, unitCode: r.unit_code, bloodGroup: r.blood_group, transactionType: r.transaction_type,
        requestCode: r.request_code, performedByName: r.performed_by_name || 'System Scheduler', notes: r.notes, createdAt: r.created_at,
      })),
      page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total,
    });
  });

  // ==================== BLOOD REQUESTS ====================
  app.post('/api/requests', authenticate, requireRole('HOSPITAL'), (req: AuthedRequest, res) => {
    try {
      const hosp = db.prepare('SELECT * FROM hospitals WHERE user_id = ?').get(req.user!.id) as any;
      if (!hosp || hosp.approval_status !== 'APPROVED') {
        res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Hospital must be APPROVED by an administrator before submitting blood requests' });
        return;
      }
      const { bloodGroup, unitsRequested, urgency, patientReference, clinicalIndication, requiredByDate } = req.body || {};
      const bg = normalizeBloodGroup(bloodGroup);
      const units = Number(unitsRequested);
      if (!units || units < 1 || units > 20 || !patientReference || !clinicalIndication || !requiredByDate) {
        res.status(400).json({ status: 400, error: 'Validation Failed', message: 'Invalid blood request fields' });
        return;
      }
      const reqCode = `REQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const requestId = Number(
        db.prepare(
          `INSERT INTO blood_requests (request_code, hospital_id, blood_group, units_requested, urgency, status, patient_reference, clinical_indication, required_by_date)
           VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)`
        ).run(reqCode, hosp.id, bg, units, urgency || 'NORMAL', patientReference.trim(), clinicalIndication.trim(), requiredByDate).lastInsertRowid
      );
      if (urgency === 'CRITICAL' || urgency === 'URGENT') {
        const admins = db.prepare("SELECT id FROM users WHERE role = 'ADMIN'").all() as { id: number }[];
        for (const a of admins) {
          notifyUser(a.id, `${urgency} Blood Request: ${bg}`, `${hosp.hospital_name} requested ${units} units (${reqCode}) for review.`, 'REQUEST');
        }
      }
      recordAudit(req.user!, 'BLOOD_REQUEST_CREATED', 'BloodRequest', String(requestId), `Submitted ${urgency || 'NORMAL'} request ${reqCode} for ${units}x ${bg}`);
      const row = db.prepare('SELECT br.*, h.hospital_name FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id WHERE br.id = ?').get(requestId) as any;
      res.status(201).json(mapRequestRow(row));
    } catch (err: any) {
      res.status(400).json({ status: 400, error: 'Bad Request', message: err.message });
    }
  });

  app.get('/api/requests', authenticate, requireRole('ADMIN'), (req, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 15)));
    const status = req.query.status ? String(req.query.status) : null;
    const urgency = req.query.urgency ? String(req.query.urgency) : null;
    const search = req.query.search ? `%${String(req.query.search).trim().toLowerCase()}%` : null;
    const where: string[] = [];
    const params: any[] = [];
    if (status) { where.push('br.status = ?'); params.push(status); }
    if (urgency) { where.push('br.urgency = ?'); params.push(urgency); }
    if (search) {
      where.push('(LOWER(br.request_code) LIKE ? OR LOWER(h.hospital_name) LIKE ? OR LOWER(br.patient_reference) LIKE ?)');
      params.push(search, search, search);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (db.prepare(`SELECT COUNT(*) AS c FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id ${whereSql}`).get(...params) as any).c;
    const rows = db.prepare(
      `SELECT br.*, h.hospital_name, ru.full_name AS reviewed_by_name
       FROM blood_requests br
       JOIN hospitals h ON br.hospital_id = h.id
       LEFT JOIN users ru ON br.reviewed_by_user_id = ru.id
       ${whereSql}
       ORDER BY CASE br.urgency WHEN 'CRITICAL' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END, br.id DESC
       LIMIT ? OFFSET ?`
    ).all(...params, size, page * size) as any[];
    res.json({ content: rows.map(mapRequestRow), page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total });
  });

  app.get('/api/requests/me', authenticate, requireRole('HOSPITAL'), (req: AuthedRequest, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 15)));
    const hosp = db.prepare('SELECT id FROM hospitals WHERE user_id = ?').get(req.user!.id) as any;
    const total = (db.prepare('SELECT COUNT(*) AS c FROM blood_requests WHERE hospital_id = ?').get(hosp.id) as any).c;
    const rows = db.prepare(
      `SELECT br.*, h.hospital_name, ru.full_name AS reviewed_by_name
       FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id
       LEFT JOIN users ru ON br.reviewed_by_user_id = ru.id
       WHERE br.hospital_id = ? ORDER BY br.id DESC LIMIT ? OFFSET ?`
    ).all(hosp.id, size, page * size) as any[];
    res.json({ content: rows.map(mapRequestRow), page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total });
  });

  app.get('/api/requests/:id', authenticate, requireRole('ADMIN', 'HOSPITAL'), (req: AuthedRequest, res) => {
    const row = db.prepare(
      `SELECT br.*, h.hospital_name, h.user_id AS hospital_user_id, ru.full_name AS reviewed_by_name
       FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id LEFT JOIN users ru ON br.reviewed_by_user_id = ru.id
       WHERE br.id = ?`
    ).get(Number(req.params.id)) as any;
    if (!row) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Blood request not found' }); return; }
    if (req.user!.role === 'HOSPITAL' && row.hospital_user_id !== req.user!.id) {
      res.status(403).json({ status: 403, error: 'Forbidden', message: 'Cannot view requests belonging to another hospital' });
      return;
    }
    res.json(mapRequestRow(row));
  });

  app.patch('/api/requests/:id/approve', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    const reqId = Number(req.params.id);
    const notes = req.body?.clinicalVerificationNotes ? String(req.body.clinicalVerificationNotes).trim() : null;
    const today = todayStr();

    db.exec('BEGIN IMMEDIATE');
    try {
      const request = db.prepare('SELECT br.*, h.hospital_name, h.user_id AS hospital_user_id FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id WHERE br.id = ?').get(reqId) as any;
      if (!request) { db.exec('ROLLBACK'); res.status(404).json({ status: 404, error: 'Not Found', message: 'Blood request not found' }); return; }
      if (!REQUEST_TRANSITIONS[request.status]?.includes('RESERVED')) {
        db.exec('ROLLBACK');
        res.status(400).json({ status: 400, error: 'Invalid Status Transition', message: `Cannot approve/reserve request from status ${request.status}` });
        return;
      }
      const candidates = db.prepare(
        `SELECT * FROM blood_inventory
         WHERE blood_group = ? AND status = 'AVAILABLE' AND verified = 1 AND expiration_date >= ?
         ORDER BY expiration_date ASC LIMIT ?`
      ).all(request.blood_group, today, request.units_requested) as any[];

      if (candidates.length < request.units_requested) {
        db.exec('ROLLBACK');
        res.status(400).json({
          status: 400,
          error: 'Insufficient Inventory',
          message: `Insufficient verified non-expired ${request.blood_group} inventory: requested ${request.units_requested}, available ${candidates.length}`,
        });
        return;
      }

      for (const unit of candidates) {
        db.prepare("UPDATE blood_inventory SET status = 'RESERVED', version = version + 1, updated_at = datetime('now') WHERE id = ?").run(unit.id);
        db.prepare("INSERT INTO blood_request_allocations (blood_request_id, inventory_unit_id, allocation_status) VALUES (?, ?, 'RESERVED')").run(reqId, unit.id);
        db.prepare("INSERT INTO inventory_transactions (inventory_unit_id, blood_request_id, performed_by_user_id, transaction_type, notes) VALUES (?, ?, ?, 'RESERVED', ?)")
          .run(unit.id, reqId, req.user!.id, `Reserved for ${request.request_code} (${request.hospital_name})`);
      }

      db.prepare(
        "UPDATE blood_requests SET status = 'RESERVED', reviewed_by_user_id = ?, reviewed_at = datetime('now'), clinical_verification_notes = COALESCE(?, clinical_verification_notes), updated_at = datetime('now') WHERE id = ?"
      ).run(req.user!.id, notes, reqId);

      notifyUser(request.hospital_user_id, 'Blood Request Approved & Units Reserved', `Request ${request.request_code} (${request.units_requested}x ${request.blood_group}) has reserved units pending crossmatch verification.`, 'REQUEST');
      recordAudit(req.user!, 'BLOOD_REQUEST_RESERVED', 'BloodRequest', String(reqId), `Approved and reserved ${candidates.length} units for ${request.request_code}`);
      db.exec('COMMIT');

      const updated = db.prepare('SELECT br.*, h.hospital_name, ru.full_name AS reviewed_by_name FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id LEFT JOIN users ru ON br.reviewed_by_user_id = ru.id WHERE br.id = ?').get(reqId) as any;
      res.json(mapRequestRow(updated));
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  app.patch('/api/requests/:id/reject', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    const reqId = Number(req.params.id);
    const reason = String(req.body?.rejectionReason || '').trim();
    if (!reason) { res.status(400).json({ status: 400, error: 'Validation Failed', message: 'rejectionReason is required' }); return; }
    const request = db.prepare('SELECT br.*, h.user_id AS hospital_user_id FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id WHERE br.id = ?').get(reqId) as any;
    if (!request) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Blood request not found' }); return; }
    if (!REQUEST_TRANSITIONS[request.status]?.includes('REJECTED')) {
      res.status(400).json({ status: 400, error: 'Invalid Status Transition', message: `Cannot reject request from status ${request.status}` });
      return;
    }
    db.prepare("UPDATE blood_requests SET status = 'REJECTED', reviewed_by_user_id = ?, reviewed_at = datetime('now'), rejection_reason = ?, updated_at = datetime('now') WHERE id = ?")
      .run(req.user!.id, reason, reqId);
    notifyUser(request.hospital_user_id, 'Blood Request Rejected', `Request ${request.request_code} was rejected: ${reason}`, 'REQUEST');
    recordAudit(req.user!, 'BLOOD_REQUEST_REJECTED', 'BloodRequest', String(reqId), `Rejected request ${request.request_code}: ${reason}`);
    const updated = db.prepare('SELECT br.*, h.hospital_name, ru.full_name AS reviewed_by_name FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id LEFT JOIN users ru ON br.reviewed_by_user_id = ru.id WHERE br.id = ?').get(reqId) as any;
    res.json(mapRequestRow(updated));
  });

  app.patch('/api/requests/:id/issue', authenticate, requireRole('ADMIN'), (req: AuthedRequest, res) => {
    const reqId = Number(req.params.id);
    const { crossmatchVerified, clinicalVerificationNotes } = req.body || {};
    if (!crossmatchVerified || !clinicalVerificationNotes) {
      res.status(400).json({ status: 400, error: 'Business Rule Violation', message: 'Clinical verification and crossmatching must be confirmed prior to issuing blood units' });
      return;
    }
    const today = todayStr();
    db.exec('BEGIN IMMEDIATE');
    try {
      const request = db.prepare('SELECT br.*, h.user_id AS hospital_user_id FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id WHERE br.id = ?').get(reqId) as any;
      if (!request) { db.exec('ROLLBACK'); res.status(404).json({ status: 404, error: 'Not Found', message: 'Blood request not found' }); return; }
      if (!REQUEST_TRANSITIONS[request.status]?.includes('ISSUED')) {
        db.exec('ROLLBACK');
        res.status(400).json({ status: 400, error: 'Invalid Status Transition', message: `Request must be RESERVED before issuing; current status is ${request.status}` });
        return;
      }
      const allocs = db.prepare(
        `SELECT bra.id AS alloc_id, bi.id AS unit_id, bi.unit_code, bi.expiration_date
         FROM blood_request_allocations bra JOIN blood_inventory bi ON bra.inventory_unit_id = bi.id
         WHERE bra.blood_request_id = ? AND bra.allocation_status = 'RESERVED'`
      ).all(reqId) as any[];

      for (const a of allocs) {
        if (a.expiration_date < today) {
          db.exec('ROLLBACK');
          res.status(400).json({ status: 400, error: 'Business Rule Violation', message: `Cannot issue expired unit ${a.unit_code}` });
          return;
        }
        db.prepare("UPDATE blood_inventory SET status = 'ISSUED', updated_at = datetime('now') WHERE id = ?").run(a.unit_id);
        db.prepare("UPDATE blood_request_allocations SET allocation_status = 'ISSUED', updated_at = datetime('now') WHERE id = ?").run(a.alloc_id);
        db.prepare("INSERT INTO inventory_transactions (inventory_unit_id, blood_request_id, performed_by_user_id, transaction_type, notes) VALUES (?, ?, ?, 'ISSUED', ?)")
          .run(a.unit_id, reqId, req.user!.id, `Issued after crossmatch verification: ${String(clinicalVerificationNotes).trim()}`);
      }

      db.prepare(
        "UPDATE blood_requests SET status = 'ISSUED', crossmatch_verified = 1, clinical_verification_notes = ?, reviewed_by_user_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
      ).run(String(clinicalVerificationNotes).trim(), req.user!.id, reqId);
      notifyUser(request.hospital_user_id, 'Blood Units Issued', `Crossmatch verified and ${request.units_requested} units issued for ${request.request_code}.`, 'REQUEST');
      recordAudit(req.user!, 'BLOOD_REQUEST_ISSUED', 'BloodRequest', String(reqId), `Issued units for ${request.request_code}`);
      db.exec('COMMIT');

      const updated = db.prepare('SELECT br.*, h.hospital_name, ru.full_name AS reviewed_by_name FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id LEFT JOIN users ru ON br.reviewed_by_user_id = ru.id WHERE br.id = ?').get(reqId) as any;
      res.json(mapRequestRow(updated));
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  app.patch('/api/requests/:id/cancel', authenticate, requireRole('ADMIN', 'HOSPITAL'), (req: AuthedRequest, res) => {
    const reqId = Number(req.params.id);
    const today = todayStr();
    db.exec('BEGIN IMMEDIATE');
    try {
      const request = db.prepare('SELECT br.*, h.user_id AS hospital_user_id FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id WHERE br.id = ?').get(reqId) as any;
      if (!request) { db.exec('ROLLBACK'); res.status(404).json({ status: 404, error: 'Not Found', message: 'Blood request not found' }); return; }
      if (req.user!.role === 'HOSPITAL' && request.hospital_user_id !== req.user!.id) {
        db.exec('ROLLBACK');
        res.status(403).json({ status: 403, error: 'Forbidden', message: "Cannot cancel another hospital's blood request" });
        return;
      }
      if (!REQUEST_TRANSITIONS[request.status]?.includes('CANCELLED')) {
        db.exec('ROLLBACK');
        res.status(400).json({ status: 400, error: 'Invalid Status Transition', message: `Cannot cancel request in status ${request.status}` });
        return;
      }
      const allocs = db.prepare(
        `SELECT bra.id AS alloc_id, bi.id AS unit_id, bi.expiration_date
         FROM blood_request_allocations bra JOIN blood_inventory bi ON bra.inventory_unit_id = bi.id
         WHERE bra.blood_request_id = ? AND bra.allocation_status = 'RESERVED'`
      ).all(reqId) as any[];

      for (const a of allocs) {
        const restored = a.expiration_date < today ? 'EXPIRED' : 'AVAILABLE';
        db.prepare("UPDATE blood_inventory SET status = ?, updated_at = datetime('now') WHERE id = ?").run(restored, a.unit_id);
        db.prepare("UPDATE blood_request_allocations SET allocation_status = 'RELEASED', released_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(a.alloc_id);
        db.prepare('INSERT INTO inventory_transactions (inventory_unit_id, blood_request_id, performed_by_user_id, transaction_type, notes) VALUES (?, ?, ?, ?, ?)')
          .run(a.unit_id, reqId, req.user!.id, restored === 'EXPIRED' ? 'EXPIRED' : 'RELEASED', `Released from cancelled request ${request.request_code}`);
      }
      db.prepare("UPDATE blood_requests SET status = 'CANCELLED', updated_at = datetime('now') WHERE id = ?").run(reqId);
      recordAudit(req.user!, 'BLOOD_REQUEST_CANCELLED', 'BloodRequest', String(reqId), `Cancelled request ${request.request_code} and released ${allocs.length} reserved units`);
      db.exec('COMMIT');

      const updated = db.prepare('SELECT br.*, h.hospital_name, ru.full_name AS reviewed_by_name FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id LEFT JOIN users ru ON br.reviewed_by_user_id = ru.id WHERE br.id = ?').get(reqId) as any;
      res.json(mapRequestRow(updated));
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // ==================== DASHBOARDS ====================
  app.get('/api/dashboard/admin', authenticate, requireRole('ADMIN'), (_req, res) => {
    const summary = getInventorySummary();
    const availableBloodUnits = summary.reduce((acc, s) => acc + s.availableUnits, 0);
    const lowStockBloodGroups = summary.filter((s) => s.lowStock).map((s) => s.bloodGroup);

    const totalDonors = (db.prepare('SELECT COUNT(*) AS c FROM donors').get() as any).c;
    const totalHospitals = (db.prepare('SELECT COUNT(*) AS c FROM hospitals').get() as any).c;
    const completedDonations = (db.prepare('SELECT COUNT(*) AS c FROM blood_donations WHERE verified = 1').get() as any).c;
    const pendingRequests = (db.prepare("SELECT COUNT(*) AS c FROM blood_requests WHERE status = 'PENDING'").get() as any).c;
    const approvedOrReservedRequests = (db.prepare("SELECT COUNT(*) AS c FROM blood_requests WHERE status IN ('APPROVED', 'RESERVED')").get() as any).c;
    const criticalRequests = (db.prepare("SELECT COUNT(*) AS c FROM blood_requests WHERE urgency = 'CRITICAL' AND status IN ('PENDING', 'APPROVED', 'RESERVED')").get() as any).c;
    const expiredBloodUnits = (db.prepare("SELECT COUNT(*) AS c FROM blood_inventory WHERE status = 'EXPIRED'").get() as any).c;

    const monthlyTrends: { month: string; donationsCount: number; requestsCount: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const ym = d.toISOString().slice(0, 7);
      const donationsCount = (db.prepare("SELECT COUNT(*) AS c FROM blood_donations WHERE substr(donation_date, 1, 7) = ?").get(ym) as any).c;
      const requestsCount = (db.prepare("SELECT COUNT(*) AS c FROM blood_requests WHERE substr(created_at, 1, 7) = ?").get(ym) as any).c;
      monthlyTrends.push({ month: ym, donationsCount, requestsCount });
    }

    const recentTransactions = (db.prepare(
      `SELECT it.*, bi.unit_code, bi.blood_group, br.request_code, u.full_name AS performed_by_name
       FROM inventory_transactions it
       JOIN blood_inventory bi ON it.inventory_unit_id = bi.id
       LEFT JOIN blood_requests br ON it.blood_request_id = br.id
       LEFT JOIN users u ON it.performed_by_user_id = u.id
       ORDER BY it.id DESC LIMIT 15`
    ).all() as any[]).map((r) => ({
      id: r.id, unitCode: r.unit_code, bloodGroup: r.blood_group, transactionType: r.transaction_type,
      requestCode: r.request_code, performedByName: r.performed_by_name || 'System Scheduler', notes: r.notes, createdAt: r.created_at,
    }));

    res.json({
      totalDonors,
      totalHospitals,
      availableBloodUnits,
      completedDonations,
      pendingRequests,
      approvedOrReservedRequests,
      criticalRequests,
      expiredBloodUnits,
      bloodGroupAvailability: summary,
      monthlyTrends,
      lowStockBloodGroups,
      recentTransactions,
    });
  });

  app.get('/api/dashboard/donor', authenticate, requireRole('DONOR'), (req: AuthedRequest, res) => {
    const donorRow = db.prepare('SELECT d.*, u.full_name, u.email, u.active FROM donors d JOIN users u ON d.user_id = u.id WHERE d.user_id = ?').get(req.user!.id) as any;
    const upcomingAppointmentsCount = (db.prepare("SELECT COUNT(*) AS c FROM donation_appointments WHERE donor_id = ? AND status = 'SCHEDULED'").get(donorRow.id) as any).c;
    const completedDonationsCount = (db.prepare('SELECT COUNT(*) AS c FROM blood_donations WHERE donor_id = ? AND verified = 1').get(donorRow.id) as any).c;
    const unreadNotificationsCount = (db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user!.id) as any).c;

    const upcomingAppointments = (db.prepare(
      `SELECT da.*, u.full_name AS donor_name, d.blood_group AS donor_blood_group
       FROM donation_appointments da JOIN donors d ON da.donor_id = d.id JOIN users u ON d.user_id = u.id
       WHERE da.donor_id = ? ORDER BY da.scheduled_at DESC LIMIT 5`
    ).all(donorRow.id) as any[]).map((row) => ({
      id: row.id, donorId: row.donor_id, donorName: row.donor_name, donorBloodGroup: row.donor_blood_group,
      scheduledAt: row.scheduled_at, centerName: row.center_name, status: row.status, notes: row.notes,
    }));

    const recentDonations = (db.prepare(
      `SELECT bd.*, u.full_name AS donor_name, vu.full_name AS verified_by_name
       FROM blood_donations bd JOIN donors d ON bd.donor_id = d.id JOIN users u ON d.user_id = u.id LEFT JOIN users vu ON bd.verified_by_user_id = vu.id
       WHERE bd.donor_id = ? ORDER BY bd.donation_date DESC LIMIT 5`
    ).all(donorRow.id) as any[]).map((r) => ({
      id: r.id, donorId: r.donor_id, donorName: r.donor_name, bloodGroup: r.blood_group,
      volumeMl: r.volume_ml, hemoglobinLevel: r.hemoglobin_level, donationDate: r.donation_date,
      verified: Boolean(r.verified), verifiedByName: r.verified_by_name, certificateCode: r.certificate_code,
    }));

    res.json({
      profile: mapDonorRow(donorRow),
      upcomingAppointmentsCount,
      completedDonationsCount,
      unreadNotificationsCount,
      upcomingAppointments,
      recentDonations,
    });
  });

  app.get('/api/dashboard/hospital', authenticate, requireRole('HOSPITAL'), (req: AuthedRequest, res) => {
    const hospRow = db.prepare('SELECT h.*, u.full_name, u.email, u.active FROM hospitals h JOIN users u ON h.user_id = u.id WHERE h.user_id = ?').get(req.user!.id) as any;
    const totalRequestsCount = (db.prepare('SELECT COUNT(*) AS c FROM blood_requests WHERE hospital_id = ?').get(hospRow.id) as any).c;
    const pendingRequestsCount = (db.prepare("SELECT COUNT(*) AS c FROM blood_requests WHERE hospital_id = ? AND status = 'PENDING'").get(hospRow.id) as any).c;
    const reservedOrIssuedRequestsCount = (db.prepare("SELECT COUNT(*) AS c FROM blood_requests WHERE hospital_id = ? AND status IN ('RESERVED', 'ISSUED')").get(hospRow.id) as any).c;
    const unreadNotificationsCount = (db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user!.id) as any).c;
    const recentRequests = (db.prepare(
      `SELECT br.*, h.hospital_name, ru.full_name AS reviewed_by_name
       FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id LEFT JOIN users ru ON br.reviewed_by_user_id = ru.id
       WHERE br.hospital_id = ? ORDER BY br.id DESC LIMIT 10`
    ).all(hospRow.id) as any[]).map(mapRequestRow);

    res.json({
      profile: mapHospitalRow(hospRow),
      totalRequestsCount,
      pendingRequestsCount,
      reservedOrIssuedRequestsCount,
      unreadNotificationsCount,
      bloodAvailability: getInventorySummary(),
      recentRequests,
    });
  });

  // ==================== NOTIFICATIONS ====================
  app.get('/api/notifications', authenticate, (req: AuthedRequest, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 20)));
    const total = (db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ?').get(req.user!.id) as any).c;
    const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?')
      .all(req.user!.id, size, page * size) as any[];
    res.json({
      content: rows.map((n) => ({ id: n.id, title: n.title, message: n.message, category: n.category, read: Boolean(n.is_read), createdAt: n.created_at })),
      page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total,
    });
  });

  app.patch('/api/notifications/:id/read', authenticate, (req: AuthedRequest, res) => {
    const n = db.prepare('SELECT * FROM notifications WHERE id = ?').get(Number(req.params.id)) as any;
    if (!n) { res.status(404).json({ status: 404, error: 'Not Found', message: 'Notification not found' }); return; }
    if (n.user_id !== req.user!.id) { res.status(403).json({ status: 403, error: 'Forbidden', message: "Cannot modify another user's notification" }); return; }
    db.prepare("UPDATE notifications SET is_read = 1, updated_at = datetime('now') WHERE id = ?").run(n.id);
    res.json({ id: n.id, title: n.title, message: n.message, category: n.category, read: true, createdAt: n.created_at });
  });

  // ==================== REPORTS & AUDIT LOGS ====================
  app.get('/api/reports/inventory/csv', authenticate, requireRole('ADMIN'), (_req, res) => {
    const rows = db.prepare('SELECT * FROM blood_inventory ORDER BY id ASC').all() as any[];
    const lines = ['Unit Code,Blood Group,Status,Volume (mL),Collection Date,Expiration Date,Storage Location,Verified'];
    for (const u of rows) {
      lines.push([u.unit_code, u.blood_group, u.status, u.volume_ml, u.collection_date, u.expiration_date, u.storage_location, Boolean(u.verified)].map(csvEscape).join(','));
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=lifeflow-inventory.csv');
    res.send(lines.join('\n'));
  });

  app.get('/api/reports/requests/csv', authenticate, requireRole('ADMIN', 'HOSPITAL'), (req: AuthedRequest, res) => {
    let rows: any[];
    if (req.user!.role === 'HOSPITAL') {
      const hosp = db.prepare('SELECT id FROM hospitals WHERE user_id = ?').get(req.user!.id) as any;
      rows = db.prepare('SELECT br.*, h.hospital_name FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id WHERE br.hospital_id = ? ORDER BY br.id DESC').all(hosp.id) as any[];
    } else {
      rows = db.prepare('SELECT br.*, h.hospital_name FROM blood_requests br JOIN hospitals h ON br.hospital_id = h.id ORDER BY br.id DESC').all() as any[];
    }
    const lines = ['Request Code,Hospital,Blood Group,Units,Urgency,Status,Patient Ref,Required By,Crossmatch Verified'];
    for (const r of rows) {
      lines.push([r.request_code, r.hospital_name, r.blood_group, r.units_requested, r.urgency, r.status, r.patient_reference, r.required_by_date, Boolean(r.crossmatch_verified)].map(csvEscape).join(','));
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=lifeflow-requests.csv');
    res.send(lines.join('\n'));
  });

  app.get('/api/reports/donations/csv', authenticate, requireRole('ADMIN'), (_req, res) => {
    const rows = db.prepare('SELECT bd.*, u.full_name AS donor_name FROM blood_donations bd JOIN donors d ON bd.donor_id = d.id JOIN users u ON d.user_id = u.id ORDER BY bd.id DESC').all() as any[];
    const lines = ['Donation ID,Donor Name,Blood Group,Volume (mL),Hemoglobin,Donation Date,Verified,Certificate Code'];
    for (const d of rows) {
      lines.push([d.id, d.donor_name, d.blood_group, d.volume_ml, d.hemoglobin_level, d.donation_date, Boolean(d.verified), d.certificate_code].map(csvEscape).join(','));
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=lifeflow-donations.csv');
    res.send(lines.join('\n'));
  });

  app.get('/api/reports/fulfillment', authenticate, requireRole('ADMIN'), (_req, res) => {
    const rows = db.prepare(
      `SELECT blood_group,
              COUNT(*) AS total_requests,
              SUM(CASE WHEN status = 'ISSUED' THEN 1 ELSE 0 END) AS issued_count,
              SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending_count,
              COALESCE(SUM(units_requested), 0) AS total_units_requested
       FROM blood_requests
       GROUP BY blood_group
       ORDER BY total_requests DESC`
    ).all();
    res.json(rows);
  });

  app.get('/api/audit-logs', authenticate, requireRole('ADMIN'), (req, res) => {
    const page = Math.max(0, Number(req.query.page || 0));
    const size = Math.min(100, Math.max(1, Number(req.query.size || 20)));
    const total = (db.prepare('SELECT COUNT(*) AS c FROM audit_logs').get() as any).c;
    const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ? OFFSET ?').all(size, page * size) as any[];
    res.json({
      content: rows.map((l) => ({ id: l.id, actorEmail: l.actor_email, action: l.action, entityType: l.entity_type, entityId: l.entity_id, details: l.details, createdAt: l.created_at })),
      page, size, totalElements: total, totalPages: Math.ceil(total / size), last: (page + 1) * size >= total,
    });
  });

  // Frontend Vite / Static Integration
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LifeFlow server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LifeFlow server:', err);
  process.exit(1);
});
