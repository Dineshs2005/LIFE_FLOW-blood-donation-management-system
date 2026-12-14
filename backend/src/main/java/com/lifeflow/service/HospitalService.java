package com.lifeflow.service;

import com.lifeflow.dto.HospitalDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.Hospital;
import com.lifeflow.entity.User;
import com.lifeflow.enums.HospitalApprovalStatus;
import com.lifeflow.exception.ResourceNotFoundException;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.HospitalRepository;
import com.lifeflow.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class HospitalService {

    private final HospitalRepository hospitalRepository;
    private final UserRepository userRepository;
    private final LifeFlowMapper mapper;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public HospitalService(
            HospitalRepository hospitalRepository,
            UserRepository userRepository,
            LifeFlowMapper mapper,
            NotificationService notificationService,
            AuditLogService auditLogService) {
        this.hospitalRepository = hospitalRepository;
        this.userRepository = userRepository;
        this.mapper = mapper;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public PageResponse<HospitalDtos.HospitalProfileDto> searchHospitals(
            HospitalApprovalStatus status, String search, Pageable pageable) {
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        Page<HospitalDtos.HospitalProfileDto> page = hospitalRepository.searchHospitals(status, cleanSearch, pageable)
                .map(mapper::toHospitalDto);
        return mapper.toPageResponse(page);
    }

    @Transactional(readOnly = true)
    public HospitalDtos.HospitalProfileDto getMyProfile(User user) {
        return mapper.toHospitalDto(getHospitalByUser(user));
    }

    @Transactional
    public HospitalDtos.HospitalProfileDto updateMyProfile(User user, HospitalDtos.HospitalUpdateRequest req) {
        Hospital hospital = getHospitalByUser(user);
        hospital.setHospitalName(req.hospitalName().trim());
        hospital.setPhone(req.phone().trim());
        hospital.setCity(req.city().trim());
        hospital.setAddress(req.address().trim());
        hospital.setContactPerson(req.contactPerson().trim());

        Hospital saved = hospitalRepository.save(hospital);
        auditLogService.log(user, "HOSPITAL_PROFILE_UPDATED", "Hospital", String.valueOf(saved.getId()),
                "Updated hospital profile: " + saved.getHospitalName());
        return mapper.toHospitalDto(saved);
    }

    @Transactional
    public HospitalDtos.HospitalProfileDto updateApprovalStatus(
            Long hospitalId, HospitalApprovalStatus newStatus, User admin) {
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital not found"));
        hospital.setApprovalStatus(newStatus);
        Hospital saved = hospitalRepository.save(hospital);

        notificationService.notifyUser(
                hospital.getUser(),
                "Hospital Verification " + newStatus.name(),
                newStatus == HospitalApprovalStatus.APPROVED
                        ? "Your hospital registration has been approved. You may now submit blood requests."
                        : "Your hospital registration status was updated to " + newStatus.name() + ".",
                "APPROVAL"
        );
        auditLogService.log(admin, "HOSPITAL_APPROVAL_UPDATED", "Hospital", String.valueOf(hospitalId),
                "Updated hospital approval status to " + newStatus.name());
        return mapper.toHospitalDto(saved);
    }

    @Transactional
    public HospitalDtos.HospitalProfileDto toggleActive(Long hospitalId, boolean active, User admin) {
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital not found"));
        hospital.getUser().setActive(active);
        userRepository.save(hospital.getUser());
        auditLogService.log(admin, "HOSPITAL_STATUS_CHANGED", "Hospital", String.valueOf(hospitalId),
                "Set hospital account active=" + active);
        return mapper.toHospitalDto(hospital);
    }

    public Hospital getHospitalByUser(User user) {
        return hospitalRepository.findByUserId(user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Hospital profile not found for user"));
    }
}
