# LifeFlow – Technical Interview Preparation Guide

## 1. Two-Minute Project Explanation

> "I built **LifeFlow**, a full-stack Blood Donation and Hospital Blood Bank Management System using **Java 21, Spring Boot 3, Spring Security with JWT, Spring Data JPA, JdbcTemplate, MySQL 8, Flyway, and React with Chart.js**.
>
> Traditional blood banks struggle with spreadsheet stock tracking, expired units, and race conditions when two hospitals request the same blood group concurrently. In LifeFlow, I modeled three roles—**Administrator, Blood Donor, and Hospital**—backed by 11 normalized 3NF tables. Instead of storing only aggregate stock counts, every blood bag is tracked as an individual unit with a unique code, 42-day expiration date, verification flag, and immutable transaction ledger.
>
> For critical concurrency safety, when an administrator approves a hospital's blood request, my service executes inside a `@Transactional` boundary using a `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`) lock sorted by First-Expiring-First-Out (FEFO), guaranteeing two concurrent requests can never reserve the same blood unit. Before units can move from `RESERVED` to `ISSUED`, clinical crossmatch verification must be confirmed. If a reserved request is cancelled, the units are automatically released back to `AVAILABLE` inventory and audited."

---

## 2. Core Technical Concepts Applied

- **Spring Boot Architecture:** Clean layered separation (`Controller → Service → Repository → Entity/DTO/Mapper`), constructor-based Dependency Injection, `@ControllerAdvice` global exception handling, `@Valid` Bean Validation, `@Scheduled` idempotent maintenance jobs, and OpenAPI/Swagger documentation.
- **Java OOP:** Encapsulation on JPA entities, abstraction via Spring Data repository interfaces, polymorphism across exception hierarchies (`InsufficientInventoryException` and `InvalidStatusTransitionException` extending `BusinessRuleException`), enum state machines (`RequestStatus.canTransitionTo()`), Java Streams, and Records for immutable DTOs.
- **JPA vs. JdbcTemplate:** Spring Data JPA + Hibernate handle CRUD, entity relationships, optimistic `@Version`, and `PESSIMISTIC_WRITE` locking, while `JdbcTemplate` (`DashboardJdbcRepository`) executes parameterized native SQL aggregations (`DATE_FORMAT`, `CASE WHEN`, `COALESCE`) for 6-month trend charts and blood group fulfillment reports.
- **JWT Authentication Flow:** `RateLimitFilter` protects auth endpoints → `AuthController` verifies BCrypt password hashes via `AuthenticationManager` → `JwtService` signs an HS256 token with user email & role → `JwtAuthenticationFilter` validates Bearer tokens on every request (checking signature, expiration, and logout revocation map) → `@PreAuthorize` enforces RBAC.
- **Key Challenge & Solution:** Preventing concurrent double-allocation of scarce `O-` units. Solved by combining FEFO querying with `@Lock(LockModeType.PESSIMISTIC_WRITE)` inside `@Transactional`, plus a unique composite constraint `(blood_request_id, inventory_unit_id)` in `blood_request_allocations`.

---

## 3. 42 Project-Based Technical Interview Questions & Answers

1. **Why did you track individual blood units instead of an aggregate integer count per blood group?**
   Aggregate counts cannot track unit-level expiration dates, serological verification status, quarantine holds, or exact traceability from donor certificate to recipient hospital. Unit-level rows enable FEFO (First-Expiring, First-Out) allocation and full audit history.
2. **How do you prevent two administrators from reserving the same blood unit simultaneously?**
   `BloodRequestService.approveAndReserve` is `@Transactional` and calls `BloodInventoryRepository.findAllocatableUnitsForUpdate`, which uses `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE` in MySQL). The second transaction blocks until the first commits and sees the unit is now `RESERVED`.
3. **What is optimistic locking (`@Version`) vs. pessimistic locking in LifeFlow?**
   `@Version` detects conflicting concurrent updates at commit time via a version column check (`OptimisticLockException`), ideal for low-contention edits. `PESSIMISTIC_WRITE` acquires a database row lock upfront, ideal for high-contention inventory allocation where avoiding retries and guaranteeing deterministic FIFO/FEFO order matters.
4. **Why is `spring.jpa.open-in-view=false` configured in `application.properties`?**
   Disabling Open Session in View prevents database connections from remaining open during JSON serialization/view rendering, avoiding connection pool exhaustion and forcing clean DTO mapping inside the transactional service layer.
5. **How does `RequestStatus` enforce valid state transitions?**
   `RequestStatus` defines an enum state machine (`allowedNextStatuses()` and `canTransitionTo()`). For example, `PENDING` can move to `RESERVED` or `REJECTED`, `RESERVED` can move to `ISSUED` or `CANCELLED`, and terminal states (`ISSUED`, `REJECTED`, `CANCELLED`) allow zero further transitions, throwing `InvalidStatusTransitionException` otherwise.
6. **What happens to blood inventory when a `RESERVED` blood request is cancelled?**
   Inside a transaction, `cancelRequest` fetches active `RESERVED` rows in `blood_request_allocations`, restores non-expired units to `AVAILABLE` (or `EXPIRED` if past expiration date), marks allocations `RELEASED`, and records `InventoryTransaction(RELEASED)`.
7. **Why can't ABO/Rh compatibility alone authorize blood issuance?**
   ABO/Rh matching is only an educational baseline; real clinical transfusion requires antibody screening and major crossmatching. Therefore `issueRequest` rejects issuance unless `crossmatchVerified == true` and verification notes are recorded.
8. **How did you design your REST error responses?**
   `GlobalExceptionHandler` (`@ControllerAdvice`) catches domain exceptions (`ResourceNotFoundException` → 404, `DuplicateResourceException` → 409, `BusinessRuleException` → 400, `UnauthorizedAccessException` → 403, `MethodArgumentNotValidException` → 400 with field map) and returns a uniform `ApiError` JSON record.
9. **How does JWT authentication work in Spring Security 6 without sessions?**
   `SecurityConfig` sets `SessionCreationPolicy.STATELESS`, disables CSRF for token-based APIs, configures BCrypt (`BCryptPasswordEncoder(12)`), and inserts `JwtAuthenticationFilter` before `UsernamePasswordAuthenticationFilter` to populate `SecurityContextHolder` from verified Bearer tokens.
10. **How did you implement secure logout with stateless JWTs?**
    `JwtService` maintains a thread-safe `ConcurrentHashMap<String, Long>` of revoked tokens keyed to their expiration timestamps, pruning expired entries automatically. `/api/auth/logout` revokes the active Bearer token immediately.
11. **How do you protect login and registration endpoints from brute-force attacks?**
    `RateLimitFilter` enforces a sliding 60-second window per client IP + auth endpoint path using `ConcurrentHashMap` and `ConcurrentLinkedDeque`, returning HTTP `429 Too Many Requests` when exceeded.
12. **Why do you use DTOs instead of returning JPA `@Entity` classes directly from controllers?**
    Returning entities risks leaking sensitive columns (`passwordHash`), triggering lazy-loading `LazyInitializationException`, or causing infinite JSON recursion on bidirectional relations. Java `record` DTOs provide immutable, minimal API contracts.
13. **How do you use `JdbcTemplate` alongside Spring Data JPA?**
    JPA handles standard CRUD and entity graphs, while `DashboardJdbcRepository` uses `JdbcTemplate` with parameterized SQL (`DATE_FORMAT`, `GROUP BY`, `CASE WHEN`, `COALESCE`) for multi-month trend aggregation and fulfillment reporting without loading thousands of entity objects into memory.
14. **How do you prevent SQL injection in both JPA and JDBC?**
    Spring Data JPA JPQL queries bind named parameters (`:bloodGroup`, `:search`) and `JdbcTemplate` uses positional `?` placeholders—never string concatenation.
15. **How do scheduled jobs avoid sending duplicate notifications?**
    `BloodBankScheduler` passes deterministic `dedupKey` values (e.g., `LOW_STOCK_AB_NEG_2026-12-13_ADMIN_1` or `EXPIRED_LF-00010_ADMIN_1`) backed by a `UNIQUE` constraint on `notifications.dedup_key` and `existsByDedupKey()` check, making every run idempotent.
16. **How is donor eligibility calculated?**
    `AuthService.evaluateDonorEligibility` validates age (18–65 via `Period.between`), weight (≥ 50 kg), no recent illness or chronic condition, and at least 56 days since `lastDonationDate`.
17. **What happens when an administrator marks an appointment `COMPLETED`?**
    `AppointmentService.updateAppointmentStatus` validates hemoglobin ≥ 12.5 g/dL, creates a verified `BloodDonation` with a unique certificate code, updates the donor's `lastDonationDate` and eligibility, creates a new `BloodInventory` unit expiring in 42 days, logs `InventoryTransaction(ADDED)`, and notifies the donor—all atomically.
18. **How is hospital approval enforced?**
    Hospitals register in `PENDING` status. `BloodRequestService.createRequest` checks `hospital.getApprovalStatus() == APPROVED`, preventing unverified facilities from submitting blood orders until an admin approves their license.
19. **How do you enforce ownership checks on endpoints like `DELETE /api/appointments/{id}` or `GET /api/requests/{id}`?**
    Role annotations (`@PreAuthorize`) restrict by role, and the service layer verifies the authenticated user's `donor_id` or `hospital_id` matches the target resource's owner ID, throwing `UnauthorizedAccessException` (403) on mismatch.
20. **How did you organize database migrations?**
    Using Flyway (`V1__init_schema.sql` for 3NF DDL with indexes and foreign keys, and `V2__seed_dev_data.sql` for fictional development seed data), with `spring.jpa.hibernate.ddl-auto=validate` ensuring entities match the schema strictly.
21. **What indexes did you add and why?**
    Composite index `(blood_group, status)` and `expiration_date` on `blood_inventory` speed up FEFO allocation queries; unique indexes on `users.email`, `hospitals.license_number`, and `blood_inventory.unit_code` enforce uniqueness at DB level; indexes on `blood_requests(status, urgency)` accelerate triage sorting.
22. **Explain 3NF normalization in your schema.**
    Every table has a single atomic primary key, non-key attributes depend solely on the whole key, and transitive dependencies are eliminated (e.g., user credentials live in `users`, donor clinical metrics in `donors`, hospital licensing in `hospitals`, allocations in the junction table `blood_request_allocations`).
23. **Why is `blood_request_allocations` a separate table instead of a single `request_id` column on `blood_inventory`?**
    A single blood unit might be reserved for Request A, released upon cancellation, and later allocated to Request B. A junction table preserves complete historical allocation records without overwriting prior request links.
24. **How does priority sorting work in the admin blood request queue?**
    `BloodRequestRepository.searchRequests` orders using a JPQL `CASE` expression (`CRITICAL` = 0, `URGENT` = 1, `NORMAL` = 2) followed by `createdAt DESC`, ensuring life-critical orders surface immediately without bypassing clinical review.
25. **Why shouldn't CRITICAL requests be auto-approved?**
    Automated approval without human verification risks bypassing patient identity validation, crossmatching, and inventory integrity checks. Highlighting them first balances speed with clinical safety.
26. **How do you handle CORS securely?**
    `SecurityConfig.corsConfigurationSource()` reads explicit origins from `CORS_ALLOWED_ORIGINS` env var rather than allowing wildcard `*` alongside credentials.
27. **Where are JWT secrets and DB passwords stored?**
    In environment variables (`DB_PASSWORD`, `JWT_SECRET`, `MYSQL_ROOT_PASSWORD`), documented with empty placeholders in `.env.example` and never committed to source control.
28. **How did you test your service layer vs. full HTTP stack?**
    Service unit tests (`AuthServiceTest`, `InventoryServiceTest`, `BloodRequestServiceTest`, `AppointmentServiceTest`) mock repositories with Mockito for fast, isolated business-rule verification; `LifeFlowIntegrationTest` uses `@SpringBootTest` + `MockMvc` + `ExecutorService` to verify HTTP status codes, JWT/RBAC, and concurrent reservation end-to-end.
29. **How did you test concurrent blood allocation?**
    `LifeFlowIntegrationTest` seeds 1 available `O+` unit, submits 2 competing requests, launches 2 threads via `ExecutorService` hitting `/approve` simultaneously, and asserts exactly one succeeds (200) while the other fails with insufficient inventory.
30. **Why did you store the JWT in React memory instead of `localStorage`?**
    Holding tokens in JS/React memory prevents persistent XSS token theft from `localStorage` or `sessionStorage`, while Axios interceptors attach `Authorization: Bearer` headers automatically.
31. **How does the frontend protect role-specific routes?**
    `ProtectedRoute` inspects the authenticated user's role in React context, redirecting unauthenticated users to `/login` and unauthorized roles to `/unauthorized`.
32. **How are CSV exports generated securely without memory bloat or formula issues?**
    `ReportService` formats RFC-4180 escaped CSV rows server-side with `Content-Disposition: attachment` and enforces role ownership (hospitals only export their own requests).
33. **What Chart.js visualizations did you build and how are they populated?**
    Bar chart (blood group availability vs. reserved), Doughnut chart (unit lifecycle status distribution), and Line chart (6-month donation vs. request trends), all computed dynamically from SQL queries via `/api/dashboard/admin`.
34. **What Spring annotations were critical in your backend?**
    `@RestController`, `@Service`, `@Repository`, `@Entity`, `@Configuration`, `@Transactional`, `@Scheduled`, `@Valid`, `@ControllerAdvice`, `@ExceptionHandler`, `@PreAuthorize`, `@Lock`, and `@Version`.
35. **How did you handle pagination across large tables?**
    Controllers accept `page` and `size`, construct `PageRequest`, return `Page<T>` mapped to a generic `PageResponse<T>` record, and the React `PaginationBar` navigates cleanly without loading full tables.
36. **What happens if someone tries to register an already expired blood unit?**
    `InventoryService.addUnit` checks `expirationDate.isBefore(LocalDate.now())` and throws `BusinessRuleException` (HTTP 400), preventing expired units from entering `AVAILABLE` stock.
37. **Can an `ISSUED` blood unit be reverted to `AVAILABLE`?**
    No. Once issued to a hospital, `InventoryService.updateUnitStatus` throws `BusinessRuleException`, preserving chain-of-custody integrity.
38. **How does Swagger/OpenAPI document secured endpoints?**
    `OpenApiConfig` defines a global `bearerAuth` HTTP Bearer JWT security scheme so reviewers can authorize directly inside Swagger UI (`/swagger-ui.html`) and test protected routes.
39. **How is Docker Compose structured for local production-like deployment?**
    Three services (`mysql:8.4` with healthcheck & named volume, `backend` multi-stage Temurin 21 JRE container waiting on MySQL health, `frontend` Nginx Alpine serving Vite build on `:5173` and proxying `/api/`).
40. **How does `audit_logs` differ from `inventory_transactions`?**
    `inventory_transactions` is a domain-specific stock movement ledger (`ADDED`, `RESERVED`, `RELEASED`, `ISSUED`, `EXPIRED`, `QUARANTINED`), whereas `audit_logs` captures broader security and administrative actions (`USER_LOGIN`, `HOSPITAL_APPROVAL_UPDATED`, `DONOR_STATUS_CHANGED`).
41. **What Java 21 features did you use?**
    Java `record` DTOs (`ApiError`, `PageResponse`, nested DTOs), pattern-matching `switch` expressions in `BloodGroup` and `RequestStatus`, and `var` local type inference.
42. **If you had 2 more weeks, what would you add next?**
    Integration tests with MySQL Testcontainers in CI/CD, refresh-token rotation with Redis-backed distributed rate limiting, and ISBT-128 barcode generation for blood bag labels.
