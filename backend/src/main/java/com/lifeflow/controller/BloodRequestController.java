package com.lifeflow.controller;

import com.lifeflow.dto.PageResponse;
import com.lifeflow.dto.RequestDtos;
import com.lifeflow.entity.User;
import com.lifeflow.enums.RequestStatus;
import com.lifeflow.enums.UrgencyLevel;
import com.lifeflow.service.AuthService;
import com.lifeflow.service.BloodRequestService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/requests")
@Tag(name = "Blood Requests", description = "Hospital blood request submission, review, unit reservation, clinical verification, issuance, and cancellation")
public class BloodRequestController {

    private final BloodRequestService requestService;
    private final AuthService authService;

    public BloodRequestController(BloodRequestService requestService, AuthService authService) {
        this.requestService = requestService;
        this.authService = authService;
    }

    @PostMapping
    @PreAuthorize("hasRole('HOSPITAL')")
    @Operation(summary = "Submit a new blood request (Approved Hospital)")
    public ResponseEntity<RequestDtos.BloodRequestDto> createRequest(
            Authentication authentication,
            @Valid @RequestBody RequestDtos.BloodRequestCreateRequest req) {
        User hospitalUser = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(requestService.createRequest(hospitalUser, req));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "List all hospital blood requests prioritized by urgency (Admin)")
    public ResponseEntity<PageResponse<RequestDtos.BloodRequestDto>> getAllRequests(
            @RequestParam(required = false) RequestStatus status,
            @RequestParam(required = false) UrgencyLevel urgency,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        return ResponseEntity.ok(requestService.getAllRequests(status, urgency, search, PageRequest.of(page, size)));
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('HOSPITAL')")
    @Operation(summary = "List blood requests submitted by current hospital")
    public ResponseEntity<PageResponse<RequestDtos.BloodRequestDto>> getMyRequests(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        User hospitalUser = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(requestService.getMyRequests(hospitalUser, PageRequest.of(page, size)));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'HOSPITAL')")
    @Operation(summary = "Get blood request details including allocated blood units")
    public ResponseEntity<RequestDtos.BloodRequestDto> getById(
            @PathVariable Long id,
            Authentication authentication) {
        User currentUser = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(requestService.getRequestById(id, currentUser));
    }

    @PatchMapping("/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Approve request and atomically reserve matching blood units (Admin)")
    public ResponseEntity<RequestDtos.BloodRequestDto> approveAndReserve(
            @PathVariable Long id,
            @RequestBody(required = false) RequestDtos.BloodRequestApproveRequest req,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(requestService.approveAndReserve(id, req, admin));
    }

    @PatchMapping("/{id}/reject")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Reject a pending blood request with reason (Admin)")
    public ResponseEntity<RequestDtos.BloodRequestDto> rejectRequest(
            @PathVariable Long id,
            @Valid @RequestBody RequestDtos.BloodRequestRejectRequest req,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(requestService.rejectRequest(id, req, admin));
    }

    @PatchMapping("/{id}/issue")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Record clinical crossmatch verification and issue reserved units (Admin)")
    public ResponseEntity<RequestDtos.BloodRequestDto> issueRequest(
            @PathVariable Long id,
            @Valid @RequestBody RequestDtos.BloodRequestIssueRequest req,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(requestService.issueRequest(id, req, admin));
    }

    @PatchMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN', 'HOSPITAL')")
    @Operation(summary = "Cancel request and release any reserved blood units back to inventory")
    public ResponseEntity<RequestDtos.BloodRequestDto> cancelRequest(
            @PathVariable Long id,
            Authentication authentication) {
        User currentUser = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(requestService.cancelRequest(id, currentUser));
    }
}
