package com.lifeflow.service;

import com.lifeflow.dto.AppointmentDtos;
import com.lifeflow.entity.*;
import com.lifeflow.enums.AppointmentStatus;
import com.lifeflow.enums.BloodGroup;
import com.lifeflow.enums.Role;
import com.lifeflow.exception.BusinessRuleException;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AppointmentServiceTest {

    @Mock private DonationAppointmentRepository appointmentRepository;
    @Mock private BloodDonationRepository donationRepository;
    @Mock private BloodInventoryRepository inventoryRepository;
    @Mock private InventoryTransactionRepository transactionRepository;
    @Mock private DonorRepository donorRepository;
    @Mock private DonorService donorService;
    @Mock private NotificationService notificationService;
    @Mock private AuditLogService auditLogService;

    private AppointmentService appointmentService;
    private User donorUser;
    private Donor donor;

    @BeforeEach
    void setUp() {
        appointmentService = new AppointmentService(
                appointmentRepository, donationRepository, inventoryRepository,
                transactionRepository, donorRepository, donorService,
                new LifeFlowMapper(), notificationService, auditLogService
        );

        donorUser = new User();
        donorUser.setId(5L);
        donorUser.setFullName("Rohan Patel");
        donorUser.setEmail("rohan@lifeflow.org");
        donorUser.setRole(Role.DONOR);

        donor = new Donor();
        donor.setId(15L);
        donor.setUser(donorUser);
        donor.setBloodGroup(BloodGroup.A_POS);
        donor.setDateOfBirth(LocalDate.of(1995, 3, 10));
        donor.setWeightKg(70.0);
        donor.setEligible(true);
    }

    @Test
    void createAppointment_EligibleDonor_Success() {
        when(donorService.getDonorByUser(donorUser)).thenReturn(donor);
        when(appointmentRepository.save(any(DonationAppointment.class))).thenAnswer(inv -> {
            DonationAppointment appt = inv.getArgument(0);
            appt.setId(99L);
            return appt;
        });

        var res = appointmentService.createAppointment(donorUser,
                new AppointmentDtos.AppointmentCreateRequest(
                        LocalDateTime.now().plusDays(2), "LifeFlow Central Blood Bank", "Morning slot"));

        assertEquals(AppointmentStatus.SCHEDULED, res.status());
        assertEquals("A+", res.donorBloodGroup());
    }

    @Test
    void createAppointment_RecentDonation_ThrowsIneligible() {
        donor.setLastDonationDate(LocalDate.now().minusDays(15));
        when(donorService.getDonorByUser(donorUser)).thenReturn(donor);

        assertThrows(BusinessRuleException.class, () ->
                appointmentService.createAppointment(donorUser,
                        new AppointmentDtos.AppointmentCreateRequest(
                                LocalDateTime.now().plusDays(2), "LifeFlow Central", null)));
    }

    @Test
    void completeAppointment_CreatesDonationAndInventoryUnit() {
        User admin = new User();
        admin.setId(1L);
        admin.setFullName("Dr. Vance");
        admin.setEmail("admin@lifeflow.org");

        DonationAppointment appt = new DonationAppointment();
        appt.setId(99L);
        appt.setDonor(donor);
        appt.setScheduledAt(LocalDateTime.now());
        appt.setCenterName("LifeFlow Central");
        appt.setStatus(AppointmentStatus.SCHEDULED);

        when(appointmentRepository.findById(99L)).thenReturn(Optional.of(appt));
        when(appointmentRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(donationRepository.save(any(BloodDonation.class))).thenAnswer(inv -> {
            BloodDonation bd = inv.getArgument(0);
            bd.setId(50L);
            return bd;
        });
        when(inventoryRepository.save(any(BloodInventory.class))).thenAnswer(inv -> inv.getArgument(0));

        var res = appointmentService.updateAppointmentStatus(99L,
                new AppointmentDtos.AppointmentStatusUpdateRequest(
                        AppointmentStatus.COMPLETED, 14.0, 450, "Cold Bank B-1"),
                admin);

        assertEquals(AppointmentStatus.COMPLETED, res.status());
        verify(donationRepository).save(any(BloodDonation.class));
        verify(inventoryRepository).save(any(BloodInventory.class));
        verify(transactionRepository).save(any(InventoryTransaction.class));
    }
}
