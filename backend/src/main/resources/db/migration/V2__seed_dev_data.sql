-- LifeFlow Development-Only Fictional Sample Dataset
-- Flyway Migration V2 (MySQL 8)
-- Demo Passwords:
--   Admin:    Admin@123
--   Donor:    Donor@123
--   Hospital: Hospital@123

-- 1. Core Users (2 Admins + 52 Donors + 12 Hospitals = 66 users)
INSERT INTO users (id, full_name, email, password_hash, role, active) VALUES
(1, 'Dr. Eleanor Vance', 'admin@lifeflow.org', '$2b$10$h28ZceFQidD6vGascrXmOuwvhuJGMibskccMFOeFHemX3XZ..SlYy', 'ADMIN', TRUE),
(2, 'Marcus Sterling', 'director@lifeflow.org', '$2b$10$h28ZceFQidD6vGascrXmOuwvhuJGMibskccMFOeFHemX3XZ..SlYy', 'ADMIN', TRUE),
(3, 'Aarav Sharma', 'donor@lifeflow.org', '$2b$10$EiF4C03.ZnJ061SvJOnOTuRs1erY8M2v0be4ikuNWOCxmQQdS60WK', 'DONOR', TRUE),
(4, 'Metro General Medical Center', 'hospital@lifeflow.org', '$2b$10$qFuTibCd70z15cWtz1/Nzudw6uu8uF3ryAz0oSTUG4lYQeyX3.qRm', 'HOSPITAL', TRUE);

-- Generate 51 additional fictional Donor Users (IDs 5..55)
INSERT INTO users (id, full_name, email, password_hash, role, active)
WITH RECURSIVE seq AS (
    SELECT 2 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 52
)
SELECT
    3 + n,
    CONCAT('Donor ', ELT(((n - 1) % 10) + 1, 'Ananya','Rohan','Priya','Vikram','Meera','Karthik','Neha','Arjun','Divya','Siddharth'), ' ', ELT(((n - 1) % 8) + 1, 'Nair','Patel','Reddy','Iyer','Menon','Kapoor','Verma','Bhat')),
    CONCAT('donor', LPAD(n, 2, '0'), '@lifeflow.org'),
    '$2b$10$EiF4C03.ZnJ061SvJOnOTuRs1erY8M2v0be4ikuNWOCxmQQdS60WK',
    'DONOR',
    TRUE
FROM seq;

-- Generate 11 additional fictional Hospital Users (IDs 56..66)
INSERT INTO users (id, full_name, email, password_hash, role, active)
WITH RECURSIVE seq AS (
    SELECT 2 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 12
)
SELECT
    54 + n,
    CONCAT(ELT(n, '','St. Jude Regional Hospital','Mercy Heart Institute','Sunrise Trauma Center','Apex Surgical Hospital','Beacon Valley Clinic','Crestview Children Hospital','Harborfront Medical Center','Oakridge Memorial Hospital','Unity Oncology Center','Lakeside Emergency Hospital','Summit Care Clinic')),
    CONCAT('hospital', LPAD(n, 2, '0'), '@lifeflow.org'),
    '$2b$10$qFuTibCd70z15cWtz1/Nzudw6uu8uF3ryAz0oSTUG4lYQeyX3.qRm',
    'HOSPITAL',
    TRUE
FROM seq;

-- 2. Donors (52 rows across all 8 ABO/Rh groups)
INSERT INTO donors (id, user_id, blood_group, phone, date_of_birth, weight_kg, city, address, last_donation_date, has_recent_illness, has_chronic_condition, eligible, eligibility_notes)
VALUES (1, 3, 'O_POS', '+1-555-0101', '1995-04-12', 71.5, 'Austin', '410 Cedar Medical Plaza', DATE_SUB(CURDATE(), INTERVAL 75 DAY), FALSE, FALSE, TRUE, 'Eligible for whole blood donation.');

INSERT INTO donors (id, user_id, blood_group, phone, date_of_birth, weight_kg, city, address, last_donation_date, has_recent_illness, has_chronic_condition, eligible, eligibility_notes)
WITH RECURSIVE seq AS (
    SELECT 2 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 52
)
SELECT
    n,
    3 + n,
    ELT(((n - 1) % 8) + 1, 'A_POS','A_NEG','B_POS','B_NEG','AB_POS','AB_NEG','O_POS','O_NEG'),
    CONCAT('+1-555-01', LPAD(n, 2, '0')),
    DATE_SUB('1998-06-15', INTERVAL (n % 15) YEAR),
    58.0 + (n % 28),
    ELT(((n - 1) % 5) + 1, 'Austin','Dallas','Houston','San Antonio','Plano'),
    CONCAT(100 + n, ' Oakridge Avenue'),
    CASE WHEN n % 6 = 0 THEN DATE_SUB(CURDATE(), INTERVAL 20 DAY) ELSE DATE_SUB(CURDATE(), INTERVAL (65 + n) DAY) END,
    FALSE,
    FALSE,
    CASE WHEN n % 6 = 0 THEN FALSE ELSE TRUE END,
    CASE WHEN n % 6 = 0 THEN '56-day mandatory whole-blood recovery interval active.' ELSE 'Eligible for whole blood donation.' END
FROM seq;

-- 3. Hospitals (12 rows: 10 APPROVED, 2 PENDING)
INSERT INTO hospitals (id, user_id, hospital_name, license_number, phone, city, address, contact_person, approval_status)
VALUES (1, 4, 'Metro General Medical Center', 'LIC-TX-1001', '+1-555-8001', 'Austin', '800 Congress Health Blvd', 'Dr. Clara Henderson', 'APPROVED');

INSERT INTO hospitals (id, user_id, hospital_name, license_number, phone, city, address, contact_person, approval_status)
WITH RECURSIVE seq AS (
    SELECT 2 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 12
)
SELECT
    n,
    54 + n,
    ELT(n, '','St. Jude Regional Hospital','Mercy Heart Institute','Sunrise Trauma Center','Apex Surgical Hospital','Beacon Valley Clinic','Crestview Children Hospital','Harborfront Medical Center','Oakridge Memorial Hospital','Unity Oncology Center','Lakeside Emergency Hospital','Summit Care Clinic'),
    CONCAT('LIC-TX-', 1000 + n),
    CONCAT('+1-555-80', LPAD(n, 2, '0')),
    ELT(((n - 1) % 5) + 1, 'Austin','Dallas','Houston','San Antonio','Plano'),
    CONCAT(200 + (n * 10), ' Medical Parkway'),
    CONCAT('Dr. ', ELT(((n - 1) % 6) + 1, 'Elena Brooks','David Kim','Sophia Lin','Michael Ross','Rachel Green','Samuel Reed')),
    CASE WHEN n >= 11 THEN 'PENDING' ELSE 'APPROVED' END
FROM seq;

-- 4. Donation Appointments (20 rows)
INSERT INTO donation_appointments (id, donor_id, scheduled_at, center_name, status, notes, reminder_sent)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 20
)
SELECT
    n,
    ((n - 1) % 20) + 1,
    CASE WHEN n <= 8 THEN DATE_ADD(NOW(), INTERVAL (n * 12) HOUR) ELSE DATE_SUB(NOW(), INTERVAL (n * 2) DAY) END,
    ELT(((n - 1) % 3) + 1, 'LifeFlow Central Blood Bank','Austin North Donor Suite','Metro Clinical Annex'),
    CASE WHEN n <= 8 THEN 'SCHEDULED' WHEN n <= 17 THEN 'COMPLETED' ELSE 'CANCELLED' END,
    'Routine voluntary whole blood donation slot',
    FALSE
FROM seq;

-- 5. Blood Donations (55 verified records across last 6 months)
INSERT INTO blood_donations (id, donor_id, appointment_id, blood_group, volume_ml, hemoglobin_level, donation_date, verified, verified_by_user_id, certificate_code)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 55
)
SELECT
    n,
    ((n - 1) % 52) + 1,
    CASE WHEN n BETWEEN 9 AND 17 THEN n ELSE NULL END,
    ELT((((n - 1) % 52) % 8) + 1, 'O_POS','A_POS','A_NEG','B_POS','B_NEG','AB_POS','AB_NEG','O_NEG'),
    450,
    13.2 + ((n % 5) * 0.4),
    DATE_SUB(CURDATE(), INTERVAL ((n - 1) * 3) DAY),
    TRUE,
    1,
    CONCAT('CERT-2026-', LPAD(n, 4, '0'))
FROM seq;

-- 6. Blood Inventory (120 individual unit records across all 8 groups, statuses, and expirations)
INSERT INTO blood_inventory (id, unit_code, donation_id, blood_group, status, volume_ml, collection_date, expiration_date, storage_location, verified)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 120
)
SELECT
    n,
    CONCAT('LF-', LPAD(n, 5, '0')),
    CASE WHEN n <= 55 THEN n ELSE NULL END,
    -- Intentionally keep AB_NEG and B_NEG low stock (<5 available) for realistic shortage alerts
    CASE
        WHEN n <= 18 THEN 'O_POS'
        WHEN n <= 32 THEN 'O_NEG'
        WHEN n <= 50 THEN 'A_POS'
        WHEN n <= 62 THEN 'A_NEG'
        WHEN n <= 78 THEN 'B_POS'
        WHEN n <= 90 THEN 'AB_POS'
        WHEN n <= 105 THEN 'B_NEG'
        ELSE 'AB_NEG'
    END,
    CASE
        WHEN n IN (10,25,40,55,70,85,100,115) THEN 'EXPIRED'
        WHEN n IN (11,26,41,56,71) THEN 'QUARANTINED'
        WHEN n IN (12,13,27,28,42,43,57,72,86,101) THEN 'ISSUED'
        WHEN n IN (14,29,44,58,73,87,102,116) THEN 'RESERVED'
        WHEN n >= 103 AND n <= 105 THEN 'ISSUED'
        WHEN n >= 117 AND n <= 120 THEN 'EXPIRED'
        ELSE 'AVAILABLE'
    END,
    450,
    CASE
        WHEN n IN (10,25,40,55,70,85,100,115,117,118,119,120) THEN DATE_SUB(CURDATE(), INTERVAL 50 DAY)
        WHEN n % 14 = 0 THEN DATE_SUB(CURDATE(), INTERVAL 37 DAY)
        ELSE DATE_SUB(CURDATE(), INTERVAL (n % 25) DAY)
    END,
    CASE
        WHEN n IN (10,25,40,55,70,85,100,115,117,118,119,120) THEN DATE_SUB(CURDATE(), INTERVAL 8 DAY)
        WHEN n % 14 = 0 THEN DATE_ADD(CURDATE(), INTERVAL 4 DAY)
        ELSE DATE_ADD(CURDATE(), INTERVAL (17 + (n % 22)) DAY)
    END,
    CONCAT('Cold Bank ', ELT(((n - 1) % 4) + 1, 'A-1','A-2','B-1','C-1')),
    TRUE
FROM seq;

-- 7. Blood Requests (54 rows across statuses and urgency levels)
INSERT INTO blood_requests (id, request_code, hospital_id, blood_group, units_requested, urgency, status, patient_reference, clinical_indication, required_by_date, crossmatch_verified, clinical_verification_notes, reviewed_by_user_id, reviewed_at, rejection_reason, created_at)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 54
)
SELECT
    n,
    CONCAT('REQ-2026-', LPAD(n, 4, '0')),
    ((n - 1) % 10) + 1,
    ELT(((n - 1) % 8) + 1, 'O_POS','A_POS','B_POS','O_NEG','A_NEG','AB_POS','B_NEG','AB_NEG'),
    ((n - 1) % 3) + 1,
    CASE WHEN n % 7 = 0 THEN 'CRITICAL' WHEN n % 3 = 0 THEN 'URGENT' ELSE 'NORMAL' END,
    CASE
        WHEN n <= 12 THEN 'PENDING'
        WHEN n <= 20 THEN 'RESERVED'
        WHEN n <= 40 THEN 'ISSUED'
        WHEN n <= 47 THEN 'REJECTED'
        ELSE 'CANCELLED'
    END,
    CONCAT('PAT-', 7000 + n),
    ELT(((n - 1) % 5) + 1, 'Emergency trauma resuscitation','Scheduled cardiac surgery','Oncology anemia support','Obstetric hemorrhage protocol','Orthopedic surgical standby'),
    DATE_ADD(CURDATE(), INTERVAL (n % 5) DAY),
    CASE WHEN n BETWEEN 21 AND 40 THEN TRUE ELSE FALSE END,
    CASE WHEN n BETWEEN 21 AND 40 THEN 'Major crossmatch compatible; antibody screen negative.' ELSE NULL END,
    CASE WHEN n > 12 THEN 1 ELSE NULL END,
    CASE WHEN n > 12 THEN DATE_SUB(NOW(), INTERVAL (n % 20) DAY) ELSE NULL END,
    CASE WHEN n BETWEEN 41 AND 47 THEN 'Incompatible crossmatch / duplicate ward order cancelled by clinical review.' ELSE NULL END,
    DATE_SUB(NOW(), INTERVAL ((n - 1) * 3) DAY)
FROM seq;

-- 8. Blood Request Allocations (link reserved units 14,29,44,58,73,87,102,116 to RESERVED requests 13..20)
INSERT INTO blood_request_allocations (blood_request_id, inventory_unit_id, allocation_status) VALUES
(13, 14, 'RESERVED'),
(14, 29, 'RESERVED'),
(15, 44, 'RESERVED'),
(16, 58, 'RESERVED'),
(17, 73, 'RESERVED'),
(18, 87, 'RESERVED'),
(19, 102, 'RESERVED'),
(20, 116, 'RESERVED'),
(21, 12, 'ISSUED'),
(22, 13, 'ISSUED'),
(23, 27, 'ISSUED'),
(24, 28, 'ISSUED'),
(25, 42, 'ISSUED'),
(26, 43, 'ISSUED'),
(27, 57, 'ISSUED'),
(28, 72, 'ISSUED'),
(29, 86, 'ISSUED'),
(30, 101, 'ISSUED');

-- 9. Inventory Transactions (sample audit trail entries)
INSERT INTO inventory_transactions (inventory_unit_id, blood_request_id, performed_by_user_id, transaction_type, notes)
WITH RECURSIVE seq AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq WHERE n < 25
)
SELECT
    n,
    NULL,
    1,
    'ADDED',
    CONCAT('Initial verified intake for unit LF-', LPAD(n, 5, '0'))
FROM seq;

INSERT INTO inventory_transactions (inventory_unit_id, blood_request_id, performed_by_user_id, transaction_type, notes) VALUES
(14, 13, 1, 'RESERVED', 'Reserved for request REQ-2026-0013'),
(12, 21, 1, 'ISSUED', 'Issued after crossmatch verification for REQ-2026-0021'),
(10, NULL, NULL, 'EXPIRED', 'Automated expiration check');

-- 10. Notifications
INSERT INTO notifications (user_id, title, message, category, is_read) VALUES
(1, 'Low Stock Alert: AB-', 'AB- available inventory is below the 5-unit safety threshold.', 'LOW_STOCK', FALSE),
(1, 'Critical Blood Request Pending', 'REQ-2026-0007 (CRITICAL) requires administrative review.', 'REQUEST', FALSE),
(3, 'Welcome to LifeFlow', 'Your donor account is verified. Thank you for supporting regional hospitals.', 'ACCOUNT', FALSE),
(4, 'Hospital Account Approved', 'Metro General Medical Center is approved to submit blood requests.', 'APPROVAL', FALSE);

-- 11. Audit Logs
INSERT INTO audit_logs (actor_user_id, actor_email, action, entity_type, entity_id, details) VALUES
(1, 'admin@lifeflow.org', 'SYSTEM_SEED_INITIALIZED', 'System', 'V2', 'Loaded fictional development dataset (52 donors, 12 hospitals, 120 units, 54 requests)'),
(1, 'admin@lifeflow.org', 'HOSPITAL_APPROVAL_UPDATED', 'Hospital', '1', 'Approved Metro General Medical Center (LIC-TX-1001)'),
(1, 'admin@lifeflow.org', 'BLOOD_REQUEST_ISSUED', 'BloodRequest', '21', 'Issued verified units for REQ-2026-0021');
