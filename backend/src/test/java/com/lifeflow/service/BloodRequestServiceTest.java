package com.lifeflow.service;

import com.lifeflow.dto.RequestDtos;
import com.lifeflow.entity.*;
import com.lifeflow.enums.*;
import com.lifeflow.exception.BusinessRuleException;
import com.lifeflow.exception.InsufficientInventoryException;
import com.lifeflow.exception.InvalidStatusTransitionException;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BloodRequestServiceTest {

    @Mock private BloodRequestRepository requestRepository;
    @Mock private BloodInventoryRepository inventoryRepository;
    @Mock private BloodRequestAllocationRepository allocationRepository;
    @Mock private InventoryTransactionRepository transactionRepository;
    @Mock private UserRepository userRepository;
    @Mock private HospitalService hospitalService;
    @Mock private NotificationService notificationService;
    @Mock private AuditLogService auditLogService;

    private BloodRequestService requestService;
    private User adminUser;
    private Hospital hospital;
    private BloodRequest pendingRequest;

    @BeforeEach
    void setUp() {
        requestService = new BloodRequestService(
                requestRepository, inventoryRepository, allocationRepository,
                transactionRepository, userRepository, hospitalService,
                new LifeFlowMapper(), notificationService, auditLogService
        );

        adminUser = new User();
        adminUser.setId(1L);
        adminUser.setEmail("admin@lifeflow.org");
        adminUser.setFullName("Admin");
        adminUser.setRole(Role.ADMIN);

        User hospitalUser = new User();
        hospitalUser.setId(2L);
        hospitalUser.setEmail("hosp@lifeflow.org");
        hospitalUser.setRole(Role.HOSPITAL);

        hospital = new Hospital();
        hospital.setId(10L);
        hospital.setHospitalName("Metro General");
        hospital.setUser(hospitalUser);
        hospital.setApprovalStatus(HospitalApprovalStatus.APPROVED);

        pendingRequest = new BloodRequest();
        pendingRequest.setId(100L);
        pendingRequest.setRequestCode("REQ-100");
        pendingRequest.setHospital(hospital);
        pendingRequest.setBloodGroup(BloodGroup.O_POS);
        pendingRequest.setUnitsRequested(2);
        pendingRequest.setUrgency(UrgencyLevel.URGENT);
        pendingRequest.setStatus(RequestStatus.PENDING);
        pendingRequest.setPatientReference("PAT-900");
        pendingRequest.setClinicalIndication("Trauma");
        pendingRequest.setRequiredByDate(LocalDate.now().plusDays(1));
    }

    @Test
    void approveAndReserve_SufficientStock_ReservesUnits() {
        BloodInventory u1 = buildAvailableUnit(1L, "LF-1");
        BloodInventory u2 = buildAvailableUnit(2L, "LF-2");

        when(requestRepository.findById(100L)).thenReturn(Optional.of(pendingRequest));
        when(inventoryRepository.findAllocatableUnitsForUpdate(eq(BloodGroup.O_POS), any(LocalDate.class), any()))
                .thenReturn(List.of(u1, u2));
        when(requestRepository.save(any(BloodRequest.class))).thenAnswer(inv -> inv.getArgument(0));
        when(allocationRepository.findByBloodRequestId(100L)).thenReturn(List.of());

        var result = requestService.approveAndReserve(
                100L, new RequestDtos.BloodRequestApproveRequest("Verified"), adminUser);

        assertEquals(RequestStatus.RESERVED, result.status());
        assertEquals(UnitStatus.RESERVED, u1.getStatus());
        assertEquals(UnitStatus.RESERVED, u2.getStatus());
        verify(allocationRepository, times(2)).save(any(BloodRequestAllocation.class));
        verify(transactionRepository, times(2)).save(any(InventoryTransaction.class));
    }

    @Test
    void approveAndReserve_InsufficientInventory_ThrowsException() {
        BloodInventory u1 = buildAvailableUnit(1L, "LF-1");

        when(requestRepository.findById(100L)).thenReturn(Optional.of(pendingRequest));
        when(inventoryRepository.findAllocatableUnitsForUpdate(eq(BloodGroup.O_POS), any(LocalDate.class), any()))
                .thenReturn(List.of(u1));

        assertThrows(InsufficientInventoryException.class,
                () -> requestService.approveAndReserve(100L, null, adminUser));
        verify(allocationRepository, never()).save(any());
    }

    @Test
    void issueRequest_WithoutCrossmatchVerification_ThrowsBusinessRuleException() {
        pendingRequest.setStatus(RequestStatus.RESERVED);
        when(requestRepository.findById(100L)).thenReturn(Optional.of(pendingRequest));

        assertThrows(BusinessRuleException.class, () ->
                requestService.issueRequest(100L,
                        new RequestDtos.BloodRequestIssueRequest(false, "Pending crossmatch"), adminUser));
    }

    @Test
    void rejectRequest_AlreadyIssued_ThrowsInvalidStatusTransition() {
        pendingRequest.setStatus(RequestStatus.ISSUED);
        when(requestRepository.findById(100L)).thenReturn(Optional.of(pendingRequest));

        assertThrows(InvalidStatusTransitionException.class, () ->
                requestService.rejectRequest(100L,
                        new RequestDtos.BloodRequestRejectRequest("Too late"), adminUser));
    }

    @Test
    void cancelRequest_Reserved_RestoresStockToAvailable() {
        pendingRequest.setStatus(RequestStatus.RESERVED);
        BloodInventory u1 = buildAvailableUnit(1L, "LF-1");
        u1.setStatus(UnitStatus.RESERVED);

        BloodRequestAllocation alloc = new BloodRequestAllocation();
        alloc.setBloodRequest(pendingRequest);
        alloc.setInventoryUnit(u1);
        alloc.setAllocationStatus("RESERVED");

        when(requestRepository.findById(100L)).thenReturn(Optional.of(pendingRequest));
        when(allocationRepository.findByBloodRequestIdAndAllocationStatus(100L, "RESERVED"))
                .thenReturn(List.of(alloc));
        when(requestRepository.save(any(BloodRequest.class))).thenAnswer(inv -> inv.getArgument(0));
        when(allocationRepository.findByBloodRequestId(100L)).thenReturn(List.of(alloc));

        var result = requestService.cancelRequest(100L, adminUser);

        assertEquals(RequestStatus.CANCELLED, result.status());
        assertEquals(UnitStatus.AVAILABLE, u1.getStatus());
        assertEquals("RELEASED", alloc.getAllocationStatus());
    }

    private BloodInventory buildAvailableUnit(Long id, String code) {
        BloodInventory unit = new BloodInventory();
        unit.setId(id);
        unit.setUnitCode(code);
        unit.setBloodGroup(BloodGroup.O_POS);
        unit.setStatus(UnitStatus.AVAILABLE);
        unit.setVerified(true);
        unit.setCollectionDate(LocalDate.now().minusDays(5));
        unit.setExpirationDate(LocalDate.now().plusDays(30));
        unit.setStorageLocation("Cold Bank A-1");
        return unit;
    }
}
