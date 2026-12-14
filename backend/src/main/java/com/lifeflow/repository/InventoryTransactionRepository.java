package com.lifeflow.repository;

import com.lifeflow.entity.InventoryTransaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InventoryTransactionRepository extends JpaRepository<InventoryTransaction, Long> {
    List<InventoryTransaction> findTop15ByOrderByCreatedAtDesc();
    Page<InventoryTransaction> findAllByOrderByCreatedAtDesc(Pageable pageable);
}
