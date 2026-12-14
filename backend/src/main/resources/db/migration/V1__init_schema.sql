-- LifeFlow Blood Donation & Hospital Blood Bank Management System
-- MySQL 8 Normalized Schema (3NF) - Flyway Migration V1

CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_users_email UNIQUE (email),
    INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS donors (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    blood_group VARCHAR(10) NOT NULL,
    phone VARCHAR(25) NOT NULL,
    date_of_birth DATE NOT NULL,
    weight_kg DOUBLE NOT NULL,
    city VARCHAR(100) NOT NULL,
    address VARCHAR(255) NOT NULL,
    last_donation_date DATE NULL,
    has_recent_illness BOOLEAN NOT NULL DEFAULT FALSE,
    has_chronic_condition BOOLEAN NOT NULL DEFAULT FALSE,
    eligible BOOLEAN NOT NULL DEFAULT TRUE,
    eligibility_notes VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_donors_user UNIQUE (user_id),
    CONSTRAINT fk_donors_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    INDEX idx_donors_blood_group (blood_group),
    INDEX idx_donors_city (city)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hospitals (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    hospital_name VARCHAR(160) NOT NULL,
    license_number VARCHAR(80) NOT NULL,
    phone VARCHAR(25) NOT NULL,
    city VARCHAR(100) NOT NULL,
    address VARCHAR(255) NOT NULL,
    contact_person VARCHAR(120) NOT NULL,
    approval_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_hospitals_user UNIQUE (user_id),
    CONSTRAINT uq_hospitals_license UNIQUE (license_number),
    CONSTRAINT fk_hospitals_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    INDEX idx_hospitals_status (approval_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS donation_appointments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    donor_id BIGINT NOT NULL,
    scheduled_at DATETIME NOT NULL,
    center_name VARCHAR(150) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    notes VARCHAR(255) NULL,
    reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_appt_donor FOREIGN KEY (donor_id) REFERENCES donors (id) ON DELETE CASCADE,
    INDEX idx_appt_donor (donor_id),
    INDEX idx_appt_status (status),
    INDEX idx_appt_scheduled (scheduled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blood_donations (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    donor_id BIGINT NOT NULL,
    appointment_id BIGINT NULL,
    blood_group VARCHAR(10) NOT NULL,
    volume_ml INT NOT NULL DEFAULT 450,
    hemoglobin_level DOUBLE NOT NULL,
    donation_date DATE NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    verified_by_user_id BIGINT NULL,
    certificate_code VARCHAR(64) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_donations_appt UNIQUE (appointment_id),
    CONSTRAINT uq_donations_cert UNIQUE (certificate_code),
    CONSTRAINT fk_donations_donor FOREIGN KEY (donor_id) REFERENCES donors (id) ON DELETE CASCADE,
    CONSTRAINT fk_donations_appt FOREIGN KEY (appointment_id) REFERENCES donation_appointments (id) ON DELETE SET NULL,
    CONSTRAINT fk_donations_verifier FOREIGN KEY (verified_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_donations_donor (donor_id),
    INDEX idx_donations_date (donation_date),
    INDEX idx_donations_verified (verified)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blood_inventory (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    unit_code VARCHAR(40) NOT NULL,
    donation_id BIGINT NULL,
    blood_group VARCHAR(10) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
    volume_ml INT NOT NULL DEFAULT 450,
    collection_date DATE NOT NULL,
    expiration_date DATE NOT NULL,
    storage_location VARCHAR(80) NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_inventory_unit_code UNIQUE (unit_code),
    CONSTRAINT fk_inventory_donation FOREIGN KEY (donation_id) REFERENCES blood_donations (id) ON DELETE SET NULL,
    INDEX idx_inventory_group_status (blood_group, status),
    INDEX idx_inventory_expiration (expiration_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blood_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_code VARCHAR(40) NOT NULL,
    hospital_id BIGINT NOT NULL,
    blood_group VARCHAR(10) NOT NULL,
    units_requested INT NOT NULL,
    urgency VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    patient_reference VARCHAR(80) NOT NULL,
    clinical_indication VARCHAR(255) NOT NULL,
    required_by_date DATE NOT NULL,
    crossmatch_verified BOOLEAN NOT NULL DEFAULT FALSE,
    clinical_verification_notes VARCHAR(255) NULL,
    reviewed_by_user_id BIGINT NULL,
    reviewed_at TIMESTAMP NULL,
    rejection_reason VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_requests_code UNIQUE (request_code),
    CONSTRAINT fk_requests_hospital FOREIGN KEY (hospital_id) REFERENCES hospitals (id) ON DELETE CASCADE,
    CONSTRAINT fk_requests_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_requests_hospital (hospital_id),
    INDEX idx_requests_status (status),
    INDEX idx_requests_urgency (urgency)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blood_request_allocations (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    blood_request_id BIGINT NOT NULL,
    inventory_unit_id BIGINT NOT NULL,
    allocation_status VARCHAR(20) NOT NULL DEFAULT 'RESERVED',
    allocated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    released_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_alloc_request_unit UNIQUE (blood_request_id, inventory_unit_id),
    CONSTRAINT fk_alloc_request FOREIGN KEY (blood_request_id) REFERENCES blood_requests (id) ON DELETE CASCADE,
    CONSTRAINT fk_alloc_unit FOREIGN KEY (inventory_unit_id) REFERENCES blood_inventory (id) ON DELETE CASCADE,
    INDEX idx_alloc_request (blood_request_id),
    INDEX idx_alloc_unit (inventory_unit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_transactions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    inventory_unit_id BIGINT NOT NULL,
    blood_request_id BIGINT NULL,
    performed_by_user_id BIGINT NULL,
    transaction_type VARCHAR(20) NOT NULL,
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_tx_unit FOREIGN KEY (inventory_unit_id) REFERENCES blood_inventory (id) ON DELETE CASCADE,
    CONSTRAINT fk_tx_request FOREIGN KEY (blood_request_id) REFERENCES blood_requests (id) ON DELETE SET NULL,
    CONSTRAINT fk_tx_user FOREIGN KEY (performed_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_tx_unit (inventory_unit_id),
    INDEX idx_tx_type (transaction_type),
    INDEX idx_tx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    title VARCHAR(140) NOT NULL,
    message VARCHAR(500) NOT NULL,
    category VARCHAR(40) NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    dedup_key VARCHAR(120) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_notif_dedup UNIQUE (dedup_key),
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    INDEX idx_notif_user_read (user_id, is_read)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    actor_user_id BIGINT NULL,
    actor_email VARCHAR(160) NULL,
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id VARCHAR(60) NULL,
    details VARCHAR(500) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_audit_actor (actor_user_id),
    INDEX idx_audit_action (action),
    INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
