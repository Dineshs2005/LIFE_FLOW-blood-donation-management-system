package com.lifeflow.service;

import com.lifeflow.dto.AppointmentDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.*;
import com.lifeflow.enums.AppointmentStatus;
import com.lifeflow.enums.TransactionType;
import com.lifeflow.enums.UnitStatus;
import com.lifeflow.exception.BusinessRuleException;
import com.lifeflow.exception.ResourceNotFoundException;
import com.lifeflow.exception.UnauthorizedAccessException;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.BloodDonationRepository;
import com.lifeflow.repository.BloodInventoryRepository;
import com.lifeflow.repository.DonationAppointmentRepository;
import com.lifeflow.repository.DonorRepository;
import com.lifeflow.repository.InventoryTransactionRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
public class AppointmentService {

    private final DonationAppointmentRepository appointmentRepository;
    private final BloodDonationRepository donationRepository;
    private final BloodInventoryRepository inventoryRepository;
    private final InventoryTransactionRepository transactionRepository;
    private final DonorRepository donorRepository;
    private final DonorService donorService;
    private final LifeFlowMapper mapper;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public AppointmentService(
            DonationAppointmentRepository appointmentRepository,
            BloodDonationRepository donationRepository,
            BloodInventoryRepository inventoryRepository,
            InventoryTransactionRepository transactionRepository,
            DonorRepository donorRepository,
            DonorService donorService,
            LifeFlowMapper mapper,
            NotificationService notificationService,
            AuditLogService auditLogService) {
        this.appointmentRepository = appointmentRepository;
        this.donationRepository = donationRepository;
        this.inventoryRepository = inventoryRepository;
        this.transactionRepository = transactionRepository;
        this.donorRepository = donorRepository;
        this.donorService = donorService;
        this.mapper = mapper;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
    }

    @Transactional
    public AppointmentDtos.AppointmentDto createAppointment(User user, AppointmentDtos.AppointmentCreateRequest req) {
        Donor donor = donorService.getDonorByUser(user);
        AuthService.evaluateDonorEligibility(donor);
        if (!donor.isEligible()) {
            throw new BusinessRuleException("Donor is currently ineligible: " + donor.getEligibilityNotes());
        }

        DonationAppointment appointment = new DonationAppointment();
        appointment.setDonor(donor);
        appointment.setScheduledAt(req.scheduledAt());
        appointment.setCenterName(req.centerName().trim());
        appointment.setNotes(req.notes());
        appointment.setStatus(AppointmentStatus.SCHEDULED);

        DonationAppointment saved = appointmentRepository.save(appointment);
        notificationService.notifyUser(user, "Appointment Scheduled",
                "Your blood donation appointment at " + saved.getCenterName() + " is confirmed for " + saved.getScheduledAt() + ".",
                "APPOINTMENT");
        auditLogService.log(user, "APPOINTMENT_CREATED", "DonationAppointment", String.valueOf(saved.getId()),
                "Scheduled donation at " + saved.getCenterName());
        return mapper.toAppointmentDto(saved);
    }

    @Transactional(readOnly = true)
    public List<AppointmentDtos.AppointmentDto> getMyAppointments(User user) {
        Donor donor = donorService.getDonorByUser(user);
        return appointmentRepository.findByDonorIdOrderByScheduledAtDesc(donor.getId())
                .stream()
                .map(mapper::toAppointmentDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<AppointmentDtos.AppointmentDto> getAllAppointments(Pageable pageable) {
        Page<AppointmentDtos.AppointmentDto> page = appointmentRepository.findAllByOrderByScheduledAtDesc(pageable)
                .map(mapper::toAppointmentDto);
        return mapper.toPageResponse(page);
    }

    @Transactional
    public AppointmentDtos.AppointmentDto updateAppointmentStatus(
            Long appointmentId, AppointmentDtos.AppointmentStatusUpdateRequest req, User admin) {
        DonationAppointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));

        if (appointment.getStatus() != AppointmentStatus.SCHEDULED) {
            throw new BusinessRuleException("Only SCHEDULED appointments can be updated");
        }

        appointment.setStatus(req.status());
        DonationAppointment saved = appointmentRepository.save(appointment);

        if (req.status() == AppointmentStatus.COMPLETED) {
            double hb = req.hemoglobinLevel() != null ? req.hemoglobinLevel() : 13.5;
            if (hb < 12.5) {
                throw new BusinessRuleException("Hemoglobin level must be at least 12.5 g/dL for blood collection");
            }
            int volumeMl = req.volumeMl() != null ? req.volumeMl() : 450;
            String storage = (req.storageLocation() != null && !req.storageLocation().isBlank())
                    ? req.storageLocation().trim() : "Cold Bank A-1";

            Donor donor = appointment.getDonor();
            LocalDate today = LocalDate.now();

            BloodDonation donation = new BloodDonation();
            donation.setDonor(donor);
            donation.setAppointment(saved);
            donation.setBloodGroup(donor.getBloodGroup());
            donation.setVolumeMl(volumeMl);
            donation.setHemoglobinLevel(hb);
            donation.setDonationDate(today);
            donation.setVerified(true);
            donation.setVerifiedBy(admin);
            donation.setCertificateCode("CERT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
            donation = donationRepository.save(donation);

            donor.setLastDonationDate(today);
            AuthService.evaluateDonorEligibility(donor);
            donorRepository.save(donor);

            BloodInventory unit = new BloodInventory();
            unit.setUnitCode("LF-" + donor.getBloodGroup().name().replace("_", "") + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
            unit.setDonation(donation);
            unit.setBloodGroup(donor.getBloodGroup());
            unit.setStatus(UnitStatus.AVAILABLE);
            unit.setVolumeMl(volumeMl);
            unit.setCollectionDate(today);
            unit.setExpirationDate(today.plusDays(42));
            unit.setStorageLocation(storage);
            unit.setVerified(true);
            unit = inventoryRepository.save(unit);

            InventoryTransaction tx = new InventoryTransaction();
            tx.setInventoryUnit(unit);
            tx.setPerformedBy(admin);
            tx.setTransactionType(TransactionType.ADDED);
            tx.setNotes("Verified blood donation #" + donation.getId() + " (" + donation.getCertificateCode() + ")");
            transactionRepository.save(tx);

            notificationService.notifyUser(donor.getUser(), "Donation Verified & Certificate Ready",
                    "Thank you! Your " + donor.getBloodGroup().getDisplayName() + " donation has been verified. Certificate: " + donation.getCertificateCode(),
                    "DONATION");
            auditLogService.log(admin, "DONATION_VERIFIED", "BloodDonation", String.valueOf(donation.getId()),
                    "Verified donation and created blood unit " + unit.getUnitCode());
        } else {
            auditLogService.log(admin, "APPOINTMENT_STATUS_UPDATED", "DonationAppointment", String.valueOf(appointmentId),
                    "Updated appointment status to " + req.status());
        }

        return mapper.toAppointmentDto(saved);
    }

    @Transactional
    public void cancelMyAppointment(Long appointmentId, User user) {
        DonationAppointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));

        Donor donor = donorService.getDonorByUser(user);
        if (!appointment.getDonor().getId().equals(donor.getId())) {
            throw new UnauthorizedAccessException("You may only cancel your own appointments");
        }
        if (appointment.getStatus() != AppointmentStatus.SCHEDULED) {
            throw new BusinessRuleException("Only scheduled appointments can be cancelled");
        }
        appointment.setStatus(AppointmentStatus.CANCELLED);
        appointmentRepository.save(appointment);
        auditLogService.log(user, "APPOINTMENT_CANCELLED", "DonationAppointment", String.valueOf(appointmentId),
                "Donor cancelled pending appointment");
    }
}
