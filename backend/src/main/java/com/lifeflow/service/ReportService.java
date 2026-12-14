package com.lifeflow.service;

import com.lifeflow.entity.BloodInventory;
import com.lifeflow.entity.BloodRequest;
import com.lifeflow.entity.Hospital;
import com.lifeflow.entity.User;
import com.lifeflow.enums.Role;
import com.lifeflow.repository.BloodDonationRepository;
import com.lifeflow.repository.BloodInventoryRepository;
import com.lifeflow.repository.BloodRequestRepository;
import com.lifeflow.repository.DashboardJdbcRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

@Service
public class ReportService {

    private final BloodInventoryRepository inventoryRepository;
    private final BloodRequestRepository requestRepository;
    private final BloodDonationRepository donationRepository;
    private final DashboardJdbcRepository jdbcRepository;
    private final HospitalService hospitalService;

    public ReportService(
            BloodInventoryRepository inventoryRepository,
            BloodRequestRepository requestRepository,
            BloodDonationRepository donationRepository,
            DashboardJdbcRepository jdbcRepository,
            HospitalService hospitalService) {
        this.inventoryRepository = inventoryRepository;
        this.requestRepository = requestRepository;
        this.donationRepository = donationRepository;
        this.jdbcRepository = jdbcRepository;
        this.hospitalService = hospitalService;
    }

    @Transactional(readOnly = true)
    public String exportInventoryCsv() {
        StringBuilder sb = new StringBuilder("Unit Code,Blood Group,Status,Volume (mL),Collection Date,Expiration Date,Storage Location,Verified\n");
        for (BloodInventory u : inventoryRepository.findAll()) {
            sb.append(escape(u.getUnitCode())).append(',')
              .append(escape(u.getBloodGroup().getDisplayName())).append(',')
              .append(u.getStatus().name()).append(',')
              .append(u.getVolumeMl()).append(',')
              .append(u.getCollectionDate()).append(',')
              .append(u.getExpirationDate()).append(',')
              .append(escape(u.getStorageLocation())).append(',')
              .append(u.isVerified()).append('\n');
        }
        return sb.toString();
    }

    @Transactional(readOnly = true)
    public String exportRequestsCsv(User currentUser) {
        List<BloodRequest> requests;
        if (currentUser.getRole() == Role.HOSPITAL) {
            Hospital hospital = hospitalService.getHospitalByUser(currentUser);
            requests = requestRepository.findByHospitalIdOrderByCreatedAtDesc(hospital.getId(), PageRequest.of(0, 1000)).getContent();
        } else {
            requests = requestRepository.findAll();
        }

        StringBuilder sb = new StringBuilder("Request Code,Hospital,Blood Group,Units,Urgency,Status,Patient Ref,Required By,Crossmatch Verified\n");
        for (BloodRequest r : requests) {
            sb.append(escape(r.getRequestCode())).append(',')
              .append(escape(r.getHospital().getHospitalName())).append(',')
              .append(escape(r.getBloodGroup().getDisplayName())).append(',')
              .append(r.getUnitsRequested()).append(',')
              .append(r.getUrgency().name()).append(',')
              .append(r.getStatus().name()).append(',')
              .append(escape(r.getPatientReference())).append(',')
              .append(r.getRequiredByDate()).append(',')
              .append(r.isCrossmatchVerified()).append('\n');
        }
        return sb.toString();
    }

    @Transactional(readOnly = true)
    public String exportDonationsCsv() {
        StringBuilder sb = new StringBuilder("Donation ID,Donor Name,Blood Group,Volume (mL),Hemoglobin,Donation Date,Verified,Certificate Code\n");
        donationRepository.findAll().forEach(d -> sb
                .append(d.getId()).append(',')
                .append(escape(d.getDonor().getUser().getFullName())).append(',')
                .append(escape(d.getBloodGroup().getDisplayName())).append(',')
                .append(d.getVolumeMl()).append(',')
                .append(d.getHemoglobinLevel()).append(',')
                .append(d.getDonationDate()).append(',')
                .append(d.isVerified()).append(',')
                .append(escape(d.getCertificateCode())).append('\n'));
        return sb.toString();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getFulfillmentSummary() {
        return jdbcRepository.fetchBloodGroupFulfillmentReport();
    }

    private String escape(String value) {
        if (value == null) return "";
        String sanitized = value.replace("\"", "\"\"");
        if (sanitized.contains(",") || sanitized.contains("\"") || sanitized.contains("\n")) {
            return "\"" + sanitized + "\"";
        }
        return sanitized;
    }
}
