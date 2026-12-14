package com.lifeflow.dto;

import jakarta.validation.constraints.*;

import java.time.LocalDate;

public final class DonorDtos {

    private DonorDtos() {}

    public record DonorProfileDto(
            Long id,
            Long userId,
            String fullName,
            String email,
            String bloodGroup,
            String phone,
            LocalDate dateOfBirth,
            double weightKg,
            String city,
            String address,
            LocalDate lastDonationDate,
            boolean hasRecentIllness,
            boolean hasChronicCondition,
            boolean eligible,
            String eligibilityNotes,
            boolean active
    ) {}

    public record DonorUpdateRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank String bloodGroup,
            @NotBlank @Size(min = 7, max = 25) String phone,
            @DecimalMin("40.0") @DecimalMax("250.0") double weightKg,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 255) String address,
            boolean hasRecentIllness,
            boolean hasChronicCondition
    ) {}

    public record BloodDonationDto(
            Long id,
            Long donorId,
            String donorName,
            String bloodGroup,
            int volumeMl,
            double hemoglobinLevel,
            LocalDate donationDate,
            boolean verified,
            String verifiedByName,
            String certificateCode
    ) {}
}
