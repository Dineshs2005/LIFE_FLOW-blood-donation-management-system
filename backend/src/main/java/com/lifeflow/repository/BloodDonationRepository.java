package com.lifeflow.repository;

import com.lifeflow.entity.BloodDonation;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BloodDonationRepository extends JpaRepository<BloodDonation, Long> {
    List<BloodDonation> findByDonorIdOrderByDonationDateDesc(Long donorId);
    Page<BloodDonation> findAllByOrderByDonationDateDesc(Pageable pageable);
    long countByDonorIdAndVerifiedTrue(Long donorId);
    long countByVerifiedTrue();
}
