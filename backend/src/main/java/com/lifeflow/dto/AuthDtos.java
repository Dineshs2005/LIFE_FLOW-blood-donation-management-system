package com.lifeflow.dto;

import com.lifeflow.enums.Role;
import jakarta.validation.constraints.*;

import java.time.LocalDate;

public final class AuthDtos {

    private AuthDtos() {}

    public record DonorRegisterRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8, max = 100) String password,
            @NotBlank String bloodGroup,
            @NotBlank @Size(min = 7, max = 25) String phone,
            @NotNull @Past LocalDate dateOfBirth,
            @DecimalMin("45.0") @DecimalMax("250.0") double weightKg,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 255) String address,
            boolean hasRecentIllness,
            boolean hasChronicCondition
    ) {}

    public record HospitalRegisterRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8, max = 100) String password,
            @NotBlank @Size(min = 3, max = 160) String hospitalName,
            @NotBlank @Size(min = 4, max = 80) String licenseNumber,
            @NotBlank @Size(min = 7, max = 25) String phone,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 255) String address,
            @NotBlank @Size(max = 120) String contactPerson
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record UserSummaryDto(
            Long id,
            String fullName,
            String email,
            Role role,
            boolean active,
            String bloodGroup,
            String hospitalName,
            String hospitalApprovalStatus
    ) {}

    public record AuthResponse(
            String token,
            String tokenType,
            long expiresInMs,
            UserSummaryDto user
    ) {}
}
