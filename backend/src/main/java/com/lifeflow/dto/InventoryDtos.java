package com.lifeflow.dto;

import com.lifeflow.enums.TransactionType;
import com.lifeflow.enums.UnitStatus;
import jakarta.validation.constraints.*;

import java.time.Instant;
import java.time.LocalDate;

public final class InventoryDtos {

    private InventoryDtos() {}

    public record InventoryUnitCreateRequest(
            @NotBlank @Size(max = 40) String unitCode,
            @NotBlank String bloodGroup,
            @Min(250) @Max(550) int volumeMl,
            @NotNull LocalDate collectionDate,
            @NotNull LocalDate expirationDate,
            @NotBlank @Size(max = 80) String storageLocation,
            boolean verified
    ) {}

    public record InventoryUnitStatusUpdateRequest(
            @NotNull UnitStatus status,
            @Size(max = 255) String notes
    ) {}

    public record InventoryUnitDto(
            Long id,
            String unitCode,
            String bloodGroup,
            UnitStatus status,
            int volumeMl,
            LocalDate collectionDate,
            LocalDate expirationDate,
            String storageLocation,
            boolean verified,
            boolean expiringSoon
    ) {}

    public record BloodGroupSummaryDto(
            String bloodGroup,
            long availableUnits,
            long reservedUnits,
            long issuedUnits,
            long expiredUnits,
            long quarantinedUnits,
            boolean lowStock
    ) {}

    public record InventoryTransactionDto(
            Long id,
            String unitCode,
            String bloodGroup,
            TransactionType transactionType,
            String requestCode,
            String performedByName,
            String notes,
            Instant createdAt
    ) {}
}
