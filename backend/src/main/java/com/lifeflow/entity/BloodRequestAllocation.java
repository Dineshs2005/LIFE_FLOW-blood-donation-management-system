package com.lifeflow.entity;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "blood_request_allocations", indexes = {
        @Index(name = "idx_alloc_request", columnList = "blood_request_id"),
        @Index(name = "idx_alloc_unit", columnList = "inventory_unit_id")
}, uniqueConstraints = {
        @UniqueConstraint(name = "uq_alloc_request_unit", columnNames = {"blood_request_id", "inventory_unit_id"})
})
public class BloodRequestAllocation extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "blood_request_id", nullable = false)
    private BloodRequest bloodRequest;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "inventory_unit_id", nullable = false)
    private BloodInventory inventoryUnit;

    @Column(name = "allocation_status", nullable = false, length = 20)
    private String allocationStatus = "RESERVED";

    @Column(name = "allocated_at", nullable = false)
    private Instant allocatedAt = Instant.now();

    @Column(name = "released_at")
    private Instant releasedAt;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public BloodRequest getBloodRequest() {
        return bloodRequest;
    }

    public void setBloodRequest(BloodRequest bloodRequest) {
        this.bloodRequest = bloodRequest;
    }

    public BloodInventory getInventoryUnit() {
        return inventoryUnit;
    }

    public void setInventoryUnit(BloodInventory inventoryUnit) {
        this.inventoryUnit = inventoryUnit;
    }

    public String getAllocationStatus() {
        return allocationStatus;
    }

    public void setAllocationStatus(String allocationStatus) {
        this.allocationStatus = allocationStatus;
    }

    public Instant getAllocatedAt() {
        return allocatedAt;
    }

    public void setAllocatedAt(Instant allocatedAt) {
        this.allocatedAt = allocatedAt;
    }

    public Instant getReleasedAt() {
        return releasedAt;
    }

    public void setReleasedAt(Instant releasedAt) {
        this.releasedAt = releasedAt;
    }
}
