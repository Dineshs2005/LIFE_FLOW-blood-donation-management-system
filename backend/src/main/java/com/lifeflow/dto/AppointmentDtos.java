package com.lifeflow.dto;

import com.lifeflow.enums.AppointmentStatus;
import jakarta.validation.constraints.*;

import java.time.LocalDateTime;

public final class AppointmentDtos {

    private AppointmentDtos() {}

    public record AppointmentCreateRequest(
            @NotNull @Future LocalDateTime scheduledAt,
            @NotBlank @Size(max = 150) String centerName,
            @Size(max = 255) String notes
    ) {}

    public record AppointmentStatusUpdateRequest(
            @NotNull AppointmentStatus status,
            @DecimalMin("11.0") @DecimalMax("20.0") Double hemoglobinLevel,
            @Min(350) @Max(500) Integer volumeMl,
            @Size(max = 80) String storageLocation
    ) {}

    public record AppointmentDto(
            Long id,
            Long donorId,
            String donorName,
            String donorBloodGroup,
            LocalDateTime scheduledAt,
            String centerName,
            AppointmentStatus status,
            String notes
    ) {}
}
