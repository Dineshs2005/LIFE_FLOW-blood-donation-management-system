# LifeFlow – Blood Donation and Hospital Blood Bank Management System

> **Educational Healthcare Portfolio Disclaimer:** LifeFlow is an educational software engineering portfolio project demonstrating Java 21, Spring Boot 3.x, MySQL 8, JWT/RBAC security, and React full-stack architecture. It must **not** be presented or operated as a clinically validated blood bank, medical device, or transfusion authorization system.

---

## 1. Problem Statement & Project Objectives

Manual blood bank record keeping relies on disconnected spreadsheets, delayed stock updates, and phone-based hospital requests—creating risks of blood unit expiration, double allocation, and slow emergency triage.

**LifeFlow** digitizes the regional blood bank lifecycle by connecting **Blood Donors**, **Hospitals**, and **Blood Bank Administrators** on one unified platform:
- **Unit-Level Traceability:** Tracks every individual blood unit (`LF-00001`, collection date, 42-day expiration, storage bank, verification flag, and immutable transaction ledger) instead of aggregate counters.
- **Transactional Concurrency Safety:** Prevents negative inventory, duplicate allocation, or expired unit issuance using `@Transactional` boundaries and pessimistic database locking (`PESSIMISTIC_WRITE` / `FOR UPDATE`).
- **Clinical Request Workflow:** Enforces finite-state transitions (`PENDING → RESERVED → ISSUED`, `REJECTED`, `CANCELLED`) with mandatory pre-issuance crossmatch verification and automatic stock restoration when a reserved request is cancelled.
- **Role-Based Security:** Stateless JWT authentication, BCrypt password hashing, rate-limited auth endpoints, token revocation on logout, and audit logging.

---

## 2. Features by Role

| Role | Core Capabilities |
| :--- | :--- |
| **Administrator** | Dynamic analytics dashboard (Chart.js bar, doughnut, line charts), donor & hospital account management, hospital license approval/rejection, unit-level blood inventory intake & quarantine/expiration controls, donation verification (generating certificates + inventory units), prioritized blood request triage (`CRITICAL` first), crossmatch-verified issuance, CSV exports, `JdbcTemplate` fulfillment analytics, and audit log monitoring. |
| **Blood Donor** | Self-registration with automated eligibility screening (age 18–65, weight ≥50 kg, 56-day interval, illness/chronic checks), personal profile editing with live eligibility recalculation, appointment booking & cancellation, verified donation history, downloadable certificates (`CERT-...`), and shortage notifications. |
| **Hospital** | Self-registration with clinical license verification, live blood group & unit-level inventory search, blood request submission (`NORMAL`, `URGENT`, `CRITICAL`), request status & allocated unit tracking, cancellation with automatic stock release, and downloadable request CSV reports. |

---

## 3. Technology Stack

- **Backend (Full Production Reference):** Java 21, Spring Boot 3.3.5, Spring Web MVC, Spring Data JPA, Hibernate ORM, Spring JDBC (`JdbcTemplate`), Spring Security 6, JJWT 0.12.6, BCrypt, Bean Validation, `@Scheduled` Jobs, Swagger / OpenAPI 3 (`springdoc-openapi`), Flyway Migrations.
- **Database:** MySQL 8 (`lifeflow_db`, 11 normalized 3NF tables) + embedded `node:sqlite` runtime mirror in `server.ts` for zero-dependency browser preview.
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Axios, React Router v7, Chart.js (`react-chartjs-2`), Lucide Icons.
- **Testing & Tooling:** JUnit 5, Mockito, Spring Boot Test, MockMvc, H2 / Testcontainers MySQL, Postman (`LifeFlow.postman_collection.json`), Docker & Docker Compose.

---

## 4. System Architecture

```text
+-----------------------+         HTTPS / JSON (Bearer JWT)         +------------------------------------+
|   React 19 + Vite     |  <------------------------------------->  |     Spring Boot 3.x REST API       |
|  (Axios, Chart.js,    |                                           |  (RateLimitFilter -> JwtAuthFilter |
|   React Router RBAC)  |                                           |   -> @RestController -> @Service)  |
+-----------------------+                                           +-----------------+------------------+
                                                                                      |
                                                                    +-----------------+------------------+
                                                                    |  Spring Data JPA  |  JdbcTemplate  |
                                                                    |  (Pessimistic     |  (Reporting &  |
                                                                    |   Locking / CRUD) |   Trends SQL)  |
                                                                    +-----------------+------------------+
                                                                                      |
                                                                                      v
                                                                    +------------------------------------+
                                                                    |    MySQL 8 (lifeflow_db · 3NF)     |
                                                                    |  11 Tables · Flyway V1 & V2 Seed   |
                                                                    +------------------------------------+
```

---

## 5. Database Schema & ER Diagram (11 Normalized Tables)

```mermaid
erDiagram
    users ||--o| donors : "1:1 profile"
    users ||--o| hospitals : "1:1 profile"
    users ||--o{ notifications : "receives"
    users ||--o{ audit_logs : "performs"
    donors ||--o{ donation_appointments : "books"
    donors ||--o{ blood_donations : "completes"
    donation_appointments ||--o| blood_donations : "verifies into"
    blood_donations ||--o{ blood_inventory : "produces"
    hospitals ||--o{ blood_requests : "submits"
    blood_requests ||--o{ blood_request_allocations : "reserves"
    blood_inventory ||--o{ blood_request_allocations : "allocated to"
    blood_inventory ||--o{ inventory_transactions : "tracks"
    blood_requests ||--o{ inventory_transactions : "references"
```

1. `users` · 2. `donors` · 3. `hospitals` · 4. `donation_appointments` · 5. `blood_donations` · 6. `blood_inventory` · 7. `blood_requests` · 8. `blood_request_allocations` · 9. `inventory_transactions` · 10. `notifications` · 11. `audit_logs`

---

## 6. UML Diagrams

### Use Case Diagram
```mermaid
flowchart LR
    Donor((Blood Donor))
    Hospital((Hospital))
    Admin((Administrator))

    Donor --> UC1[Register & Update Eligibility]
    Donor --> UC2[Schedule / Cancel Appointment]
    Donor --> UC3[Download Donation Certificate]

    Hospital --> UC4[Search Available Blood Stock]
    Hospital --> UC5[Submit / Cancel Blood Request]

    Admin --> UC6[Approve Hospital Registrations]
    Admin --> UC7[Verify Donations & Manage Units]
    Admin --> UC8[Triage, Reserve & Crossmatch Issue]
    Admin --> UC9[View Analytics, CSV Reports & Audit Logs]
```

### Class Diagram (Core Domain Services)
```mermaid
classDiagram
    class AuthService {
      +registerDonor(req) AuthResponse
      +registerHospital(req) AuthResponse
      +login(req) AuthResponse
      +logout(token, user) void
    }
    class BloodRequestService {
      +createRequest(user, req) BloodRequestDto
      +approveAndReserve(id, req, admin) BloodRequestDto
      +issueRequest(id, req, admin) BloodRequestDto
      +cancelRequest(id, user) BloodRequestDto
    }
    class InventoryService {
      +getSummary() List~BloodGroupSummaryDto~
      +addUnit(req, admin) InventoryUnitDto
      +updateUnitStatus(id, req, admin) InventoryUnitDto
    }
    class BloodBankScheduler {
      +processExpiredUnits() void
      +checkLowStockAndNotify() void
      +sendUpcomingAppointmentReminders() void
    }
    BloodRequestService --> InventoryService
```

### Sequence Diagram (Hospital Blood Request Lifecycle)
```mermaid
sequenceDiagram
    participant H as Hospital
    participant API as BloodRequestController
    participant SVC as BloodRequestService
    participant DB as MySQL (PESSIMISTIC_WRITE)
    participant A as Administrator

    H->>API: POST /api/requests (O+, 2 units, CRITICAL)
    API->>SVC: createRequest()
    SVC->>DB: INSERT blood_requests (PENDING)
    SVC-->>A: Notify CRITICAL request

    A->>API: PATCH /api/requests/{id}/approve
    API->>SVC: approveAndReserve()
    SVC->>DB: SELECT ... FOR UPDATE (FEFO available units)
    SVC->>DB: UPDATE units -> RESERVED & INSERT allocations
    SVC-->>H: Notify Units Reserved

    A->>API: PATCH /api/requests/{id}/issue (crossmatchVerified=true)
    SVC->>DB: UPDATE request & units -> ISSUED + audit log
    SVC-->>H: Notify Units Issued
```

---

## 7. REST API Endpoints (44 Endpoints)

- **Authentication:** `POST /api/auth/register/donor`, `POST /api/auth/register/hospital`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Donors:** `GET /api/donors`, `GET /api/donors/me`, `PUT /api/donors/me`, `GET /api/donors/me/donations`, `GET /api/donors/donations`, `PATCH /api/donors/{id}/status`
- **Hospitals:** `GET /api/hospitals`, `GET /api/hospitals/me`, `PUT /api/hospitals/me`, `PATCH /api/hospitals/{id}/approval`, `PATCH /api/hospitals/{id}/status`
- **Appointments:** `POST /api/appointments`, `GET /api/appointments/me`, `GET /api/appointments`, `PATCH /api/appointments/{id}/status`, `DELETE /api/appointments/{id}`
- **Inventory:** `GET /api/inventory`, `GET /api/inventory/summary`, `GET /api/inventory/group/{bloodGroup}`, `POST /api/inventory`, `PATCH /api/inventory/{id}/status`, `GET /api/inventory/low-stock`, `GET /api/inventory/expiring`, `GET /api/inventory/transactions`, `GET /api/inventory/compatibility`
- **Blood Requests:** `POST /api/requests`, `GET /api/requests`, `GET /api/requests/me`, `GET /api/requests/{id}`, `PATCH /api/requests/{id}/approve`, `PATCH /api/requests/{id}/reject`, `PATCH /api/requests/{id}/issue`, `PATCH /api/requests/{id}/cancel`
- **Dashboards, Alerts, Reports & Audit:** `GET /api/dashboard/admin`, `GET /api/dashboard/donor`, `GET /api/dashboard/hospital`, `GET /api/notifications`, `PATCH /api/notifications/{id}/read`, `GET /api/reports/inventory/csv`, `GET /api/reports/requests/csv`, `GET /api/reports/donations/csv`, `GET /api/reports/fulfillment`, `GET /api/audit-logs`

Interactive Swagger documentation (when running Spring Boot) is available at `http://localhost:8080/swagger-ui.html`.

---

## 8. Setup & Execution Instructions

### Option A: Docker Compose (MySQL 8 + Spring Boot + React)
1. Copy `.env.example` to `.env` and populate `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`, and `JWT_SECRET` (at least 32 characters).
2. Run:
   ```bash
   docker compose up --build
   ```
3. Access:
   - React Frontend: `http://localhost:5173`
   - Spring Boot API & Swagger UI: `http://localhost:8080/swagger-ui.html`
   - MySQL 8: `localhost:3306` (`lifeflow_db`)

### Option B: Local Spring Boot + React Development
1. Create MySQL database `lifeflow_db` and configure `.env` variables (`DB_HOST`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`).
2. Start Spring Boot backend:
   ```bash
   cd backend
   ./mvnw spring-boot:run
   ```
3. Start React frontend:
   ```bash
   npm install
   VITE_API_BASE_URL=http://localhost:8080/api npx vite --port 5173
   ```

### Option C: Full-Stack Preview Server (Node + SQLite)
```bash
npm install
npm run dev
```
Runs both the Express REST API + SQLite (`lifeflow.db`) and Vite frontend on `http://localhost:3000`.

---

## 9. Demo Login Credentials (Development Only)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin@lifeflow.org` | `Admin@123` |
| **Blood Donor** | `donor@lifeflow.org` | `Donor@123` |
| **Hospital** | `hospital@lifeflow.org` | `Hospital@123` |

---

## 10. Testing

Run the backend JUnit 5, Mockito, and MockMvc integration test suite:
```bash
cd backend
./mvnw test
```
Import `LifeFlow.postman_collection.json` into Postman to test all REST endpoints interactively.

---

## 11. Healthcare Application Limitations & Future Enhancements

- **Limitations:** Educational RBC compatibility lookup is informational only and never replaces serological crossmatching; this project has not undergone HIPAA, FDA 21 CFR Part 11, or AABB regulatory certification.
- **Future Enhancements:** HL7 FHIR R4 patient/specimen integration, barcode label printing (`ISBT 128`), and cold-chain IoT temperature telemetry alerts.
