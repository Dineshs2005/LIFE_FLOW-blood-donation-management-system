package com.lifeflow.repository;

import com.lifeflow.entity.Hospital;
import com.lifeflow.enums.HospitalApprovalStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface HospitalRepository extends JpaRepository<Hospital, Long> {
    Optional<Hospital> findByUserId(Long userId);
    boolean existsByLicenseNumberIgnoreCase(String licenseNumber);

    @Query("""
            SELECT h FROM Hospital h JOIN h.user u
            WHERE (:status IS NULL OR h.approvalStatus = :status)
            AND (:search IS NULL OR LOWER(h.hospitalName) LIKE LOWER(CONCAT('%', :search, '%'))
                 OR LOWER(h.city) LIKE LOWER(CONCAT('%', :search, '%'))
                 OR LOWER(h.licenseNumber) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<Hospital> searchHospitals(@Param("status") HospitalApprovalStatus status,
                                   @Param("search") String search,
                                   Pageable pageable);
}
