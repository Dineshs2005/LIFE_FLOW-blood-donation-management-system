-- ============================================================================
-- LifeFlow – Blood Donation & Hospital Blood Bank Management System
-- SQL Practice & Reporting Query Suite (26 Queries on lifeflow_db)
-- Demonstrates: SELECT, INSERT, UPDATE, DELETE, INNER JOIN, LEFT JOIN,
-- GROUP BY, HAVING, Aggregates, Subqueries, CASE WHEN, COALESCE, Date Functions,
-- CTEs, Window Functions, Indexing, and Transactions.
-- ============================================================================

USE lifeflow_db;

-- 1. SELECT with WHERE & ORDER BY: Find all verified, non-expired O- units available for emergency use
SELECT id, unit_code, blood_group, volume_ml, expiration_date, storage_location
FROM blood_inventory
WHERE blood_group = 'O_NEG'
  AND status = 'AVAILABLE'
  AND verified = TRUE
  AND expiration_date >= CURDATE()
ORDER BY expiration_date ASC;

-- 2. INSERT: Register a new inventory transaction audit entry
INSERT INTO inventory_transactions (inventory_unit_id, blood_request_id, performed_by_user_id, transaction_type, notes)
VALUES (1, NULL, 1, 'ADDED', 'Manual quality verification log');

-- 3. UPDATE: Mark expired units as EXPIRED inside a safe batch predicate
UPDATE blood_inventory
SET status = 'EXPIRED', updated_at = CURRENT_TIMESTAMP
WHERE status IN ('AVAILABLE', 'RESERVED')
  AND expiration_date < CURDATE();

-- 4. DELETE: Remove read notifications older than 180 days
DELETE FROM notifications
WHERE is_read = TRUE
  AND created_at < DATE_SUB(NOW(), INTERVAL 180 DAY);

-- 5. INNER JOIN: List all verified blood donations with donor full name and city
SELECT bd.id AS donation_id, bd.certificate_code, u.full_name AS donor_name,
       d.city, bd.blood_group, bd.volume_ml, bd.hemoglobin_level, bd.donation_date
FROM blood_donations bd
INNER JOIN donors d ON bd.donor_id = d.id
INNER JOIN users u ON d.user_id = u.id
WHERE bd.verified = TRUE
ORDER BY bd.donation_date DESC;

-- 6. LEFT JOIN: List all hospitals and their total blood requests (including hospitals with 0 requests)
SELECT h.id, h.hospital_name, h.approval_status,
       COUNT(br.id) AS total_requests,
       COALESCE(SUM(br.units_requested), 0) AS total_units_requested
FROM hospitals h
LEFT JOIN blood_requests br ON h.id = br.hospital_id
GROUP BY h.id, h.hospital_name, h.approval_status
ORDER BY total_requests DESC;

-- 7. GROUP BY & Aggregates (COUNT, SUM, AVG, MIN, MAX): Inventory metrics by blood group
SELECT blood_group,
       COUNT(*) AS total_units,
       SUM(CASE WHEN status = 'AVAILABLE' AND expiration_date >= CURDATE() THEN 1 ELSE 0 END) AS available_units,
       SUM(CASE WHEN status = 'RESERVED' THEN 1 ELSE 0 END) AS reserved_units,
       SUM(CASE WHEN status = 'ISSUED' THEN 1 ELSE 0 END) AS issued_units,
       ROUND(AVG(volume_ml), 1) AS avg_volume_ml,
       MIN(expiration_date) AS earliest_expiration,
       MAX(collection_date) AS latest_collection
FROM blood_inventory
GROUP BY blood_group
ORDER BY blood_group;

-- 8. GROUP BY + HAVING: Identify low-stock blood groups (< 5 available verified non-expired units)
SELECT blood_group, COUNT(*) AS available_count
FROM blood_inventory
WHERE status = 'AVAILABLE'
  AND verified = TRUE
  AND expiration_date >= CURDATE()
GROUP BY blood_group
HAVING COUNT(*) < 5
ORDER BY available_count ASC;

-- 9. Subquery (IN): Find eligible donors whose blood group is currently in low stock
SELECT d.id, u.full_name, u.email, d.blood_group, d.city
FROM donors d
INNER JOIN users u ON d.user_id = u.id
WHERE d.eligible = TRUE
  AND d.blood_group IN (
      SELECT blood_group
      FROM blood_inventory
      WHERE status = 'AVAILABLE' AND expiration_date >= CURDATE()
      GROUP BY blood_group
      HAVING COUNT(*) < 5
  );

-- 10. Correlated Subquery: Find hospitals whose latest blood request was CRITICAL
SELECT h.id, h.hospital_name, h.city
FROM hospitals h
WHERE EXISTS (
    SELECT 1
    FROM blood_requests br
    WHERE br.hospital_id = h.id
      AND br.urgency = 'CRITICAL'
      AND br.status IN ('PENDING', 'RESERVED')
);

-- 11. CASE WHEN + COALESCE: Classify inventory shelf-life risk tiers
SELECT unit_code, blood_group, status, expiration_date,
       DATEDIFF(expiration_date, CURDATE()) AS days_remaining,
       CASE
           WHEN expiration_date < CURDATE() THEN 'EXPIRED'
           WHEN DATEDIFF(expiration_date, CURDATE()) <= 7 THEN 'EXPIRING_SOON'
           WHEN DATEDIFF(expiration_date, CURDATE()) <= 21 THEN 'MODERATE_SHELF_LIFE'
           ELSE 'FRESH'
       END AS shelf_life_tier,
       COALESCE(CAST(donation_id AS CHAR), 'EXTERNAL_INTAKE') AS source_reference
FROM blood_inventory
ORDER BY expiration_date ASC;

-- 12. Date Functions: Monthly donation volume summary over the last 6 months
SELECT DATE_FORMAT(donation_date, '%Y-%m') AS donation_month,
       COUNT(*) AS donation_count,
       SUM(volume_ml) AS total_ml_collected,
       ROUND(AVG(hemoglobin_level), 2) AS avg_hemoglobin
FROM blood_donations
WHERE donation_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
GROUP BY DATE_FORMAT(donation_date, '%Y-%m')
ORDER BY donation_month ASC;

-- 13. Date Functions: Upcoming appointments in the next 48 hours
SELECT da.id, u.full_name AS donor_name, d.blood_group, da.center_name,
       da.scheduled_at, TIMESTAMPDIFF(HOUR, NOW(), da.scheduled_at) AS hours_until_slot
FROM donation_appointments da
INNER JOIN donors d ON da.donor_id = d.id
INNER JOIN users u ON d.user_id = u.id
WHERE da.status = 'SCHEDULED'
  AND da.scheduled_at BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 48 HOUR)
ORDER BY da.scheduled_at ASC;

-- 14. Common Table Expression (CTE): Compare monthly supply (donations) vs demand (requests)
WITH monthly_donations AS (
    SELECT DATE_FORMAT(donation_date, '%Y-%m') AS ym, COUNT(*) AS donations_cnt
    FROM blood_donations
    GROUP BY DATE_FORMAT(donation_date, '%Y-%m')
),
monthly_requests AS (
    SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS requests_cnt, SUM(units_requested) AS units_demanded
    FROM blood_requests
    GROUP BY DATE_FORMAT(created_at, '%Y-%m')
)
SELECT COALESCE(md.ym, mr.ym) AS month_key,
       COALESCE(md.donations_cnt, 0) AS completed_donations,
       COALESCE(mr.requests_cnt, 0) AS total_requests,
       COALESCE(mr.units_demanded, 0) AS units_demanded
FROM monthly_donations md
LEFT JOIN monthly_requests mr ON md.ym = mr.ym
ORDER BY month_key DESC;

-- 15. Window Function (ROW_NUMBER): Rank available blood units by FEFO (First-Expiring, First-Out) per blood group
SELECT unit_code, blood_group, collection_date, expiration_date,
       ROW_NUMBER() OVER (PARTITION BY blood_group ORDER BY expiration_date ASC, id ASC) AS fefo_priority
FROM blood_inventory
WHERE status = 'AVAILABLE'
  AND verified = TRUE
  AND expiration_date >= CURDATE();

-- 16. Window Function (DENSE_RANK & SUM OVER): Rank hospitals by total issued blood units
SELECT h.hospital_name, h.city,
       COUNT(br.id) AS issued_requests,
       COALESCE(SUM(br.units_requested), 0) AS total_units_issued,
       DENSE_RANK() OVER (ORDER BY COALESCE(SUM(br.units_requested), 0) DESC) AS demand_rank
FROM hospitals h
LEFT JOIN blood_requests br ON h.id = br.hospital_id AND br.status = 'ISSUED'
GROUP BY h.id, h.hospital_name, h.city;

-- 17. Window Function (Running Total): Cumulative blood donations over time per blood group
SELECT blood_group, donation_date, volume_ml,
       SUM(volume_ml) OVER (PARTITION BY blood_group ORDER BY donation_date ASC, id ASC) AS cumulative_ml
FROM blood_donations
WHERE verified = TRUE
ORDER BY blood_group, donation_date;

-- 18. Multi-Table JOIN: Complete traceability from hospital blood request -> allocated unit -> donor certificate
SELECT br.request_code, h.hospital_name, br.status AS request_status,
       bi.unit_code, bi.blood_group, bd.certificate_code, u.full_name AS donor_name
FROM blood_requests br
INNER JOIN hospitals h ON br.hospital_id = h.id
INNER JOIN blood_request_allocations bra ON br.id = bra.blood_request_id
INNER JOIN blood_inventory bi ON bra.inventory_unit_id = bi.id
LEFT JOIN blood_donations bd ON bi.donation_id = bd.id
LEFT JOIN donors d ON bd.donor_id = d.id
LEFT JOIN users u ON d.user_id = u.id
ORDER BY br.created_at DESC;

-- 19. Aggregate Fulfillment Rate by Urgency Level
SELECT urgency,
       COUNT(*) AS total_requests,
       SUM(CASE WHEN status = 'ISSUED' THEN 1 ELSE 0 END) AS issued_count,
       ROUND(100.0 * SUM(CASE WHEN status = 'ISSUED' THEN 1 ELSE 0 END) / COUNT(*), 2) AS issuance_rate_pct
FROM blood_requests
GROUP BY urgency
ORDER BY FIELD(urgency, 'CRITICAL', 'URGENT', 'NORMAL');

-- 20. Donor Eligibility Breakdown by City
SELECT city,
       COUNT(*) AS total_donors,
       SUM(CASE WHEN eligible = TRUE THEN 1 ELSE 0 END) AS eligible_donors,
       SUM(CASE WHEN eligible = FALSE THEN 1 ELSE 0 END) AS deferred_donors
FROM donors
GROUP BY city
ORDER BY total_donors DESC;

-- 21. Audit Trail Summary by Action Type
SELECT action, COUNT(*) AS event_count, MAX(created_at) AS last_occurred
FROM audit_logs
GROUP BY action
ORDER BY event_count DESC;

-- 22. Unread Notifications Count per Role
SELECT u.role, COUNT(n.id) AS unread_count
FROM users u
LEFT JOIN notifications n ON u.id = n.user_id AND n.is_read = FALSE
GROUP BY u.role;

-- 23. Storage Refrigerator Utilization Summary
SELECT storage_location,
       COUNT(*) AS total_stored_units,
       SUM(CASE WHEN status IN ('AVAILABLE', 'RESERVED') THEN 1 ELSE 0 END) AS active_units
FROM blood_inventory
GROUP BY storage_location
ORDER BY active_units DESC;

-- 24. Index Verification & Query Execution Plan Check
SHOW INDEX FROM blood_inventory;
EXPLAIN SELECT id, unit_code, expiration_date
FROM blood_inventory
WHERE blood_group = 'O_POS' AND status = 'AVAILABLE'
ORDER BY expiration_date ASC;

-- 25. Explicit Transaction Example: Atomic Blood Unit Reservation with FOR UPDATE Lock
START TRANSACTION;
SELECT id, unit_code
FROM blood_inventory
WHERE blood_group = 'O_POS'
  AND status = 'AVAILABLE'
  AND verified = TRUE
  AND expiration_date >= CURDATE()
ORDER BY expiration_date ASC
LIMIT 1
FOR UPDATE;
-- (Application then updates unit status to RESERVED, inserts allocation and transaction log)
ROLLBACK;

-- 26. CTE + Window Function: Identify Top 3 Most Active Donors per Blood Group
WITH donor_totals AS (
    SELECT d.id AS donor_id, u.full_name, d.blood_group,
           COUNT(bd.id) AS donations_count,
           COALESCE(SUM(bd.volume_ml), 0) AS total_ml
    FROM donors d
    INNER JOIN users u ON d.user_id = u.id
    LEFT JOIN blood_donations bd ON d.id = bd.donor_id AND bd.verified = TRUE
    GROUP BY d.id, u.full_name, d.blood_group
),
ranked AS (
    SELECT *, DENSE_RANK() OVER (PARTITION BY blood_group ORDER BY donations_count DESC, total_ml DESC) AS grp_rank
    FROM donor_totals
)
SELECT blood_group, grp_rank, full_name, donations_count, total_ml
FROM ranked
WHERE grp_rank <= 3
ORDER BY blood_group, grp_rank;
