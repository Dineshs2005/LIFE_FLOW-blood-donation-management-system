package com.lifeflow.scheduler;

import com.lifeflow.entity.BloodInventory;
import com.lifeflow.entity.DonationAppointment;
import com.lifeflow.entity.Donor;
import com.lifeflow.entity.InventoryTransaction;
import com.lifeflow.entity.User;
import com.lifeflow.enums.*;
import com.lifeflow.repository.*;
import com.lifeflow.service.AuditLogService;
import com.lifeflow.service.NotificationService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Component
public class BloodBankScheduler {

    private final BloodInventoryRepository inventoryRepository;
    private final InventoryTransactionRepository transactionRepository;
    private final DonationAppointmentRepository appointmentRepository;
    private final DonorRepository donorRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;
    private final int lowStockThreshold;
    private final int expiringDaysThreshold;

    public BloodBankScheduler(
            BloodInventoryRepository inventoryRepository,
            InventoryTransactionRepository transactionRepository,
            DonationAppointmentRepository appointmentRepository,
            DonorRepository donorRepository,
            UserRepository userRepository,
            NotificationService notificationService,
            AuditLogService auditLogService,
            @Value("${lifeflow.inventory.low-stock-threshold:5}") int lowStockThreshold,
            @Value("${lifeflow.inventory.expiring-days-threshold:7}") int expiringDaysThreshold) {
        this.inventoryRepository = inventoryRepository;
        this.transactionRepository = transactionRepository;
        this.appointmentRepository = appointmentRepository;
        this.donorRepository = donorRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
        this.lowStockThreshold = lowStockThreshold;
        this.expiringDaysThreshold = expiringDaysThreshold;
    }

    /**
     * Marks expired units and notifies administrators idempotently.
     */
    @Scheduled(cron = "0 0 * * * *")
    @Transactional
    public void processExpiredUnits() {
        LocalDate today = LocalDate.now();
        List<BloodInventory> expiredCandidates = inventoryRepository.findByStatusInAndExpirationDateBefore(
                List.of(UnitStatus.AVAILABLE, UnitStatus.RESERVED), today);

        if (expiredCandidates.isEmpty()) {
            return;
        }

        List<User> admins = userRepository.findByRole(Role.ADMIN);
        for (BloodInventory unit : expiredCandidates) {
            unit.setStatus(UnitStatus.EXPIRED);
            inventoryRepository.save(unit);

            InventoryTransaction tx = new InventoryTransaction();
            tx.setInventoryUnit(unit);
            tx.setTransactionType(TransactionType.EXPIRED);
            tx.setNotes("Automated expiration check on " + today);
            transactionRepository.save(tx);

            for (User admin : admins) {
                notificationService.notifyUserIdempotent(
                        admin,
                        "Blood Unit Expired: " + unit.getUnitCode(),
                        "Unit " + unit.getUnitCode() + " (" + unit.getBloodGroup().getDisplayName()
                                + ") expired on " + unit.getExpirationDate() + " and was removed from available stock.",
                        "EXPIRATION",
                        "EXPIRED_" + unit.getUnitCode() + "_ADMIN_" + admin.getId()
                );
            }
        }
        auditLogService.log(null, "SCHEDULER_EXPIRED_UNITS", "BloodInventory", "BATCH",
                "Marked " + expiredCandidates.size() + " expired blood units");
    }

    /**
     * Alerts administrators about units expiring within configured threshold days.
     */
    @Scheduled(cron = "0 15 * * * *")
    @Transactional
    public void alertExpiringSoonUnits() {
        LocalDate today = LocalDate.now();
        List<BloodInventory> expiringSoon = inventoryRepository.findByStatusAndExpirationDateBetween(
                UnitStatus.AVAILABLE, today, today.plusDays(expiringDaysThreshold));

        if (expiringSoon.isEmpty()) {
            return;
        }
        List<User> admins = userRepository.findByRole(Role.ADMIN);
        for (BloodInventory unit : expiringSoon) {
            for (User admin : admins) {
                notificationService.notifyUserIdempotent(
                        admin,
                        "Unit Expiring Soon: " + unit.getUnitCode(),
                        "Unit " + unit.getUnitCode() + " (" + unit.getBloodGroup().getDisplayName()
                                + ") expires on " + unit.getExpirationDate() + ".",
                        "EXPIRATION_WARNING",
                        "EXPIRING_" + unit.getUnitCode() + "_" + today + "_ADMIN_" + admin.getId()
                );
            }
        }
    }

    /**
     * Generates idempotent low-stock shortage alerts for admins and eligible matching donors.
     */
    @Scheduled(cron = "0 30 * * * *")
    @Transactional
    public void checkLowStockAndNotify() {
        LocalDate today = LocalDate.now();
        List<User> admins = userRepository.findByRole(Role.ADMIN);

        for (BloodGroup bg : BloodGroup.values()) {
            long available = inventoryRepository
                    .countByBloodGroupAndStatusAndVerifiedTrueAndExpirationDateGreaterThanEqual(
                            bg, UnitStatus.AVAILABLE, today);
            if (available < lowStockThreshold) {
                for (User admin : admins) {
                    notificationService.notifyUserIdempotent(
                            admin,
                            "Low Stock Alert: " + bg.getDisplayName(),
                            bg.getDisplayName() + " available inventory is low (" + available + " units remaining).",
                            "LOW_STOCK",
                            "LOW_STOCK_" + bg.name() + "_" + today + "_ADMIN_" + admin.getId()
                    );
                }
                List<Donor> eligibleDonors = donorRepository.findByBloodGroupAndEligibleTrue(bg);
                for (Donor donor : eligibleDonors) {
                    notificationService.notifyUserIdempotent(
                            donor.getUser(),
                            "Blood Shortage Appeal: " + bg.getDisplayName(),
                            "Regional hospitals need " + bg.getDisplayName()
                                    + " donations. Please consider booking a donation slot if available.",
                            "SHORTAGE_APPEAL",
                            "SHORTAGE_" + bg.name() + "_" + today + "_DONOR_" + donor.getUser().getId()
                    );
                }
            }
        }
    }

    /**
     * Sends reminder notifications for upcoming donation appointments in the next 24 hours.
     */
    @Scheduled(cron = "0 45 * * * *")
    @Transactional
    public void sendUpcomingAppointmentReminders() {
        LocalDateTime now = LocalDateTime.now();
        List<DonationAppointment> upcoming = appointmentRepository
                .findByStatusAndScheduledAtBetweenAndReminderSentFalse(
                        AppointmentStatus.SCHEDULED, now, now.plusHours(24));

        for (DonationAppointment appt : upcoming) {
            notificationService.notifyUserIdempotent(
                    appt.getDonor().getUser(),
                    "Upcoming Donation Appointment Reminder",
                    "Reminder: You have a scheduled blood donation at " + appt.getCenterName()
                            + " on " + appt.getScheduledAt() + ".",
                    "APPOINTMENT_REMINDER",
                    "APPT_REMINDER_" + appt.getId()
            );
            appt.setReminderSent(true);
            appointmentRepository.save(appt);
        }
    }
}
