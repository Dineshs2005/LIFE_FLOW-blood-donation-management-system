package com.lifeflow.repository;

import com.lifeflow.entity.BloodInventory;
import com.lifeflow.enums.BloodGroup;
import com.lifeflow.enums.UnitStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface BloodInventoryRepository extends JpaRepository<BloodInventory, Long> {
    boolean existsByUnitCodeIgnoreCase(String unitCode);
    long countByStatus(UnitStatus status);
    long countByBloodGroupAndStatus(BloodGroup bloodGroup, UnitStatus status);
    long countByBloodGroupAndStatusAndVerifiedTrueAndExpirationDateGreaterThanEqual(
            BloodGroup bloodGroup, UnitStatus status, LocalDate today);

    @Query("""
            SELECT b FROM BloodInventory b
            WHERE (:bloodGroup IS NULL OR b.bloodGroup = :bloodGroup)
            AND (:status IS NULL OR b.status = :status)
            AND (:search IS NULL OR LOWER(b.unitCode) LIKE LOWER(CONCAT('%', :search, '%'))
                 OR LOWER(b.storageLocation) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<BloodInventory> searchUnits(@Param("bloodGroup") BloodGroup bloodGroup,
                                     @Param("status") UnitStatus status,
                                     @Param("search") String search,
                                     Pageable pageable);

    List<BloodInventory> findByBloodGroupAndStatusAndVerifiedTrueAndExpirationDateGreaterThanEqualOrderByExpirationDateAsc(
            BloodGroup bloodGroup, UnitStatus status, LocalDate today);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT b FROM BloodInventory b
            WHERE b.bloodGroup = :bloodGroup
              AND b.status = com.lifeflow.enums.UnitStatus.AVAILABLE
              AND b.verified = true
              AND b.expirationDate >= :today
            ORDER BY b.expirationDate ASC
            """)
    List<BloodInventory> findAllocatableUnitsForUpdate(@Param("bloodGroup") BloodGroup bloodGroup,
                                                       @Param("today") LocalDate today,
                                                       Pageable pageable);

    List<BloodInventory> findByStatusInAndExpirationDateBefore(List<UnitStatus> statuses, LocalDate today);

    List<BloodInventory> findByStatusAndExpirationDateBetween(UnitStatus status, LocalDate start, LocalDate end);
}
