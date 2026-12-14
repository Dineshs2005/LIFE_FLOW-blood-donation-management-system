package com.lifeflow.service;

import com.lifeflow.dto.AuthDtos;
import com.lifeflow.entity.Donor;
import com.lifeflow.entity.Hospital;
import com.lifeflow.entity.User;
import com.lifeflow.enums.BloodGroup;
import com.lifeflow.enums.HospitalApprovalStatus;
import com.lifeflow.enums.Role;
import com.lifeflow.exception.DuplicateResourceException;
import com.lifeflow.exception.ResourceNotFoundException;
import com.lifeflow.repository.DonorRepository;
import com.lifeflow.repository.HospitalRepository;
import com.lifeflow.repository.UserRepository;
import com.lifeflow.security.JwtService;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.Period;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final DonorRepository donorRepository;
    private final HospitalRepository hospitalRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final AuditLogService auditLogService;
    private final NotificationService notificationService;

    public AuthService(
            UserRepository userRepository,
            DonorRepository donorRepository,
            HospitalRepository hospitalRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtService jwtService,
            AuditLogService auditLogService,
            NotificationService notificationService) {
        this.userRepository = userRepository;
        this.donorRepository = donorRepository;
        this.hospitalRepository = hospitalRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.auditLogService = auditLogService;
        this.notificationService = notificationService;
    }

    @Transactional
    public AuthDtos.AuthResponse registerDonor(AuthDtos.DonorRegisterRequest req) {
        if (userRepository.existsByEmailIgnoreCase(req.email())) {
            throw new DuplicateResourceException("An account with this email already exists");
        }

        User user = new User();
        user.setFullName(req.fullName().trim());
        user.setEmail(req.email().trim().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(Role.DONOR);
        user.setActive(true);
        user = userRepository.save(user);

        Donor donor = new Donor();
        donor.setUser(user);
        donor.setBloodGroup(BloodGroup.fromValue(req.bloodGroup()));
        donor.setPhone(req.phone().trim());
        donor.setDateOfBirth(req.dateOfBirth());
        donor.setWeightKg(req.weightKg());
        donor.setCity(req.city().trim());
        donor.setAddress(req.address().trim());
        donor.setHasRecentIllness(req.hasRecentIllness());
        donor.setHasChronicCondition(req.hasChronicCondition());
        evaluateDonorEligibility(donor);
        donorRepository.save(donor);

        auditLogService.log(user, "DONOR_REGISTERED", "Donor", String.valueOf(donor.getId()),
                "Registered donor with blood group " + donor.getBloodGroup().getDisplayName());
        notificationService.notifyUser(user, "Welcome to LifeFlow",
                "Your donor account is active. You can schedule a blood donation appointment when eligible.",
                "ACCOUNT");

        String token = jwtService.generateToken(user);
        return new AuthDtos.AuthResponse(token, "Bearer", jwtService.getExpirationMs(), buildUserSummary(user));
    }

    @Transactional
    public AuthDtos.AuthResponse registerHospital(AuthDtos.HospitalRegisterRequest req) {
        if (userRepository.existsByEmailIgnoreCase(req.email())) {
            throw new DuplicateResourceException("An account with this email already exists");
        }
        if (hospitalRepository.existsByLicenseNumberIgnoreCase(req.licenseNumber())) {
            throw new DuplicateResourceException("A hospital with this license number is already registered");
        }

        User user = new User();
        user.setFullName(req.fullName().trim());
        user.setEmail(req.email().trim().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(Role.HOSPITAL);
        user.setActive(true);
        user = userRepository.save(user);

        Hospital hospital = new Hospital();
        hospital.setUser(user);
        hospital.setHospitalName(req.hospitalName().trim());
        hospital.setLicenseNumber(req.licenseNumber().trim().toUpperCase());
        hospital.setPhone(req.phone().trim());
        hospital.setCity(req.city().trim());
        hospital.setAddress(req.address().trim());
        hospital.setContactPerson(req.contactPerson().trim());
        hospital.setApprovalStatus(HospitalApprovalStatus.PENDING);
        hospitalRepository.save(hospital);

        auditLogService.log(user, "HOSPITAL_REGISTERED", "Hospital", String.valueOf(hospital.getId()),
                "Hospital registration submitted for approval: " + hospital.getHospitalName());
        notificationService.notifyUser(user, "Hospital Registration Pending",
                "Your hospital account is awaiting blood bank administrator verification before submitting blood requests.",
                "ACCOUNT");

        for (User admin : userRepository.findByRole(Role.ADMIN)) {
            notificationService.notifyUser(admin, "New Hospital Registration",
                    hospital.getHospitalName() + " (" + hospital.getLicenseNumber() + ") requested verification.",
                    "APPROVAL");
        }

        String token = jwtService.generateToken(user);
        return new AuthDtos.AuthResponse(token, "Bearer", jwtService.getExpirationMs(), buildUserSummary(user));
    }

    @Transactional
    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(normalizedEmail, req.password()));

        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new ResourceNotFoundException("User account not found"));

        auditLogService.log(user, "USER_LOGIN", "User", String.valueOf(user.getId()),
                "Authenticated session issued for role " + user.getRole().name());

        String token = jwtService.generateToken(user);
        return new AuthDtos.AuthResponse(token, "Bearer", jwtService.getExpirationMs(), buildUserSummary(user));
    }

    public void logout(String bearerHeader, User user) {
        if (bearerHeader != null && bearerHeader.startsWith("Bearer ")) {
            jwtService.revokeToken(bearerHeader.substring(7));
        }
        if (user != null) {
            auditLogService.log(user, "USER_LOGOUT", "User", String.valueOf(user.getId()), "Session token revoked");
        }
    }

    @Transactional(readOnly = true)
    public User getUserByEmail(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found"));
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserSummaryDto buildUserSummary(User user) {
        String bloodGroup = null;
        String hospitalName = null;
        String hospitalApprovalStatus = null;

        if (user.getRole() == Role.DONOR) {
            Donor donor = donorRepository.findByUserId(user.getId()).orElse(null);
            if (donor != null) {
                bloodGroup = donor.getBloodGroup().getDisplayName();
            }
        } else if (user.getRole() == Role.HOSPITAL) {
            Hospital hospital = hospitalRepository.findByUserId(user.getId()).orElse(null);
            if (hospital != null) {
                hospitalName = hospital.getHospitalName();
                hospitalApprovalStatus = hospital.getApprovalStatus().name();
            }
        }

        return new AuthDtos.UserSummaryDto(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole(),
                user.isActive(),
                bloodGroup,
                hospitalName,
                hospitalApprovalStatus
        );
    }

    public static void evaluateDonorEligibility(Donor donor) {
        int age = Period.between(donor.getDateOfBirth(), LocalDate.now()).getYears();
        if (age < 18 || age > 65) {
            donor.setEligible(false);
            donor.setEligibilityNotes("Donor age must be between 18 and 65 years.");
            return;
        }
        if (donor.getWeightKg() < 50.0) {
            donor.setEligible(false);
            donor.setEligibilityNotes("Minimum weight requirement is 50 kg.");
            return;
        }
        if (donor.isHasRecentIllness()) {
            donor.setEligible(false);
            donor.setEligibilityNotes("Temporarily deferred due to recent acute illness.");
            return;
        }
        if (donor.isHasChronicCondition()) {
            donor.setEligible(false);
            donor.setEligibilityNotes("Deferred pending physician review for chronic medical condition.");
            return;
        }
        if (donor.getLastDonationDate() != null
                && donor.getLastDonationDate().plusDays(56).isAfter(LocalDate.now())) {
            donor.setEligible(false);
            donor.setEligibilityNotes("56-day mandatory whole-blood recovery interval until "
                    + donor.getLastDonationDate().plusDays(56) + ".");
            return;
        }
        donor.setEligible(true);
        donor.setEligibilityNotes("Eligible for whole blood donation.");
    }
}
