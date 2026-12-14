package com.lifeflow.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lifeflow.entity.User;
import com.lifeflow.enums.Role;
import com.lifeflow.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(locations = "classpath:application-test.properties")
class LifeFlowIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    private String adminToken;

    @BeforeEach
    void initAdmin() throws Exception {
        if (!userRepository.existsByEmailIgnoreCase("admin-it@lifeflow.org")) {
            User admin = new User();
            admin.setFullName("IT Admin");
            admin.setEmail("admin-it@lifeflow.org");
            admin.setPasswordHash(passwordEncoder.encode("Admin@123"));
            admin.setRole(Role.ADMIN);
            admin.setActive(true);
            userRepository.save(admin);
        }
        adminToken = login("admin-it@lifeflow.org", "Admin@123");
    }

    @Test
    void fullWorkflow_RBAC_Donation_Request_ConcurrentLock_Dashboard() throws Exception {
        // 1. Unauthorized access rejected with 401
        mockMvc.perform(get("/api/dashboard/admin"))
                .andExpect(status().isUnauthorized());

        // 2. Donor registration & RBAC isolation (403 on admin endpoint)
        String donorEmail = "donor-it-" + System.nanoTime() + "@lifeflow.org";
        MvcResult donorReg = mockMvc.perform(post("/api/auth/register/donor")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("fullName", "Integration Donor"),
                                Map.entry("email", donorEmail),
                                Map.entry("password", "Donor@123"),
                                Map.entry("bloodGroup", "O+"),
                                Map.entry("phone", "+1-555-3000"),
                                Map.entry("dateOfBirth", "1994-07-14"),
                                Map.entry("weightKg", 68.5),
                                Map.entry("city", "Austin"),
                                Map.entry("address", "100 Clinical Dr"),
                                Map.entry("hasRecentIllness", false),
                                Map.entry("hasChronicCondition", false)
                        ))))
                .andExpect(status().isCreated())
                .andReturn();

        String donorToken = objectMapper.readTree(donorReg.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(get("/api/dashboard/admin")
                        .header("Authorization", "Bearer " + donorToken))
                .andExpect(status().isForbidden());

        // 3. Donor schedules appointment & Admin verifies completion (creates verified donation & blood unit)
        MvcResult apptRes = mockMvc.perform(post("/api/appointments")
                        .header("Authorization", "Bearer " + donorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "scheduledAt", LocalDateTime.now().plusDays(2).withNano(0).toString(),
                                "centerName", "LifeFlow Central",
                                "notes", "IT slot"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long apptId = objectMapper.readTree(apptRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(patch("/api/appointments/" + apptId + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "status", "COMPLETED",
                                "hemoglobinLevel", 14.2,
                                "volumeMl", 450,
                                "storageLocation", "Cold Bank A-1"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        // 4. Hospital registration, approval, and blood request submission
        String hospEmail = "hosp-it-" + System.nanoTime() + "@lifeflow.org";
        MvcResult hospReg = mockMvc.perform(post("/api/auth/register/hospital")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "IT Hospital Lead",
                                "email", hospEmail,
                                "password", "Hospital@123",
                                "hospitalName", "IT Surgical Center",
                                "licenseNumber", "LIC-IT-" + System.nanoTime(),
                                "phone", "+1-555-9000",
                                "city", "Austin",
                                "address", "200 Hospital Way",
                                "contactPerson", "Dr. Maya Lin"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();

        String hospToken = objectMapper.readTree(hospReg.getResponse().getContentAsString()).get("token").asText();

        MvcResult hospList = mockMvc.perform(get("/api/hospitals")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        long hospitalId = objectMapper.readTree(hospList.getResponse().getContentAsString())
                .get("content").get(0).get("id").asLong();

        mockMvc.perform(patch("/api/hospitals/" + hospitalId + "/approval")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("approvalStatus", "APPROVED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalStatus").value("APPROVED"));

        // Create two competing hospital requests for 1 unit of O+ when only 1 unit exists
        MvcResult req1Res = createHospitalRequest(hospToken, "O+", 1, "CRITICAL", "PAT-CONC-1");
        MvcResult req2Res = createHospitalRequest(hospToken, "O+", 1, "URGENT", "PAT-CONC-2");
        long req1Id = objectMapper.readTree(req1Res.getResponse().getContentAsString()).get("id").asLong();
        long req2Id = objectMapper.readTree(req2Res.getResponse().getContentAsString()).get("id").asLong();

        // 5. Concurrent allocation test: only 1 request may reserve the single O+ unit
        ExecutorService pool = Executors.newFixedThreadPool(2);
        Callable<Integer> c1 = () -> mockMvc.perform(patch("/api/requests/" + req1Id + "/approve")
                        .header("Authorization", "Bearer " + adminToken))
                .andReturn().getResponse().getStatus();
        Callable<Integer> c2 = () -> mockMvc.perform(patch("/api/requests/" + req2Id + "/approve")
                        .header("Authorization", "Bearer " + adminToken))
                .andReturn().getResponse().getStatus();

        Future<Integer> f1 = pool.submit(c1);
        Future<Integer> f2 = pool.submit(c2);
        int s1 = f1.get(10, TimeUnit.SECONDS);
        int s2 = f2.get(10, TimeUnit.SECONDS);
        pool.shutdown();

        assertTrue((s1 == 200 && s2 != 200) || (s2 == 200 && s1 != 200),
                "Exactly one concurrent request should succeed in reserving the single unit; statuses were " + s1 + " & " + s2);

        long reservedId = (s1 == 200) ? req1Id : req2Id;

        // 6. Cancel reserved request and verify stock restoration allows second request approval
        mockMvc.perform(patch("/api/requests/" + reservedId + "/cancel")
                        .header("Authorization", "Bearer " + hospToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        long otherId = (reservedId == req1Id) ? req2Id : req1Id;
        mockMvc.perform(patch("/api/requests/" + otherId + "/approve")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESERVED"));

        // 7. Issue with crossmatch verification
        mockMvc.perform(patch("/api/requests/" + otherId + "/issue")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "crossmatchVerified", true,
                                "clinicalVerificationNotes", "Major crossmatch compatible"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ISSUED"));

        // 8. Admin dashboard dynamic metrics check
        MvcResult dashRes = mockMvc.perform(get("/api/dashboard/admin")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode dash = objectMapper.readTree(dashRes.getResponse().getContentAsString());
        assertTrue(dash.get("totalDonors").asLong() >= 1);
        assertTrue(dash.get("completedDonations").asLong() >= 1);
    }

    private MvcResult createHospitalRequest(String hospToken, String bg, int units, String urgency, String patRef) throws Exception {
        return mockMvc.perform(post("/api/requests")
                        .header("Authorization", "Bearer " + hospToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "bloodGroup", bg,
                                "unitsRequested", units,
                                "urgency", urgency,
                                "patientReference", patRef,
                                "clinicalIndication", "Surgical transfusion standby",
                                "requiredByDate", LocalDate.now().plusDays(1).toString()
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
    }

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }
}
