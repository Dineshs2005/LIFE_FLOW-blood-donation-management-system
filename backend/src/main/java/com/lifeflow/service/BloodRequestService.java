package com.lifeflow.service;

import com.lifeflow.dto.PageResponse;
import com.lifeflow.dto.RequestDtos;
import com.lifeflow.entity.*;
import com.lifeflow.enums.*;
import com.lifeflow.exception.*;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
public class BloodRequestService {

    private final BloodRequestRepository requestRepository;
    private final BloodInventoryRepository inventoryRepository;
    private final BloodRequestAllocationRepository allocationRepository;
    private final InventoryTransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final HospitalService hospitalService;
    private final LifeFlowMapper mapper;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public BloodRequestService(
            BloodRequestRepository requestRepository,
            BloodInventoryRepository inventoryRepository,
            BloodRequestAllocationRepository allocationRepository,
            InventoryTransactionRepository transactionRepository,
            UserRepository userRepository,
            HospitalService hospitalService,
            LifeFlowMapper mapper,
            NotificationService notificationService,
            AuditLogService auditLogService) {
        this.requestRepository = requestRepository;
        this.inventoryRepository = inventoryRepository;
        this.allocationRepository = allocationRepository;
        this.transactionRepository = transactionRepository;
        this.userRepository = userRepository;
        this.hospitalService = hospitalService;
        this.mapper = mapper;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
    }

    @Transactional
    public RequestDtos.BloodRequestDto createRequest(User hospitalUser, RequestDtos.BloodRequestCreateRequest req) {
        Hospital hospital = hospitalService.getHospitalByUser(hospitalUser);
        if (hospital.getApprovalStatus() != HospitalApprovalStatus.APPROVED) {
            throw new BusinessRuleException("Hospital must be APPROVED by an administrator before submitting blood requests");
        }

        BloodRequest entity = new BloodRequest();
        entity.setRequestCode("REQ-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        entity.setHospital(hospital);
        entity.setBloodGroup(BloodGroup.fromValue(req.bloodGroup()));
        entity.setUnitsRequested(req.unitsRequested());
        entity.setUrgency(req.urgency());
        entity.setStatus(RequestStatus.PENDING);
        entity.setPatientReference(req.patientReference().trim());
        entity.setClinicalIndication(req.clinicalIndication().trim());
        entity.setRequiredByDate(req.requiredByDate());
        entity.setCrossmatchVerified(false);

        BloodRequest saved = requestRepository.save(entity);

        if (req.urgency() == UrgencyLevel.CRITICAL || req.urgency() == UrgencyLevel.URGENT) {
            for (User admin : userRepository.findByRole(Role.ADMIN)) {
                notificationService.notifyUser(
                        admin,
                        req.urgency().name() + " Blood Request: " + saved.getBloodGroup().getDisplayName(),
                        hospital.getHospitalName() + " requested " + saved.getUnitsRequested()
                                + " units (" + saved.getRequestCode() + ") for review.",
                        "REQUEST"
                );
            }
        }
        auditLogService.log(hospitalUser, "BLOOD_REQUEST_CREATED", "BloodRequest", String.valueOf(saved.getId()),
                "Submitted " + saved.getUrgency() + " request " + saved.getRequestCode() + " for "
                        + saved.getUnitsRequested() + "x " + saved.getBloodGroup().getDisplayName());

        return mapper.toRequestDto(saved, List.of());
    }

    @Transactional(readOnly = true)
    public PageResponse<RequestDtos.BloodRequestDto> getAllRequests(
            RequestStatus status, UrgencyLevel urgency, String search, Pageable pageable) {
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        Page<RequestDtos.BloodRequestDto> page = requestRepository.searchRequests(status, urgency, cleanSearch, pageable)
                .map(r -> mapper.toRequestDto(r, allocationRepository.findByBloodRequestId(r.getId())));
        return mapper.toPageResponse(page);
    }

    @Transactional(readOnly = true)
    public PageResponse<RequestDtos.BloodRequestDto> getMyRequests(User hospitalUser, Pageable pageable) {
        Hospital hospital = hospitalService.getHospitalByUser(hospitalUser);
        Page<RequestDtos.BloodRequestDto> page = requestRepository
                .findByHospitalIdOrderByCreatedAtDesc(hospital.getId(), pageable)
                .map(r -> mapper.toRequestDto(r, allocationRepository.findByBloodRequestId(r.getId())));
        return mapper.toPageResponse(page);
    }

    @Transactional(readOnly = true)
    public RequestDtos.BloodRequestDto getRequestById(Long requestId, User currentUser) {
        BloodRequest request = findRequestOrThrow(requestId);
        if (currentUser.getRole() == Role.HOSPITAL) {
            Hospital hospital = hospitalService.getHospitalByUser(currentUser);
            if (!request.getHospital().getId().equals(hospital.getId())) {
                throw new UnauthorizedAccessException("Cannot view requests belonging to another hospital");
            }
        } else if (currentUser.getRole() != Role.ADMIN) {
            throw new UnauthorizedAccessException("Donors cannot view hospital blood requests");
        }
        return mapper.toRequestDto(request, allocationRepository.findByBloodRequestId(request.getId()));
    }

    @Transactional
    public RequestDtos.BloodRequestDto approveAndReserve(
            Long requestId, RequestDtos.BloodRequestApproveRequest req, User admin) {
        BloodRequest request = findRequestOrThrow(requestId);
        if (!request.getStatus().canTransitionTo(RequestStatus.RESERVED)) {
            throw new InvalidStatusTransitionException(
                    "Cannot approve/reserve request from status " + request.getStatus());
        }

        LocalDate today = LocalDate.now();
        List<BloodInventory> candidateUnits = inventoryRepository.findAllocatableUnitsForUpdate(
                request.getBloodGroup(),
                today,
                PageRequest.of(0, request.getUnitsRequested())
        );

        if (candidateUnits.size() < request.getUnitsRequested()) {
            throw new InsufficientInventoryException(
                    "Insufficient verified non-expired " + request.getBloodGroup().getDisplayName()
                            + " inventory: requested " + request.getUnitsRequested()
                            + ", available " + candidateUnits.size());
        }

        for (BloodInventory unit : candidateUnits) {
            if (!unit.isVerified() || unit.getExpirationDate().isBefore(today) || unit.getStatus() != UnitStatus.AVAILABLE) {
                throw new BusinessRuleException("Unit " + unit.getUnitCode() + " failed clinical allocation eligibility");
            }
            unit.setStatus(UnitStatus.RESERVED);
            inventoryRepository.save(unit);

            BloodRequestAllocation allocation = new BloodRequestAllocation();
            allocation.setBloodRequest(request);
            allocation.setInventoryUnit(unit);
            allocation.setAllocationStatus("RESERVED");
            allocation.setAllocatedAt(Instant.now());
            allocationRepository.save(allocation);

            InventoryTransaction tx = new InventoryTransaction();
            tx.setInventoryUnit(unit);
            tx.setBloodRequest(request);
            tx.setPerformedBy(admin);
            tx.setTransactionType(TransactionType.RESERVED);
            tx.setNotes("Reserved for " + request.getRequestCode() + " (" + request.getHospital().getHospitalName() + ")");
            transactionRepository.save(tx);
        }

        request.setStatus(RequestStatus.RESERVED);
        request.setReviewedBy(admin);
        request.setReviewedAt(Instant.now());
        if (req != null && req.clinicalVerificationNotes() != null) {
            request.setClinicalVerificationNotes(req.clinicalVerificationNotes().trim());
        }
        BloodRequest saved = requestRepository.save(request);

        notificationService.notifyUser(
                request.getHospital().getUser(),
                "Blood Request Approved & Units Reserved",
                "Request " + saved.getRequestCode() + " (" + saved.getUnitsRequested() + "x "
                        + saved.getBloodGroup().getDisplayName() + ") has reserved units pending crossmatch verification.",
                "REQUEST"
        );
        auditLogService.log(admin, "BLOOD_REQUEST_RESERVED", "BloodRequest", String.valueOf(requestId),
                "Approved and reserved " + candidateUnits.size() + " units for " + saved.getRequestCode());

        return mapper.toRequestDto(saved, allocationRepository.findByBloodRequestId(saved.getId()));
    }

    @Transactional
    public RequestDtos.BloodRequestDto rejectRequest(
            Long requestId, RequestDtos.BloodRequestRejectRequest req, User admin) {
        BloodRequest request = findRequestOrThrow(requestId);
        if (!request.getStatus().canTransitionTo(RequestStatus.REJECTED)) {
            throw new InvalidStatusTransitionException(
                    "Cannot reject request from status " + request.getStatus());
        }

        request.setStatus(RequestStatus.REJECTED);
        request.setReviewedBy(admin);
        request.setReviewedAt(Instant.now());
        request.setRejectionReason(req.rejectionReason().trim());
        BloodRequest saved = requestRepository.save(request);

        notificationService.notifyUser(
                request.getHospital().getUser(),
                "Blood Request Rejected",
                "Request " + saved.getRequestCode() + " was rejected: " + saved.getRejectionReason(),
                "REQUEST"
        );
        auditLogService.log(admin, "BLOOD_REQUEST_REJECTED", "BloodRequest", String.valueOf(requestId),
                "Rejected request " + saved.getRequestCode() + ": " + saved.getRejectionReason());

        return mapper.toRequestDto(saved, allocationRepository.findByBloodRequestId(saved.getId()));
    }

    @Transactional
    public RequestDtos.BloodRequestDto issueRequest(
            Long requestId, RequestDtos.BloodRequestIssueRequest req, User admin) {
        BloodRequest request = findRequestOrThrow(requestId);
        if (!request.getStatus().canTransitionTo(RequestStatus.ISSUED)) {
            throw new InvalidStatusTransitionException(
                    "Request must be RESERVED before issuing; current status is " + request.getStatus());
        }
        if (!req.crossmatchVerified()) {
            throw new BusinessRuleException("Clinical verification and crossmatching must be confirmed prior to issuing blood units");
        }

        List<BloodRequestAllocation> allocations = allocationRepository
                .findByBloodRequestIdAndAllocationStatus(requestId, "RESERVED");
        if (allocations.size() < request.getUnitsRequested()) {
            throw new BusinessRuleException("Reserved unit count does not match requested quantity");
        }

        LocalDate today = LocalDate.now();
        for (BloodRequestAllocation allocation : allocations) {
            BloodInventory unit = allocation.getInventoryUnit();
            if (unit.getExpirationDate().isBefore(today)) {
                throw new BusinessRuleException("Cannot issue expired unit " + unit.getUnitCode());
            }
            unit.setStatus(UnitStatus.ISSUED);
            inventoryRepository.save(unit);

            allocation.setAllocationStatus("ISSUED");
            allocationRepository.save(allocation);

            InventoryTransaction tx = new InventoryTransaction();
            tx.setInventoryUnit(unit);
            tx.setBloodRequest(request);
            tx.setPerformedBy(admin);
            tx.setTransactionType(TransactionType.ISSUED);
            tx.setNotes("Issued after crossmatch verification: " + req.clinicalVerificationNotes().trim());
            transactionRepository.save(tx);
        }

        request.setStatus(RequestStatus.ISSUED);
        request.setCrossmatchVerified(true);
        request.setClinicalVerificationNotes(req.clinicalVerificationNotes().trim());
        request.setReviewedBy(admin);
        request.setReviewedAt(Instant.now());
        BloodRequest saved = requestRepository.save(request);

        notificationService.notifyUser(
                request.getHospital().getUser(),
                "Blood Units Issued",
                "Crossmatch verified and " + saved.getUnitsRequested() + " units issued for " + saved.getRequestCode() + ".",
                "REQUEST"
        );
        auditLogService.log(admin, "BLOOD_REQUEST_ISSUED", "BloodRequest", String.valueOf(requestId),
                "Issued units for " + saved.getRequestCode());

        return mapper.toRequestDto(saved, allocationRepository.findByBloodRequestId(saved.getId()));
    }

    @Transactional
    public RequestDtos.BloodRequestDto cancelRequest(Long requestId, User currentUser) {
        BloodRequest request = findRequestOrThrow(requestId);
        if (currentUser.getRole() == Role.HOSPITAL) {
            Hospital hospital = hospitalService.getHospitalByUser(currentUser);
            if (!request.getHospital().getId().equals(hospital.getId())) {
                throw new UnauthorizedAccessException("Cannot cancel another hospital's blood request");
            }
        } else if (currentUser.getRole() != Role.ADMIN) {
            throw new UnauthorizedAccessException("Unauthorized role for request cancellation");
        }

        if (!request.getStatus().canTransitionTo(RequestStatus.CANCELLED)) {
            throw new InvalidStatusTransitionException(
                    "Cannot cancel request in status " + request.getStatus());
        }

        List<BloodRequestAllocation> reservedAllocations = allocationRepository
                .findByBloodRequestIdAndAllocationStatus(requestId, "RESERVED");
        LocalDate today = LocalDate.now();

        for (BloodRequestAllocation allocation : reservedAllocations) {
            BloodInventory unit = allocation.getInventoryUnit();
            UnitStatus restoredStatus = unit.getExpirationDate().isBefore(today)
                    ? UnitStatus.EXPIRED
                    : UnitStatus.AVAILABLE;
            unit.setStatus(restoredStatus);
            inventoryRepository.save(unit);

            allocation.setAllocationStatus("RELEASED");
            allocation.setReleasedAt(Instant.now());
            allocationRepository.save(allocation);

            InventoryTransaction tx = new InventoryTransaction();
            tx.setInventoryUnit(unit);
            tx.setBloodRequest(request);
            tx.setPerformedBy(currentUser);
            tx.setTransactionType(restoredStatus == UnitStatus.EXPIRED ? TransactionType.EXPIRED : TransactionType.RELEASED);
            tx.setNotes("Released from cancelled request " + request.getRequestCode());
            transactionRepository.save(tx);
        }

        request.setStatus(RequestStatus.CANCELLED);
        BloodRequest saved = requestRepository.save(request);

        auditLogService.log(currentUser, "BLOOD_REQUEST_CANCELLED", "BloodRequest", String.valueOf(requestId),
                "Cancelled request " + saved.getRequestCode() + " and released " + reservedAllocations.size() + " reserved units");

        return mapper.toRequestDto(saved, allocationRepository.findByBloodRequestId(saved.getId()));
    }

    private BloodRequest findRequestOrThrow(Long requestId) {
        return requestRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Blood request not found"));
    }
}
