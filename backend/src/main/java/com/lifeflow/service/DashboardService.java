package com.lifeflow.service;

import com.lifeflow.dto.DashboardDtos;
import com.lifeflow.dto.InventoryDtos;
import com.lifeflow.entity.Donor;
import com.lifeflow.entity.Hospital;
import com.lifeflow.entity.User;
import com.lifeflow.enums.AppointmentStatus;
import com.lifeflow.enums.RequestStatus;
import com.lifeflow.enums.UnitStatus;
import com.lifeflow.enums.UrgencyLevel;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class DashboardService {

    private final DonorRepository donorRepository;
    private final HospitalRepository hospitalRepository;
    private final BloodInventoryRepository inventoryRepository;
    private final BloodDonationRepository donationRepository;
    private final BloodRequestRepository requestRepository;
    private final BloodRequestAllocationRepository allocationRepository;
    private final DonationAppointmentRepository appointmentRepository;
    private final InventoryTransactionRepository transactionRepository;
    private final NotificationRepository notificationRepository;
    private final DashboardJdbcRepository dashboardJdbcRepository;
    private final InventoryService inventoryService;
    private final DonorService donorService;
    private final HospitalService hospitalService;
    private final LifeFlowMapper mapper;

    public DashboardService(
            DonorRepository donorRepository,
            HospitalRepository hospitalRepository,
            BloodInventoryRepository inventoryRepository,
            BloodDonationRepository donationRepository,
            BloodRequestRepository requestRepository,
            BloodRequestAllocationRepository allocationRepository,
            DonationAppointmentRepository appointmentRepository,
            InventoryTransactionRepository transactionRepository,
            NotificationRepository notificationRepository,
            DashboardJdbcRepository dashboardJdbcRepository,
            InventoryService inventoryService,
            DonorService donorService,
            HospitalService hospitalService,
            LifeFlowMapper mapper) {
        this.donorRepository = donorRepository;
        this.hospitalRepository = hospitalRepository;
        this.inventoryRepository = inventoryRepository;
        this.donationRepository = donationRepository;
        this.requestRepository = requestRepository;
        this.allocationRepository = allocationRepository;
        this.appointmentRepository = appointmentRepository;
        this.transactionRepository = transactionRepository;
        this.notificationRepository = notificationRepository;
        this.dashboardJdbcRepository = dashboardJdbcRepository;
        this.inventoryService = inventoryService;
        this.donorService = donorService;
        this.hospitalService = hospitalService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public DashboardDtos.AdminDashboardDto getAdminDashboard() {
        List<InventoryDtos.BloodGroupSummaryDto> summary = inventoryService.getSummary();
        long availableTotal = summary.stream().mapToLong(InventoryDtos.BloodGroupSummaryDto::availableUnits).sum();
        List<String> lowStockGroups = summary.stream()
                .filter(InventoryDtos.BloodGroupSummaryDto::lowStock)
                .map(InventoryDtos.BloodGroupSummaryDto::bloodGroup)
                .toList();

        List<InventoryDtos.InventoryTransactionDto> recentTransactions = transactionRepository
                .findTop15ByOrderByCreatedAtDesc()
                .stream()
                .map(mapper::toTransactionDto)
                .toList();

        return new DashboardDtos.AdminDashboardDto(
                donorRepository.count(),
                hospitalRepository.count(),
                availableTotal,
                donationRepository.countByVerifiedTrue(),
                requestRepository.countByStatus(RequestStatus.PENDING),
                requestRepository.countByStatusIn(List.of(RequestStatus.APPROVED, RequestStatus.RESERVED)),
                requestRepository.countByUrgencyAndStatusIn(
                        UrgencyLevel.CRITICAL, List.of(RequestStatus.PENDING, RequestStatus.APPROVED, RequestStatus.RESERVED)),
                inventoryRepository.countByStatus(UnitStatus.EXPIRED),
                summary,
                dashboardJdbcRepository.fetchMonthlyTrends(6),
                lowStockGroups,
                recentTransactions
        );
    }

    @Transactional(readOnly = true)
    public DashboardDtos.DonorDashboardDto getDonorDashboard(User user) {
        Donor donor = donorService.getDonorByUser(user);
        return new DashboardDtos.DonorDashboardDto(
                mapper.toDonorDto(donor),
                appointmentRepository.countByDonorIdAndStatus(donor.getId(), AppointmentStatus.SCHEDULED),
                donationRepository.countByDonorIdAndVerifiedTrue(donor.getId()),
                notificationRepository.countByUserIdAndReadFalse(user.getId()),
                appointmentRepository.findByDonorIdOrderByScheduledAtDesc(donor.getId())
                        .stream().limit(5).map(mapper::toAppointmentDto).toList(),
                donationRepository.findByDonorIdOrderByDonationDateDesc(donor.getId())
                        .stream().limit(5).map(mapper::toDonationDto).toList()
        );
    }

    @Transactional(readOnly = true)
    public DashboardDtos.HospitalDashboardDto getHospitalDashboard(User user) {
        Hospital hospital = hospitalService.getHospitalByUser(user);
        var recentRequests = requestRepository.findTop10ByHospitalIdOrderByCreatedAtDesc(hospital.getId())
                .stream()
                .map(r -> mapper.toRequestDto(r, allocationRepository.findByBloodRequestId(r.getId())))
                .toList();

        return new DashboardDtos.HospitalDashboardDto(
                mapper.toHospitalDto(hospital),
                requestRepository.countByHospitalId(hospital.getId()),
                requestRepository.countByHospitalIdAndStatus(hospital.getId(), RequestStatus.PENDING),
                requestRepository.countByHospitalIdAndStatusIn(
                        hospital.getId(), List.of(RequestStatus.RESERVED, RequestStatus.ISSUED)),
                notificationRepository.countByUserIdAndReadFalse(user.getId()),
                inventoryService.getSummary(),
                recentRequests
        );
    }
}
