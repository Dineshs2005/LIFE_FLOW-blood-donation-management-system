package com.lifeflow.service;

import com.lifeflow.dto.InventoryDtos;
import com.lifeflow.entity.BloodInventory;
import com.lifeflow.entity.User;
import com.lifeflow.enums.BloodGroup;
import com.lifeflow.enums.UnitStatus;
import com.lifeflow.exception.BusinessRuleException;
import com.lifeflow.exception.DuplicateResourceException;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.BloodInventoryRepository;
import com.lifeflow.repository.InventoryTransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InventoryServiceTest {

    @Mock private BloodInventoryRepository inventoryRepository;
    @Mock private InventoryTransactionRepository transactionRepository;
    @Mock private AuditLogService auditLogService;

    private InventoryService inventoryService;
    private User admin;

    @BeforeEach
    void setUp() {
        inventoryService = new InventoryService(
                inventoryRepository, transactionRepository, new LifeFlowMapper(), auditLogService, 5, 7);
        admin = new User();
        admin.setId(1L);
        admin.setEmail("admin@lifeflow.org");
        admin.setFullName("Admin");
    }

    @Test
    void addUnit_ExpiredDate_ThrowsBusinessRuleException() {
        var req = new InventoryDtos.InventoryUnitCreateRequest(
                "LF-EXP-001", "O+", 450,
                LocalDate.now().minusDays(50),
                LocalDate.now().minusDays(1),
                "Cold Bank A-1", true
        );
        when(inventoryRepository.existsByUnitCodeIgnoreCase("LF-EXP-001")).thenReturn(false);

        assertThrows(BusinessRuleException.class, () -> inventoryService.addUnit(req, admin));
        verify(inventoryRepository, never()).save(any());
    }

    @Test
    void addUnit_DuplicateCode_ThrowsDuplicateException() {
        var req = new InventoryDtos.InventoryUnitCreateRequest(
                "LF-DUP-001", "A+", 450,
                LocalDate.now(),
                LocalDate.now().plusDays(35),
                "Cold Bank A-1", true
        );
        when(inventoryRepository.existsByUnitCodeIgnoreCase("LF-DUP-001")).thenReturn(true);

        assertThrows(DuplicateResourceException.class, () -> inventoryService.addUnit(req, admin));
    }

    @Test
    void updateUnitStatus_IssuedUnit_CannotBeModified() {
        BloodInventory unit = new BloodInventory();
        unit.setId(5L);
        unit.setUnitCode("LF-00005");
        unit.setBloodGroup(BloodGroup.O_POS);
        unit.setStatus(UnitStatus.ISSUED);
        unit.setExpirationDate(LocalDate.now().plusDays(20));

        when(inventoryRepository.findById(5L)).thenReturn(Optional.of(unit));

        assertThrows(BusinessRuleException.class, () ->
                inventoryService.updateUnitStatus(5L,
                        new InventoryDtos.InventoryUnitStatusUpdateRequest(UnitStatus.AVAILABLE, "Attempt revert"),
                        admin));
    }
}
