package com.lifeflow.service;

import com.lifeflow.dto.InventoryDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.BloodInventory;
import com.lifeflow.entity.InventoryTransaction;
import com.lifeflow.entity.User;
import com.lifeflow.enums.BloodGroup;
import com.lifeflow.enums.TransactionType;
import com.lifeflow.enums.UnitStatus;
import com.lifeflow.exception.BusinessRuleException;
import com.lifeflow.exception.DuplicateResourceException;
import com.lifeflow.exception.ResourceNotFoundException;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.BloodInventoryRepository;
import com.lifeflow.repository.InventoryTransactionRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

@Service
public class InventoryService {

    private final BloodInventoryRepository inventoryRepository;
    private final InventoryTransactionRepository transactionRepository;
    private final LifeFlowMapper mapper;
    private final AuditLogService auditLogService;
    private final int lowStockThreshold;
    private final int expiringDaysThreshold;

    public InventoryService(
            BloodInventoryRepository inventoryRepository,
            InventoryTransactionRepository transactionRepository,
            LifeFlowMapper mapper,
            AuditLogService auditLogService,
            @Value("${lifeflow.inventory.low-stock-threshold:5}") int lowStockThreshold,
            @Value("${lifeflow.inventory.expiring-days-threshold:7}") int expiringDaysThreshold) {
        this.inventoryRepository = inventoryRepository;
        this.transactionRepository = transactionRepository;
        this.mapper = mapper;
        this.auditLogService = auditLogService;
        this.lowStockThreshold = lowStockThreshold;
        this.expiringDaysThreshold = expiringDaysThreshold;
    }

    @Transactional(readOnly = true)
    public PageResponse<InventoryDtos.InventoryUnitDto> searchUnits(
            String bloodGroup, UnitStatus status, String search, Pageable pageable) {
        BloodGroup bg = (bloodGroup != null && !bloodGroup.isBlank()) ? BloodGroup.fromValue(bloodGroup) : null;
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        Page<InventoryDtos.InventoryUnitDto> page = inventoryRepository.searchUnits(bg, status, cleanSearch, pageable)
                .map(u -> mapper.toInventoryUnitDto(u, expiringDaysThreshold));
        return mapper.toPageResponse(page);
    }

    @Transactional(readOnly = true)
    public List<InventoryDtos.BloodGroupSummaryDto> getSummary() {
        LocalDate today = LocalDate.now();
        return Arrays.stream(BloodGroup.values())
                .map(bg -> {
                    long available = inventoryRepository
                            .countByBloodGroupAndStatusAndVerifiedTrueAndExpirationDateGreaterThanEqual(
                                    bg, UnitStatus.AVAILABLE, today);
                    long reserved = inventoryRepository.countByBloodGroupAndStatus(bg, UnitStatus.RESERVED);
                    long issued = inventoryRepository.countByBloodGroupAndStatus(bg, UnitStatus.ISSUED);
                    long expired = inventoryRepository.countByBloodGroupAndStatus(bg, UnitStatus.EXPIRED);
                    long quarantined = inventoryRepository.countByBloodGroupAndStatus(bg, UnitStatus.QUARANTINED);
                    return new InventoryDtos.BloodGroupSummaryDto(
                            bg.getDisplayName(),
                            available,
                            reserved,
                            issued,
                            expired,
                            quarantined,
                            available < lowStockThreshold
                    );
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InventoryDtos.InventoryUnitDto> getUnitsByGroup(String bloodGroup) {
        BloodGroup bg = BloodGroup.fromValue(bloodGroup);
        return inventoryRepository
                .findByBloodGroupAndStatusAndVerifiedTrueAndExpirationDateGreaterThanEqualOrderByExpirationDateAsc(
                        bg, UnitStatus.AVAILABLE, LocalDate.now())
                .stream()
                .map(u -> mapper.toInventoryUnitDto(u, expiringDaysThreshold))
                .toList();
    }

    @Transactional
    public InventoryDtos.InventoryUnitDto addUnit(InventoryDtos.InventoryUnitCreateRequest req, User admin) {
        String code = req.unitCode().trim().toUpperCase();
        if (inventoryRepository.existsByUnitCodeIgnoreCase(code)) {
            throw new DuplicateResourceException("Blood unit code already exists: " + code);
        }
        if (req.expirationDate().isBefore(LocalDate.now())) {
            throw new BusinessRuleException("Cannot register an already expired blood unit");
        }
        if (req.expirationDate().isBefore(req.collectionDate())) {
            throw new BusinessRuleException("Expiration date cannot precede collection date");
        }

        BloodInventory unit = new BloodInventory();
        unit.setUnitCode(code);
        unit.setBloodGroup(BloodGroup.fromValue(req.bloodGroup()));
        unit.setStatus(UnitStatus.AVAILABLE);
        unit.setVolumeMl(req.volumeMl());
        unit.setCollectionDate(req.collectionDate());
        unit.setExpirationDate(req.expirationDate());
        unit.setStorageLocation(req.storageLocation().trim());
        unit.setVerified(req.verified());

        BloodInventory saved = inventoryRepository.save(unit);

        InventoryTransaction tx = new InventoryTransaction();
        tx.setInventoryUnit(saved);
        tx.setPerformedBy(admin);
        tx.setTransactionType(TransactionType.ADDED);
        tx.setNotes("Manual blood bank unit intake (" + saved.getStorageLocation() + ")");
        transactionRepository.save(tx);

        auditLogService.log(admin, "INVENTORY_UNIT_ADDED", "BloodInventory", String.valueOf(saved.getId()),
                "Added blood unit " + saved.getUnitCode() + " (" + saved.getBloodGroup().getDisplayName() + ")");

        return mapper.toInventoryUnitDto(saved, expiringDaysThreshold);
    }

    @Transactional
    public InventoryDtos.InventoryUnitDto updateUnitStatus(
            Long unitId, InventoryDtos.InventoryUnitStatusUpdateRequest req, User admin) {
        BloodInventory unit = inventoryRepository.findById(unitId)
                .orElseThrow(() -> new ResourceNotFoundException("Blood unit not found"));

        if (unit.getStatus() == UnitStatus.ISSUED) {
            throw new BusinessRuleException("Issued blood units cannot be modified");
        }
        if (unit.getStatus() == UnitStatus.RESERVED && req.status() == UnitStatus.AVAILABLE) {
            throw new BusinessRuleException("Reserved blood units must be released via request cancellation");
        }
        if (req.status() == UnitStatus.AVAILABLE && unit.getExpirationDate().isBefore(LocalDate.now())) {
            throw new BusinessRuleException("Expired blood units cannot be restored to AVAILABLE");
        }

        unit.setStatus(req.status());
        BloodInventory saved = inventoryRepository.save(unit);

        TransactionType txType = switch (req.status()) {
            case EXPIRED -> TransactionType.EXPIRED;
            case QUARANTINED -> TransactionType.QUARANTINED;
            case AVAILABLE -> TransactionType.RELEASED;
            case RESERVED -> TransactionType.RESERVED;
            case ISSUED -> TransactionType.ISSUED;
        };

        InventoryTransaction tx = new InventoryTransaction();
        tx.setInventoryUnit(saved);
        tx.setPerformedBy(admin);
        tx.setTransactionType(txType);
        tx.setNotes(req.notes() != null ? req.notes() : "Status updated to " + req.status());
        transactionRepository.save(tx);

        auditLogService.log(admin, "INVENTORY_STATUS_UPDATED", "BloodInventory", String.valueOf(unitId),
                "Updated unit " + saved.getUnitCode() + " to " + req.status());
        return mapper.toInventoryUnitDto(saved, expiringDaysThreshold);
    }

    @Transactional(readOnly = true)
    public List<InventoryDtos.BloodGroupSummaryDto> getLowStockGroups() {
        return getSummary().stream()
                .filter(InventoryDtos.BloodGroupSummaryDto::lowStock)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InventoryDtos.InventoryUnitDto> getExpiringUnits() {
        LocalDate today = LocalDate.now();
        return inventoryRepository
                .findByStatusAndExpirationDateBetween(UnitStatus.AVAILABLE, today, today.plusDays(expiringDaysThreshold))
                .stream()
                .map(u -> mapper.toInventoryUnitDto(u, expiringDaysThreshold))
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<InventoryDtos.InventoryTransactionDto> getTransactions(Pageable pageable) {
        Page<InventoryDtos.InventoryTransactionDto> page = transactionRepository
                .findAllByOrderByCreatedAtDesc(pageable)
                .map(mapper::toTransactionDto);
        return mapper.toPageResponse(page);
    }
}
