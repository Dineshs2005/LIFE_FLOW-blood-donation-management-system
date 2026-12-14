package com.lifeflow.service;

import com.lifeflow.dto.AuthDtos;
import com.lifeflow.entity.Donor;
import com.lifeflow.entity.User;
import com.lifeflow.enums.Role;
import com.lifeflow.exception.DuplicateResourceException;
import com.lifeflow.repository.DonorRepository;
import com.lifeflow.repository.HospitalRepository;
import com.lifeflow.repository.UserRepository;
import com.lifeflow.security.JwtService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private DonorRepository donorRepository;
    @Mock private HospitalRepository hospitalRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private JwtService jwtService;
    @Mock private AuditLogService auditLogService;
    @Mock private NotificationService notificationService;

    @InjectMocks
    private AuthService authService;

    @Test
    void registerDonor_Success() {
        var req = new AuthDtos.DonorRegisterRequest(
                "Priya Nair", "priya@lifeflow.org", "Donor@123", "O+",
                "+1-555-0199", LocalDate.of(1996, 5, 20), 62.0,
                "Austin", "123 Elm Street", false, false
        );

        when(userRepository.existsByEmailIgnoreCase("priya@lifeflow.org")).thenReturn(false);
        when(passwordEncoder.encode("Donor@123")).thenReturn("$2a$12$hashed");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(10L);
            return u;
        });
        when(donorRepository.save(any(Donor.class))).thenAnswer(inv -> {
            Donor d = inv.getArgument(0);
            d.setId(20L);
            return d;
        });
        when(jwtService.generateToken(any(User.class))).thenReturn("jwt-token-123");
        when(jwtService.getExpirationMs()).thenReturn(86400000L);

        AuthDtos.AuthResponse res = authService.registerDonor(req);

        assertNotNull(res);
        assertEquals("jwt-token-123", res.token());
        assertEquals(Role.DONOR, res.user().role());
        verify(donorRepository).save(any(Donor.class));
        verify(auditLogService).log(any(User.class), eq("DONOR_REGISTERED"), eq("Donor"), anyString(), anyString());
    }

    @Test
    void registerDonor_DuplicateEmail_ThrowsException() {
        var req = new AuthDtos.DonorRegisterRequest(
                "Duplicate Donor", "dup@lifeflow.org", "Donor@123", "A+",
                "+1-555-0199", LocalDate.of(1995, 1, 10), 65.0,
                "Austin", "45 Oak Ave", false, false
        );

        when(userRepository.existsByEmailIgnoreCase("dup@lifeflow.org")).thenReturn(true);

        assertThrows(DuplicateResourceException.class, () -> authService.registerDonor(req));
        verify(userRepository, never()).save(any());
    }

    @Test
    void login_ValidCredentials_ReturnsToken() {
        User user = new User();
        user.setId(1L);
        user.setFullName("Admin User");
        user.setEmail("admin@lifeflow.org");
        user.setRole(Role.ADMIN);
        user.setActive(true);

        when(userRepository.findByEmailIgnoreCase("admin@lifeflow.org")).thenReturn(Optional.of(user));
        when(jwtService.generateToken(user)).thenReturn("admin-jwt");
        when(jwtService.getExpirationMs()).thenReturn(86400000L);

        AuthDtos.AuthResponse res = authService.login(new AuthDtos.LoginRequest("admin@lifeflow.org", "Admin@123"));

        assertEquals("admin-jwt", res.token());
        assertEquals(Role.ADMIN, res.user().role());
    }

    @Test
    void login_InvalidCredentials_ThrowsBadCredentials() {
        doThrow(new BadCredentialsException("Bad credentials"))
                .when(authenticationManager)
                .authenticate(any(UsernamePasswordAuthenticationToken.class));

        assertThrows(BadCredentialsException.class,
                () -> authService.login(new AuthDtos.LoginRequest("admin@lifeflow.org", "wrong")));
    }
}
