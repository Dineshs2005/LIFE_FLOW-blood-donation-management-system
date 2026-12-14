package com.lifeflow.dto;

import com.lifeflow.enums.RequestStatus;
import com.lifeflow.enums.UrgencyLevel;
import jakarta.validation.constraints.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class RequestDtos {

    private RequestDtos() {}

    public record BloodRequestCreateRequest(
            @NotBlank String bloodGroup,
            @Min(1) @Max(20) int unitsRequested,
            @NotNull UrgencyLevel urgency,
            @NotBlank @Size(max = 80) String patientReference,
            @NotBlank @Size(max = 255) String clinicalIndication,
            @NotNull @FutureOrPresent LocalDate requiredByDate
    ) {}

    public record BloodRequestApproveRequest(
            @Size(max = 255) String clinicalVerificationNotes
    ) {}

    public record BloodRequestRejectRequest(
            @NotBlank @Size(max = 255) String rejectionReason
    ) {}

    public record BloodRequestIssueRequest(
            boolean crossmatchVerified,
            @NotBlank @Size(max = 255) String clinicalVerificationNotes
    ) {}

    public record AllocatedUnitDto(
            Long unitId,
            String unitCode,
            String bloodGroup,
            LocalDate expirationDate,
            String allocationStatus
    ) {}

    public record BloodRequestDto(
            Long id,
            String requestCode,
            Long hospitalId,
            String hospitalName,
            String bloodGroup,
            int unitsRequested,
            UrgencyLevel urgency,
            RequestStatus status,
            String patientReference,
            String clinicalIndication,
            LocalDate requiredByDate,
            boolean crossmatchVerified,
            String clinicalVerificationNotes,
            String reviewedByName,
            Instant reviewedAt,
            String rejectionReason,
            Instant createdAt,
            List<AllocatedUnitDto> allocatedUnits
    ) {}
}
