package com.lifeflow.controller;

import com.lifeflow.dto.DashboardDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.User;
import com.lifeflow.service.AuthService;
import com.lifeflow.service.NotificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/notifications")
@Tag(name = "Notifications", description = "User alerts for shortage appeals, appointments, expirations, and blood requests")
public class NotificationController {

    private final NotificationService notificationService;
    private final AuthService authService;

    public NotificationController(NotificationService notificationService, AuthService authService) {
        this.notificationService = notificationService;
        this.authService = authService;
    }

    @GetMapping
    @Operation(summary = "List notifications for current authenticated user")
    public ResponseEntity<PageResponse<DashboardDtos.NotificationDto>> getMyNotifications(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(notificationService.getMyNotifications(user, PageRequest.of(page, size)));
    }

    @PatchMapping("/{id}/read")
    @Operation(summary = "Mark a notification as read")
    public ResponseEntity<DashboardDtos.NotificationDto> markAsRead(
            @PathVariable Long id,
            Authentication authentication) {
        User user = authService.getUserByEmail(authentication.getName());
        return ResponseEntity.ok(notificationService.markAsRead(id, user));
    }
}
