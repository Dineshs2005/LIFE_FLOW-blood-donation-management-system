package com.lifeflow.repository;

import com.lifeflow.entity.BloodRequestAllocation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BloodRequestAllocationRepository extends JpaRepository<BloodRequestAllocation, Long> {
    List<BloodRequestAllocation> findByBloodRequestId(Long bloodRequestId);
    List<BloodRequestAllocation> findByBloodRequestIdAndAllocationStatus(Long bloodRequestId, String allocationStatus);
}
