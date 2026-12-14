package com.lifeflow.dto;

import java.time.Instant;
import java.util.List;

public final class DashboardDtos {

    private DashboardDtos() {}

    public record MonthlyTrendPointDto(
            String month,
            long donationsCount,
            long requestsCount
    ) {}

    public record AdminDashboardDto(
            long totalDonors,
            long totalHospitals,
            long availableBloodUnits,
            long completedDonations,
            long pendingRequests,
            long approvedOrReservedRequests,
            long criticalRequests,
            long expiredBloodUnits,
            List<InventoryDtos.BloodGroupSummaryDto> bloodGroupAvailability,
            List<MonthlyTrendPointDto> monthlyTrends,
            List<String> lowStockBloodGroups,
            List<InventoryDtos.InventoryTransactionDto> recentTransactions
    ) {}

    public record DonorDashboardDto(
            DonorDtos.DonorProfileDto profile,
            long upcomingAppointmentsCount,
            long completedDonationsCount,
            long unreadNotificationsCount,
            List<AppointmentDtos.AppointmentDto> upcomingAppointments,
            List<DonorDtos.BloodDonationDto> recentDonations
    ) {}

    public record HospitalDashboardDto(
            HospitalDtos.HospitalProfileDto profile,
            long totalRequestsCount,
            long pendingRequestsCount,
            long reservedOrIssuedRequestsCount,
            long unreadNotificationsCount,
            List<InventoryDtos.BloodGroupSummaryDto> bloodAvailability,
            List<RequestDtos.BloodRequestDto> recentRequests
    ) {}

    public record NotificationDto(
            Long id,
            String title,
            String message,
            String category,
            boolean read,
            Instant createdAt
    ) {}

    public record AuditLogDto(
            Long id,
            String actorEmail,
            String action,
            String entityType,
            String entityId,
            String details,
            Instant createdAt
    ) {}
}
