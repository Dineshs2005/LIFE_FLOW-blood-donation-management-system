package com.lifeflow.repository;

import com.lifeflow.entity.Donor;
import com.lifeflow.enums.BloodGroup;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DonorRepository extends JpaRepository<Donor, Long> {
    Optional<Donor> findByUserId(Long userId);
    List<Donor> findByBloodGroupAndEligibleTrue(BloodGroup bloodGroup);

    @Query("""
            SELECT d FROM Donor d JOIN d.user u
            WHERE (:bloodGroup IS NULL OR d.bloodGroup = :bloodGroup)
            AND (:search IS NULL OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                 OR LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%'))
                 OR LOWER(d.city) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<Donor> searchDonors(@Param("bloodGroup") BloodGroup bloodGroup,
                             @Param("search") String search,
                             Pageable pageable);
}
