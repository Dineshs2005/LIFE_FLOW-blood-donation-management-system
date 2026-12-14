package com.lifeflow.controller;

import com.lifeflow.entity.User;
import com.lifeflow.service.AuthService;
import com.lifeflow.service.ReportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
@Tag(name = "Reports", description = "Downloadable CSV reports and JdbcTemplate blood bank fulfillment analytics")
public class ReportController {

    private final ReportService reportService;
    private final AuthService authService;

    public ReportController(ReportService reportService, AuthService authService) {
        this.reportService = reportService;
        this.authService = authService;
    }

    @GetMapping(value = "/inventory/csv", produces = "text/csv")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Download blood inventory CSV report (Admin)")
    public ResponseEntity<String> exportInventoryCsv() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=lifeflow-inventory.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(reportService.exportInventoryCsv());
    }

    @GetMapping(value = "/requests/csv", produces = "text/csv")
    @PreAuthorize("hasAnyRole('ADMIN', 'HOSPITAL')")
    @Operation(summary = "Download blood requests CSV report")
    public ResponseEntity<String> exportRequestsCsv(Authentication authentication) {
        User currentUser = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=lifeflow-requests.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(reportService.exportRequestsCsv(currentUser));
    }

    @GetMapping(value = "/donations/csv", produces = "text/csv")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Download blood donations CSV report (Admin)")
    public ResponseEntity<String> exportDonationsCsv() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=lifeflow-donations.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(reportService.exportDonationsCsv());
    }

    @GetMapping("/fulfillment")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Get blood group fulfillment analytics via JdbcTemplate (Admin)")
    public ResponseEntity<List<Map<String, Object>>> getFulfillmentReport() {
        return ResponseEntity.ok(reportService.getFulfillmentSummary());
    }
}
