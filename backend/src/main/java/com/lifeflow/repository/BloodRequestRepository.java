package com.lifeflow.repository;

import com.lifeflow.entity.BloodRequest;
import com.lifeflow.enums.RequestStatus;
import com.lifeflow.enums.UrgencyLevel;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface BloodRequestRepository extends JpaRepository<BloodRequest, Long> {
    Page<BloodRequest> findByHospitalIdOrderByCreatedAtDesc(Long hospitalId, Pageable pageable);
    List<BloodRequest> findTop10ByHospitalIdOrderByCreatedAtDesc(Long hospitalId);
    long countByStatus(RequestStatus status);
    long countByStatusIn(List<RequestStatus> statuses);
    long countByUrgencyAndStatusIn(UrgencyLevel urgency, List<RequestStatus> statuses);
    long countByHospitalId(Long hospitalId);
    long countByHospitalIdAndStatus(Long hospitalId, RequestStatus status);
    long countByHospitalIdAndStatusIn(Long hospitalId, List<RequestStatus> statuses);

    @Query("""
            SELECT r FROM BloodRequest r JOIN r.hospital h
            WHERE (:status IS NULL OR r.status = :status)
              AND (:urgency IS NULL OR r.urgency = :urgency)
              AND (:search IS NULL OR LOWER(r.requestCode) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(h.hospitalName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(r.patientReference) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY CASE r.urgency
                        WHEN com.lifeflow.enums.UrgencyLevel.CRITICAL THEN 0
                        WHEN com.lifeflow.enums.UrgencyLevel.URGENT THEN 1
                        ELSE 2 END,
                     r.createdAt DESC
            """)
    Page<BloodRequest> searchRequests(@Param("status") RequestStatus status,
                                      @Param("urgency") UrgencyLevel urgency,
                                      @Param("search") String search,
                                      Pageable pageable);
}
