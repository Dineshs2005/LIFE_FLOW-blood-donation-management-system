package com.lifeflow.controller;

import com.lifeflow.dto.AuthDtos;
import com.lifeflow.entity.User;
import com.lifeflow.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentication", description = "Donor/Hospital registration, JWT login, session profile, and logout")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register/donor")
    @Operation(summary = "Register a new voluntary blood donor account")
    public ResponseEntity<AuthDtos.AuthResponse> registerDonor(@Valid @RequestBody AuthDtos.DonorRegisterRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.registerDonor(req));
    }

    @PostMapping("/register/hospital")
    @Operation(summary = "Register a hospital account pending administrator approval")
    public ResponseEntity<AuthDtos.AuthResponse> registerHospital(@Valid @RequestBody AuthDtos.HospitalRegisterRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.registerHospital(req));
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate with email and password to receive a Bearer JWT")
    public ResponseEntity<AuthDtos.AuthResponse> login(@Valid @RequestBody AuthDtos.LoginRequest req) {
        return ResponseEntity.ok(authService.login(req));
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke the active Bearer JWT token")
    public ResponseEntity<Map<String, String>> logout(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            Authentication authentication) {
        User user = authentication != null ? authService.getUserByEmail(authentication.getName()) : null;
        authService.logout(authHeader, user);
        return ResponseEntity.ok(Map.of("message", "Logged out successfully"));
    }

    @GetMapping("/me")
    @Operation(summary = "Get the currently authenticated user profile summary")
    public ResponseEntity<AuthDtos.UserSummaryDto> me(Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(authService.buildUserSummary(user));
    }
}
