package com.lifeflow.mapper;

import com.lifeflow.dto.*;
import com.lifeflow.entity.*;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

@Component
public class LifeFlowMapper {

    public DonorDtos.DonorProfileDto toDonorDto(Donor donor) {
        User u = donor.getUser();
        return new DonorDtos.DonorProfileDto(
                donor.getId(),
                u.getId(),
                u.getFullName(),
                u.getEmail(),
                donor.getBloodGroup().getDisplayName(),
                donor.getPhone(),
                donor.getDateOfBirth(),
                donor.getWeightKg(),
                donor.getCity(),
                donor.getAddress(),
                donor.getLastDonationDate(),
                donor.isHasRecentIllness(),
                donor.isHasChronicCondition(),
                donor.isEligible(),
                donor.getEligibilityNotes(),
                u.isActive()
        );
    }

    public HospitalDtos.HospitalProfileDto toHospitalDto(Hospital hospital) {
        User u = hospital.getUser();
        return new HospitalDtos.HospitalProfileDto(
                hospital.getId(),
                u.getId(),
                u.getFullName(),
                u.getEmail(),
                hospital.getHospitalName(),
                hospital.getLicenseNumber(),
                hospital.getPhone(),
                hospital.getCity(),
                hospital.getAddress(),
                hospital.getContactPerson(),
                hospital.getApprovalStatus(),
                u.isActive()
        );
    }

    public AppointmentDtos.AppointmentDto toAppointmentDto(DonationAppointment appt) {
        Donor donor = appt.getDonor();
        return new AppointmentDtos.AppointmentDto(
                appt.getId(),
                donor.getId(),
                donor.getUser().getFullName(),
                donor.getBloodGroup().getDisplayName(),
                appt.getScheduledAt(),
                appt.getCenterName(),
                appt.getStatus(),
                appt.getNotes()
        );
    }

    public DonorDtos.BloodDonationDto toDonationDto(BloodDonation donation) {
        return new DonorDtos.BloodDonationDto(
                donation.getId(),
                donation.getDonor().getId(),
                donation.getDonor().getUser().getFullName(),
                donation.getBloodGroup().getDisplayName(),
                donation.getVolumeMl(),
                donation.getHemoglobinLevel(),
                donation.getDonationDate(),
                donation.isVerified(),
                donation.getVerifiedBy() != null ? donation.getVerifiedBy().getFullName() : null,
                donation.getCertificateCode()
        );
    }

    public InventoryDtos.InventoryUnitDto toInventoryUnitDto(BloodInventory unit, int expiringDaysThreshold) {
        LocalDate today = LocalDate.now();
        boolean expiringSoon = unit.getExpirationDate() != null
                && !unit.getExpirationDate().isBefore(today)
                && !unit.getExpirationDate().isAfter(today.plusDays(expiringDaysThreshold));
        return new InventoryDtos.InventoryUnitDto(
                unit.getId(),
                unit.getUnitCode(),
                unit.getBloodGroup().getDisplayName(),
                unit.getStatus(),
                unit.getVolumeMl(),
                unit.getCollectionDate(),
                unit.getExpirationDate(),
                unit.getStorageLocation(),
                unit.isVerified(),
                expiringSoon
        );
    }

    public InventoryDtos.InventoryTransactionDto toTransactionDto(InventoryTransaction tx) {
        return new InventoryDtos.InventoryTransactionDto(
                tx.getId(),
                tx.getInventoryUnit().getUnitCode(),
                tx.getInventoryUnit().getBloodGroup().getDisplayName(),
                tx.getTransactionType(),
                tx.getBloodRequest() != null ? tx.getBloodRequest().getRequestCode() : null,
                tx.getPerformedBy() != null ? tx.getPerformedBy().getFullName() : "System Scheduler",
                tx.getNotes(),
                tx.getCreatedAt()
        );
    }

    public RequestDtos.BloodRequestDto toRequestDto(BloodRequest req, List<BloodRequestAllocation> allocations) {
        List<RequestDtos.AllocatedUnitDto> unitDtos = allocations.stream()
                .map(a -> new RequestDtos.AllocatedUnitDto(
                        a.getInventoryUnit().getId(),
                        a.getInventoryUnit().getUnitCode(),
                        a.getInventoryUnit().getBloodGroup().getDisplayName(),
                        a.getInventoryUnit().getExpirationDate(),
                        a.getAllocationStatus()
                ))
                .toList();

        return new RequestDtos.BloodRequestDto(
                req.getId(),
                req.getRequestCode(),
                req.getHospital().getId(),
                req.getHospital().getHospitalName(),
                req.getBloodGroup().getDisplayName(),
                req.getUnitsRequested(),
                req.getUrgency(),
                req.getStatus(),
                req.getPatientReference(),
                req.getClinicalIndication(),
                req.getRequiredByDate(),
                req.isCrossmatchVerified(),
                req.getClinicalVerificationNotes(),
                req.getReviewedBy() != null ? req.getReviewedBy().getFullName() : null,
                req.getReviewedAt(),
                req.getRejectionReason(),
                req.getCreatedAt(),
                unitDtos
        );
    }

    public DashboardDtos.NotificationDto toNotificationDto(Notification notification) {
        return new DashboardDtos.NotificationDto(
                notification.getId(),
                notification.getTitle(),
                notification.getMessage(),
                notification.getCategory(),
                notification.isRead(),
                notification.getCreatedAt()
        );
    }

    public DashboardDtos.AuditLogDto toAuditLogDto(AuditLog log) {
        return new DashboardDtos.AuditLogDto(
                log.getId(),
                log.getActorEmail(),
                log.getAction(),
                log.getEntityType(),
                log.getEntityId(),
                log.getDetails(),
                log.getCreatedAt()
        );
    }

    public <T> PageResponse<T> toPageResponse(Page<T> page) {
        return new PageResponse<>(
                page.getContent(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.isLast()
        );
    }
}
