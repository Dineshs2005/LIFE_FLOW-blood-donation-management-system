package com.lifeflow.controller;

import com.lifeflow.dto.HospitalDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.User;
import com.lifeflow.enums.HospitalApprovalStatus;
import com.lifeflow.service.AuthService;
import com.lifeflow.service.HospitalService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/hospitals")
@Tag(name = "Hospitals", description = "Hospital directory, profile management, and administrator approval workflow")
public class HospitalController {

    private final HospitalService hospitalService;
    private final AuthService authService;

    public HospitalController(HospitalService hospitalService, AuthService authService) {
        this.hospitalService = hospitalService;
        this.authService = authService;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Search registered hospitals (Admin)")
    public ResponseEntity<PageResponse<HospitalDtos.HospitalProfileDto>> searchHospitals(
            @RequestParam(required = false) HospitalApprovalStatus status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size) {
        return ResponseEntity.ok(hospitalService.searchHospitals(
                status, search, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))));
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('HOSPITAL')")
    @Operation(summary = "Get current hospital profile")
    public ResponseEntity<HospitalDtos.HospitalProfileDto> getMyProfile(Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(hospitalService.getMyProfile(user));
    }

    @PutMapping("/me")
    @PreAuthorize("hasRole('HOSPITAL')")
    @Operation(summary = "Update current hospital profile")
    public ResponseEntity<HospitalDtos.HospitalProfileDto> updateMyProfile(
            Authentication authentication,
            @Valid @RequestBody HospitalDtos.HospitalUpdateRequest req) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(hospitalService.updateMyProfile(user, req));
    }

    @PatchMapping("/{id}/approval")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Approve or reject a hospital registration (Admin)")
    public ResponseEntity<HospitalDtos.HospitalProfileDto> updateApproval(
            @PathVariable Long id,
            @Valid @RequestBody HospitalDtos.HospitalApprovalRequest req,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(hospitalService.updateApprovalStatus(id, req.approvalStatus(), admin));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Activate or deactivate a hospital account (Admin)")
    public ResponseEntity<HospitalDtos.HospitalProfileDto> toggleActive(
            @PathVariable Long id,
            @RequestBody Map<String, Boolean> body,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        boolean active = Boolean.TRUE.equals(body.get("active"));
        return ResponseEntity.ok(hospitalService.toggleActive(id, active, admin));
    }
}
