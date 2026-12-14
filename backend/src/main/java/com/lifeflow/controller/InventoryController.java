package com.lifeflow.controller;

import com.lifeflow.dto.InventoryDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.User;
import com.lifeflow.enums.BloodGroup;
import com.lifeflow.enums.UnitStatus;
import com.lifeflow.service.AuthService;
import com.lifeflow.service.InventoryService;
import com.lifeflow.validation.BloodCompatibilityValidator;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory")
@Tag(name = "Blood Inventory", description = "Unit-level blood inventory tracking, summaries, expiration monitoring, and educational compatibility")
public class InventoryController {

    private final InventoryService inventoryService;
    private final AuthService authService;
    private final BloodCompatibilityValidator compatibilityValidator;

    public InventoryController(
            InventoryService inventoryService,
            AuthService authService,
            BloodCompatibilityValidator compatibilityValidator) {
        this.inventoryService = inventoryService;
        this.authService = authService;
        this.compatibilityValidator = compatibilityValidator;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'HOSPITAL')")
    @Operation(summary = "Search individual blood units with pagination and filters")
    public ResponseEntity<PageResponse<InventoryDtos.InventoryUnitDto>> searchUnits(
            @RequestParam(required = false) String bloodGroup,
            @RequestParam(required = false) UnitStatus status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        return ResponseEntity.ok(inventoryService.searchUnits(
                bloodGroup, status, search, PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "expirationDate"))));
    }

    @GetMapping("/summary")
    @Operation(summary = "Get real-time blood group availability summary across all 8 ABO/Rh groups")
    public ResponseEntity<List<InventoryDtos.BloodGroupSummaryDto>> getSummary() {
        return ResponseEntity.ok(inventoryService.getSummary());
    }

    @GetMapping("/group/{bloodGroup}")
    @PreAuthorize("hasAnyRole('ADMIN', 'HOSPITAL')")
    @Operation(summary = "List available verified blood units for a specific blood group")
    public ResponseEntity<List<InventoryDtos.InventoryUnitDto>> getByGroup(@PathVariable String bloodGroup) {
        return ResponseEntity.ok(inventoryService.getUnitsByGroup(bloodGroup));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Register a new blood unit into inventory (Admin)")
    public ResponseEntity<InventoryDtos.InventoryUnitDto> addUnit(
            @Valid @RequestBody InventoryDtos.InventoryUnitCreateRequest req,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(inventoryService.addUnit(req, admin));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Update unit status such as QUARANTINED or EXPIRED (Admin)")
    public ResponseEntity<InventoryDtos.InventoryUnitDto> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody InventoryDtos.InventoryUnitStatusUpdateRequest req,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(inventoryService.updateUnitStatus(id, req, admin));
    }

    @GetMapping("/low-stock")
    @PreAuthorize("hasAnyRole('ADMIN', 'HOSPITAL')")
    @Operation(summary = "Get blood groups currently below low-stock threshold")
    public ResponseEntity<List<InventoryDtos.BloodGroupSummaryDto>> getLowStock() {
        return ResponseEntity.ok(inventoryService.getLowStockGroups());
    }

    @GetMapping("/expiring")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "List available blood units expiring within 7 days (Admin)")
    public ResponseEntity<List<InventoryDtos.InventoryUnitDto>> getExpiring() {
        return ResponseEntity.ok(inventoryService.getExpiringUnits());
    }

    @GetMapping("/transactions")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Get paginated inventory transaction ledger (Admin)")
    public ResponseEntity<PageResponse<InventoryDtos.InventoryTransactionDto>> getTransactions(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        return ResponseEntity.ok(inventoryService.getTransactions(PageRequest.of(page, size)));
    }

    @GetMapping("/compatibility")
    @Operation(summary = "Get educational red blood cell compatibility reference")
    public ResponseEntity<Map<String, Object>> getCompatibilityMatrix() {
        Map<String, List<String>> matrix = new LinkedHashMap<>();
        Arrays.stream(BloodGroup.values()).forEach(bg ->
                matrix.put(bg.getDisplayName(), compatibilityValidator.getCompatibleDonorLabels(bg)));
        return ResponseEntity.ok(Map.of(
                "disclaimer", "Educational RBC compatibility reference only. Clinical verification and crossmatching are mandatory before any transfusion.",
                "recipientToCompatibleDonors", matrix
        ));
    }
}
