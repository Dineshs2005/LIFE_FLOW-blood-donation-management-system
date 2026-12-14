package com.lifeflow.controller;

import com.lifeflow.dto.DashboardDtos;
import com.lifeflow.entity.User;
import com.lifeflow.service.AuthService;
import com.lifeflow.service.DashboardService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
@Tag(name = "Dashboards", description = "Dynamic analytics dashboards for Admin, Donor, and Hospital roles")
public class DashboardController {

    private final DashboardService dashboardService;
    private final AuthService authService;

    public DashboardController(DashboardService dashboardService, AuthService authService) {
        this.dashboardService = dashboardService;
        this.authService = authService;
    }

    @GetMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Get real-time administrator analytics dashboard")
    public ResponseEntity<DashboardDtos.AdminDashboardDto> getAdminDashboard() {
        return ResponseEntity.ok(dashboardService.getAdminDashboard());
    }

    @GetMapping("/donor")
    @PreAuthorize("hasRole('DONOR')")
    @Operation(summary = "Get donor personal dashboard")
    public ResponseEntity<DashboardDtos.DonorDashboardDto> getDonorDashboard(Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(dashboardService.getDonorDashboard(user));
    }

    @GetMapping("/hospital")
    @PreAuthorize("hasRole('HOSPITAL')")
    @Operation(summary = "Get hospital operations dashboard")
    public ResponseEntity<DashboardDtos.HospitalDashboardDto> getHospitalDashboard(Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(dashboardService.getHospitalDashboard(user));
    }
}
