import bcrypt from 'bcryptjs';
import { db } from './db.ts';

const BLOOD_GROUPS = ['O+', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O-'] as const;
const FIRST_NAMES = ['Ananya', 'Rohan', 'Priya', 'Vikram', 'Meera', 'Karthik', 'Neha', 'Arjun', 'Divya', 'Siddharth'];
const LAST_NAMES = ['Nair', 'Patel', 'Reddy', 'Iyer', 'Menon', 'Kapoor', 'Verma', 'Bhat'];
const CITIES = ['Austin', 'Dallas', 'Houston', 'San Antonio', 'Plano'];
const HOSPITALS = [
  'Metro General Medical Center',
  'St. Jude Regional Hospital',
  'Mercy Heart Institute',
  'Sunrise Trauma Center',
  'Apex Surgical Hospital',
  'Beacon Valley Clinic',
  'Crestview Children Hospital',
  'Harborfront Medical Center',
  'Oakridge Memorial Hospital',
  'Unity Oncology Center',
  'Lakeside Emergency Hospital',
  'Summit Care Clinic',
];
const INDICATIONS = [
  'Emergency trauma resuscitation',
  'Scheduled cardiac surgery',
  'Oncology anemia support',
  'Obstetric hemorrhage protocol',
  'Orthopedic surgical standby',
];

function dateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function dateTimeOffsetHours(hours: number): string {
  const d = new Date(Date.now() + hours * 3600_000);
  return d.toISOString().slice(0, 19);
}

export function seedDatabaseIfEmpty(): void {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const adminHash = bcrypt.hashSync('Admin@123', 10);
  const donorHash = bcrypt.hashSync('Donor@123', 10);
  const hospitalHash = bcrypt.hashSync('Hospital@123', 10);

  db.exec('BEGIN IMMEDIATE');
  try {
    const insertUser = db.prepare(
      'INSERT INTO users (full_name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1)'
    );
    const insertDonor = db.prepare(
      `INSERT INTO donors (user_id, blood_group, phone, date_of_birth, weight_kg, city, address,
        last_donation_date, has_recent_illness, has_chronic_condition, eligible, eligibility_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
    );
    const insertHospital = db.prepare(
      `INSERT INTO hospitals (user_id, hospital_name, license_number, phone, city, address, contact_person, approval_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // Admins
    const admin1 = Number(insertUser.run('Dr. Eleanor Vance', 'admin@lifeflow.org', adminHash, 'ADMIN').lastInsertRowid);
    insertUser.run('Marcus Sterling', 'director@lifeflow.org', adminHash, 'ADMIN');

    // Primary Demo Donor + 51 additional donors (52 total)
    const donorIds: number[] = [];
    const primaryDonorUserId = Number(insertUser.run('Aarav Sharma', 'donor@lifeflow.org', donorHash, 'DONOR').lastInsertRowid);
    donorIds.push(
      Number(
        insertDonor.run(
          primaryDonorUserId,
          'O+',
          '+1-555-0101',
          '1995-04-12',
          71.5,
          'Austin',
          '410 Cedar Medical Plaza',
          dateOffset(-75),
          1,
          'Eligible for whole blood donation.'
        ).lastInsertRowid
      )
    );

    for (let i = 2; i <= 52; i++) {
      const fn = FIRST_NAMES[(i - 1) % FIRST_NAMES.length];
      const ln = LAST_NAMES[(i - 1) % LAST_NAMES.length];
      const bg = BLOOD_GROUPS[(i - 1) % BLOOD_GROUPS.length];
      const city = CITIES[(i - 1) % CITIES.length];
      const uid = Number(
        insertUser.run(`${fn} ${ln}`, `donor${String(i).padStart(2, '0')}@lifeflow.org`, donorHash, 'DONOR').lastInsertRowid
      );
      const recentlyDonated = i % 6 === 0;
      const lastDate = recentlyDonated ? dateOffset(-20) : dateOffset(-(65 + i));
      const eligible = recentlyDonated ? 0 : 1;
      const notes = recentlyDonated
        ? `56-day mandatory whole-blood recovery interval until ${dateOffset(36)}.`
        : 'Eligible for whole blood donation.';
      const birthYear = 1998 - (i % 15);
      donorIds.push(
        Number(
          insertDonor.run(
            uid,
            bg,
            `+1-555-01${String(i).padStart(2, '0')}`,
            `${birthYear}-06-15`,
            58 + (i % 28),
            city,
            `${100 + i} Oakridge Avenue`,
            lastDate,
            eligible,
            notes
          ).lastInsertRowid
        )
      );
    }

    // Primary Demo Hospital + 11 additional hospitals (12 total: 10 APPROVED, 2 PENDING)
    const hospitalIds: number[] = [];
    const contacts = ['Clara Henderson', 'Elena Brooks', 'David Kim', 'Sophia Lin', 'Michael Ross', 'Rachel Green'];
    for (let i = 1; i <= 12; i++) {
      const email = i === 1 ? 'hospital@lifeflow.org' : `hospital${String(i).padStart(2, '0')}@lifeflow.org`;
      const name = HOSPITALS[i - 1];
      const uid = Number(insertUser.run(name, email, hospitalHash, 'HOSPITAL').lastInsertRowid);
      const status = i >= 11 ? 'PENDING' : 'APPROVED';
      hospitalIds.push(
        Number(
          insertHospital.run(
            uid,
            name,
            `LIC-TX-${1000 + i}`,
            `+1-555-80${String(i).padStart(2, '0')}`,
            CITIES[(i - 1) % CITIES.length],
            `${200 + i * 10} Medical Parkway`,
            `Dr. ${contacts[(i - 1) % contacts.length]}`,
            status
          ).lastInsertRowid
        )
      );
    }

    // Appointments (20 rows)
    const insertAppt = db.prepare(
      'INSERT INTO donation_appointments (donor_id, scheduled_at, center_name, status, notes, reminder_sent) VALUES (?, ?, ?, ?, ?, 0)'
    );
    const centers = ['LifeFlow Central Blood Bank', 'Austin North Donor Suite', 'Metro Clinical Annex'];
    const apptIds: number[] = [];
    for (let i = 1; i <= 20; i++) {
      const donorId = i === 1 ? donorIds[0] : donorIds[(i - 1) % 20];
      const scheduledAt = i <= 8 ? dateTimeOffsetHours(i * 18) : dateTimeOffsetHours(-i * 48);
      const status = i <= 8 ? 'SCHEDULED' : i <= 17 ? 'COMPLETED' : 'CANCELLED';
      apptIds.push(
        Number(
          insertAppt.run(
            donorId,
            scheduledAt,
            centers[(i - 1) % 3],
            status,
            'Routine voluntary whole blood donation slot'
          ).lastInsertRowid
        )
      );
    }

    // Verified Blood Donations (55 records across last 6 months)
    const insertDonation = db.prepare(
      `INSERT INTO blood_donations (donor_id, appointment_id, blood_group, volume_ml, hemoglobin_level, donation_date, verified, verified_by_user_id, certificate_code)
       VALUES (?, ?, ?, 450, ?, ?, 1, ?, ?)`
    );
    const donationIds: number[] = [];
    for (let i = 1; i <= 55; i++) {
      const donorIdx = (i - 1) % donorIds.length;
      const donorId = donorIds[donorIdx];
      const bg = donorIdx === 0 ? 'O+' : BLOOD_GROUPS[donorIdx % BLOOD_GROUPS.length];
      const apptId = i >= 9 && i <= 17 ? apptIds[i - 1] : null;
      const hb = Number((13.2 + (i % 5) * 0.4).toFixed(1));
      const donationDate = dateOffset(-((i - 1) * 3));
      const certCode = `CERT-2026-${String(i).padStart(4, '0')}`;
      donationIds.push(
        Number(insertDonation.run(donorId, apptId, bg, hb, donationDate, admin1, certCode).lastInsertRowid)
      );
    }

    // Blood Inventory (120 individual unit records across all 8 ABO/Rh groups)
    const insertUnit = db.prepare(
      `INSERT INTO blood_inventory (unit_code, donation_id, blood_group, status, volume_ml, collection_date, expiration_date, storage_location, verified)
       VALUES (?, ?, ?, ?, 450, ?, ?, ?, 1)`
    );
    const storageBanks = ['Cold Bank A-1', 'Cold Bank A-2', 'Cold Bank B-1', 'Cold Bank C-1'];
    const unitIds: number[] = [];
    const expiredSet = new Set([10, 25, 40, 55, 70, 85, 100, 115, 117, 118, 119, 120]);
    const quarantineSet = new Set([11, 26, 41, 56, 71]);
    const issuedSet = new Set([12, 13, 27, 28, 42, 43, 57, 72, 86, 101, 103, 104, 105]);
    const reservedSet = new Set([14, 29, 44, 58, 73, 87, 102, 116]);

    for (let i = 1; i <= 120; i++) {
      let bg = 'AB-';
      if (i <= 18) bg = 'O+';
      else if (i <= 32) bg = 'O-';
      else if (i <= 50) bg = 'A+';
      else if (i <= 62) bg = 'A-';
      else if (i <= 78) bg = 'B+';
      else if (i <= 90) bg = 'AB+';
      else if (i <= 105) bg = 'B-';

      let status = 'AVAILABLE';
      if (expiredSet.has(i)) status = 'EXPIRED';
      else if (quarantineSet.has(i)) status = 'QUARANTINED';
      else if (issuedSet.has(i)) status = 'ISSUED';
      else if (reservedSet.has(i)) status = 'RESERVED';

      const collectionDate = expiredSet.has(i)
        ? dateOffset(-50)
        : i % 14 === 0
          ? dateOffset(-37)
          : dateOffset(-(i % 25));
      const expirationDate = expiredSet.has(i)
        ? dateOffset(-8)
        : i % 14 === 0
          ? dateOffset(4)
          : dateOffset(17 + (i % 22));

      unitIds.push(
        Number(
          insertUnit.run(
            `LF-${String(i).padStart(5, '0')}`,
            i <= 55 ? donationIds[i - 1] : null,
            bg,
            status,
            collectionDate,
            expirationDate,
            storageBanks[(i - 1) % 4]
          ).lastInsertRowid
        )
      );
    }

    // Blood Requests (54 rows across statuses and urgency levels)
    const insertRequest = db.prepare(
      `INSERT INTO blood_requests (request_code, hospital_id, blood_group, units_requested, urgency, status, patient_reference,
        clinical_indication, required_by_date, crossmatch_verified, clinical_verification_notes, reviewed_by_user_id, reviewed_at, rejection_reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const requestIds: number[] = [];
    for (let i = 1; i <= 54; i++) {
      const hospId = hospitalIds[(i - 1) % 10];
      const bg = BLOOD_GROUPS[(i - 1) % BLOOD_GROUPS.length];
      const urgency = i % 7 === 0 ? 'CRITICAL' : i % 3 === 0 ? 'URGENT' : 'NORMAL';
      let status = 'CANCELLED';
      if (i <= 12) status = 'PENDING';
      else if (i <= 20) status = 'RESERVED';
      else if (i <= 40) status = 'ISSUED';
      else if (i <= 47) status = 'REJECTED';

      const crossmatch = status === 'ISSUED' ? 1 : 0;
      const notes = status === 'ISSUED' ? 'Major crossmatch compatible; antibody screen negative.' : null;
      const reviewer = i > 12 ? admin1 : null;
      const reviewedAt = i > 12 ? dateTimeOffsetHours(-(i % 20) * 24) : null;
      const rejectionReason = status === 'REJECTED' ? 'Incompatible crossmatch / duplicate ward order cancelled.' : null;
      const createdAt = dateTimeOffsetHours(-((i - 1) * 72));

      requestIds.push(
        Number(
          insertRequest.run(
            `REQ-2026-${String(i).padStart(4, '0')}`,
            hospId,
            bg,
            ((i - 1) % 3) + 1,
            urgency,
            status,
            `PAT-${7000 + i}`,
            INDICATIONS[(i - 1) % INDICATIONS.length],
            dateOffset(i % 5),
            crossmatch,
            notes,
            reviewer,
            reviewedAt,
            rejectionReason,
            createdAt
          ).lastInsertRowid
        )
      );
    }

    // Allocations for RESERVED and ISSUED requests
    const insertAlloc = db.prepare(
      'INSERT INTO blood_request_allocations (blood_request_id, inventory_unit_id, allocation_status) VALUES (?, ?, ?)'
    );
    const reservedPairs: [number, number][] = [
      [13, 14], [14, 29], [15, 44], [16, 58], [17, 73], [18, 87], [19, 102], [20, 116],
    ];
    for (const [reqIdx, unitIdx] of reservedPairs) {
      insertAlloc.run(requestIds[reqIdx - 1], unitIds[unitIdx - 1], 'RESERVED');
    }
    const issuedPairs: [number, number][] = [
      [21, 12], [22, 13], [23, 27], [24, 28], [25, 42], [26, 43], [27, 57], [28, 72], [29, 86], [30, 101],
    ];
    for (const [reqIdx, unitIdx] of issuedPairs) {
      insertAlloc.run(requestIds[reqIdx - 1], unitIds[unitIdx - 1], 'ISSUED');
    }

    // Inventory Transactions
    const insertTx = db.prepare(
      'INSERT INTO inventory_transactions (inventory_unit_id, blood_request_id, performed_by_user_id, transaction_type, notes) VALUES (?, ?, ?, ?, ?)'
    );
    for (let i = 1; i <= 25; i++) {
      insertTx.run(unitIds[i - 1], null, admin1, 'ADDED', `Initial verified intake for unit LF-${String(i).padStart(5, '0')}`);
    }
    insertTx.run(unitIds[13], requestIds[12], admin1, 'RESERVED', 'Reserved for request REQ-2026-0013');
    insertTx.run(unitIds[11], requestIds[20], admin1, 'ISSUED', 'Issued after crossmatch verification for REQ-2026-0021');
    insertTx.run(unitIds[9], null, null, 'EXPIRED', 'Automated expiration check');

    // Notifications
    const insertNotif = db.prepare(
      'INSERT INTO notifications (user_id, title, message, category, is_read) VALUES (?, ?, ?, ?, 0)'
    );
    insertNotif.run(admin1, 'Low Stock Alert: AB-', 'AB- available inventory is below the 5-unit safety threshold.', 'LOW_STOCK');
    insertNotif.run(admin1, 'Critical Blood Request Pending', 'REQ-2026-0007 (CRITICAL) requires administrative review.', 'REQUEST');
    insertNotif.run(primaryDonorUserId, 'Welcome to LifeFlow', 'Your donor account is verified. Thank you for supporting regional hospitals.', 'ACCOUNT');
    const hosp1User = db.prepare('SELECT user_id FROM hospitals WHERE id = ?').get(hospitalIds[0]) as { user_id: number };
    insertNotif.run(hosp1User.user_id, 'Hospital Account Approved', 'Metro General Medical Center is approved to submit blood requests.', 'APPROVAL');

    // Audit Logs
    const insertAudit = db.prepare(
      'INSERT INTO audit_logs (actor_user_id, actor_email, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertAudit.run(admin1, 'admin@lifeflow.org', 'SYSTEM_SEED_INITIALIZED', 'System', 'V2', 'Loaded fictional development dataset (52 donors, 12 hospitals, 120 units, 54 requests)');
    insertAudit.run(admin1, 'admin@lifeflow.org', 'HOSPITAL_APPROVAL_UPDATED', 'Hospital', '1', 'Approved Metro General Medical Center (LIC-TX-1001)');
    insertAudit.run(admin1, 'admin@lifeflow.org', 'BLOOD_REQUEST_ISSUED', 'BloodRequest', '21', 'Issued verified units for REQ-2026-0021');

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
