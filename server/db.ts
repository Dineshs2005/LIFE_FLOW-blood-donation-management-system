import { DatabaseSync } from 'node:sqlite';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'lifeflow.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS donors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      blood_group TEXT NOT NULL,
      phone TEXT NOT NULL,
      date_of_birth TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      last_donation_date TEXT,
      has_recent_illness INTEGER NOT NULL DEFAULT 0,
      has_chronic_condition INTEGER NOT NULL DEFAULT 0,
      eligible INTEGER NOT NULL DEFAULT 1,
      eligibility_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS hospitals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      hospital_name TEXT NOT NULL,
      license_number TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS donation_appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donor_id INTEGER NOT NULL,
      scheduled_at TEXT NOT NULL,
      center_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      notes TEXT,
      reminder_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (donor_id) REFERENCES donors(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS blood_donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      donor_id INTEGER NOT NULL,
      appointment_id INTEGER UNIQUE,
      blood_group TEXT NOT NULL,
      volume_ml INTEGER NOT NULL DEFAULT 450,
      hemoglobin_level REAL NOT NULL,
      donation_date TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      verified_by_user_id INTEGER,
      certificate_code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (donor_id) REFERENCES donors(id) ON DELETE CASCADE,
      FOREIGN KEY (appointment_id) REFERENCES donation_appointments(id) ON DELETE SET NULL,
      FOREIGN KEY (verified_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS blood_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      unit_code TEXT NOT NULL UNIQUE,
      donation_id INTEGER,
      blood_group TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      volume_ml INTEGER NOT NULL DEFAULT 450,
      collection_date TEXT NOT NULL,
      expiration_date TEXT NOT NULL,
      storage_location TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 1,
      version INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (donation_id) REFERENCES blood_donations(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS blood_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT NOT NULL UNIQUE,
      hospital_id INTEGER NOT NULL,
      blood_group TEXT NOT NULL,
      units_requested INTEGER NOT NULL,
      urgency TEXT NOT NULL DEFAULT 'NORMAL',
      status TEXT NOT NULL DEFAULT 'PENDING',
      patient_reference TEXT NOT NULL,
      clinical_indication TEXT NOT NULL,
      required_by_date TEXT NOT NULL,
      crossmatch_verified INTEGER NOT NULL DEFAULT 0,
      clinical_verification_notes TEXT,
      reviewed_by_user_id INTEGER,
      reviewed_at TEXT,
      rejection_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (hospital_id) REFERENCES hospitals(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS blood_request_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      blood_request_id INTEGER NOT NULL,
      inventory_unit_id INTEGER NOT NULL,
      allocation_status TEXT NOT NULL DEFAULT 'RESERVED',
      allocated_at TEXT NOT NULL DEFAULT (datetime('now')),
      released_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (blood_request_id, inventory_unit_id),
      FOREIGN KEY (blood_request_id) REFERENCES blood_requests(id) ON DELETE CASCADE,
      FOREIGN KEY (inventory_unit_id) REFERENCES blood_inventory(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inventory_unit_id INTEGER NOT NULL,
      blood_request_id INTEGER,
      performed_by_user_id INTEGER,
      transaction_type TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (inventory_unit_id) REFERENCES blood_inventory(id) ON DELETE CASCADE,
      FOREIGN KEY (blood_request_id) REFERENCES blood_requests(id) ON DELETE SET NULL,
      FOREIGN KEY (performed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      dedup_key TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_email TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_inv_group_status ON blood_inventory(blood_group, status);
    CREATE INDEX IF NOT EXISTS idx_inv_exp ON blood_inventory(expiration_date);
    CREATE INDEX IF NOT EXISTS idx_req_status ON blood_requests(status);
    CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);
  `);
}
