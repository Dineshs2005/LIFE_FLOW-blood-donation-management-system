package com.lifeflow.dto;

import com.lifeflow.enums.HospitalApprovalStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class HospitalDtos {

    private HospitalDtos() {}

    public record HospitalProfileDto(
            Long id,
            Long userId,
            String fullName,
            String email,
            String hospitalName,
            String licenseNumber,
            String phone,
            String city,
            String address,
            String contactPerson,
            HospitalApprovalStatus approvalStatus,
            boolean active
    ) {}

    public record HospitalUpdateRequest(
            @NotBlank @Size(min = 3, max = 160) String hospitalName,
            @NotBlank @Size(min = 7, max = 25) String phone,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 255) String address,
            @NotBlank @Size(max = 120) String contactPerson
    ) {}

    public record HospitalApprovalRequest(
            @NotNull HospitalApprovalStatus approvalStatus
    ) {}
}
