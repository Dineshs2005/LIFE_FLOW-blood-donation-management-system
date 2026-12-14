package com.lifeflow.repository;

import com.lifeflow.entity.DonationAppointment;
import com.lifeflow.enums.AppointmentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface DonationAppointmentRepository extends JpaRepository<DonationAppointment, Long> {
    List<DonationAppointment> findByDonorIdOrderByScheduledAtDesc(Long donorId);
    Page<DonationAppointment> findByStatusOrderByScheduledAtAsc(AppointmentStatus status, Pageable pageable);
    Page<DonationAppointment> findAllByOrderByScheduledAtDesc(Pageable pageable);
    long countByDonorIdAndStatus(Long donorId, AppointmentStatus status);
    List<DonationAppointment> findByStatusAndScheduledAtBetweenAndReminderSentFalse(
            AppointmentStatus status, LocalDateTime start, LocalDateTime end);
}
