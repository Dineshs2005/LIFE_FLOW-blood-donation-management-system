package com.lifeflow.controller;

import com.lifeflow.dto.AppointmentDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.User;
import com.lifeflow.service.AppointmentService;
import com.lifeflow.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/appointments")
@Tag(name = "Appointments", description = "Donation appointment scheduling, verification, and cancellation")
public class AppointmentController {

    private final AppointmentService appointmentService;
    private final AuthService authService;

    public AppointmentController(AppointmentService appointmentService, AuthService authService) {
        this.appointmentService = appointmentService;
        this.authService = authService;
    }

    @PostMapping
    @PreAuthorize("hasRole('DONOR')")
    @Operation(summary = "Schedule a new blood donation appointment (Donor)")
    public ResponseEntity<AppointmentDtos.AppointmentDto> createAppointment(
            Authentication authentication,
            @Valid @RequestBody AppointmentDtos.AppointmentCreateRequest req) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(appointmentService.createAppointment(user, req));
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('DONOR')")
    @Operation(summary = "List personal donation appointments (Donor)")
    public ResponseEntity<List<AppointmentDtos.AppointmentDto>> getMyAppointments(Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(appointmentService.getMyAppointments(user));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "List all donation appointments (Admin)")
    public ResponseEntity<PageResponse<AppointmentDtos.AppointmentDto>> getAllAppointments(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size) {
        return ResponseEntity.ok(appointmentService.getAllAppointments(PageRequest.of(page, size)));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Verify completed donation or update appointment status (Admin)")
    public ResponseEntity<AppointmentDtos.AppointmentDto> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody AppointmentDtos.AppointmentStatusUpdateRequest req,
            Authentication authentication) {
        User admin = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(appointmentService.updateAppointmentStatus(id, req, admin));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('DONOR')")
    @Operation(summary = "Cancel a scheduled appointment (Donor)")
    public ResponseEntity<Map<String, String>> cancelAppointment(
            @PathVariable Long id,
            Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        appointmentService.cancelMyAppointment(id, user);
        return ResponseEntity.ok(Map.of("message", "Appointment cancelled"));
    }
}
