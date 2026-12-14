package com.lifeflow.controller;

import com.lifeflow.dto.DonorDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.User;
import com.lifeflow.service.AuthService;
import com.lifeflow.service.DonorService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/donors")
@Tag(name = "Donors", description = "Donor directory, personal donor profile, eligibility, and donation history")
public class DonorController {

    private final DonorService donorService;
    private final AuthService authService;

    public DonorController(DonorService donorService, AuthService authService) {
        this.donorService = donorService;
        this.authService = authService;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Search paginated donor directory (Admin)")
    public ResponseEntity<PageResponse<DonorDtos.DonorProfileDto>> searchDonors(
            @RequestParam(required = false) String bloodGroup,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size) {
        return ResponseEntity.ok(donorService.searchDonors(
                bloodGroup, search, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"))));
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('DONOR')")
    @Operation(summary = "Get current donor profile and eligibility status")
    public ResponseEntity<DonorDtos.DonorProfileDto> getMyProfile(Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(donorService.getMyProfile(user));
    }

    @PutMapping("/me")
    @PreAuthorize("hasRole('DONOR')")
    @Operation(summary = "Update current donor profile and eligibility details")
    public ResponseEntity<DonorDtos.DonorProfileDto> updateMyProfile(
            Authentication authentication,
            @Valid @RequestBody DonorDtos.DonorUpdateRequest req) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(donorService.updateMyProfile(user, req));
    }

    @GetMapping("/me/donations")
    @PreAuthorize("hasRole('DONOR')")
    @Operation(summary = "Get verified donation history and certificates for current donor")
    public ResponseEntity<List<DonorDtos.BloodDonationDto>> getMyDonations(Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(donorService.getMyDonations(user));
    }

    @GetMapping("/donations")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Get all recorded blood donations (Admin)")
    public ResponseEntity<PageResponse<DonorDtos.BloodDonationDto>> getAllDonations(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        return ResponseEntity.ok(donorService.getAllDonations(PageRequest.of(page, size)));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Activate or deactivate a donor account (Admin)")
    public ResponseEntity<DonorDtos.DonorProfileDto> toggleActive(
            @PathVariable Long id,
            @RequestBody Map<String, Boolean> body,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        boolean active = Boolean.TRUE.equals(body.get("active"));
        return ResponseEntity.ok(donorService.toggleActive(id, active, admin));
    }
}
