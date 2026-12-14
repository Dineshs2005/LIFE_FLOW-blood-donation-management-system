package com.lifeflow.service;

import com.lifeflow.dto.DonorDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.Donor;
import com.lifeflow.entity.User;
import com.lifeflow.enums.BloodGroup;
import com.lifeflow.exception.ResourceNotFoundException;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.BloodDonationRepository;
import com.lifeflow.repository.DonorRepository;
import com.lifeflow.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class DonorService {

    private final DonorRepository donorRepository;
    private final BloodDonationRepository bloodDonationRepository;
    private final UserRepository userRepository;
    private final LifeFlowMapper mapper;
    private final AuditLogService auditLogService;

    public DonorService(
            DonorRepository donorRepository,
            BloodDonationRepository bloodDonationRepository,
            UserRepository userRepository,
            LifeFlowMapper mapper,
            AuditLogService auditLogService) {
        this.donorRepository = donorRepository;
        this.bloodDonationRepository = bloodDonationRepository;
        this.userRepository = userRepository;
        this.mapper = mapper;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public PageResponse<DonorDtos.DonorProfileDto> searchDonors(String bloodGroup, String search, Pageable pageable) {
        BloodGroup bg = (bloodGroup != null && !bloodGroup.isBlank()) ? BloodGroup.fromValue(bloodGroup) : null;
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        Page<DonorDtos.DonorProfileDto> page = donorRepository.searchDonors(bg, cleanSearch, pageable)
                .map(mapper::toDonorDto);
        return mapper.toPageResponse(page);
    }

    @Transactional(readOnly = true)
    public DonorDtos.DonorProfileDto getMyProfile(User user) {
        Donor donor = getDonorByUser(user);
        return mapper.toDonorDto(donor);
    }

    @Transactional
    public DonorDtos.DonorProfileDto updateMyProfile(User user, DonorDtos.DonorUpdateRequest req) {
        Donor donor = getDonorByUser(user);
        user.setFullName(req.fullName().trim());
        userRepository.save(user);

        donor.setBloodGroup(BloodGroup.fromValue(req.bloodGroup()));
        donor.setPhone(req.phone().trim());
        donor.setWeightKg(req.weightKg());
        donor.setCity(req.city().trim());
        donor.setAddress(req.address().trim());
        donor.setHasRecentIllness(req.hasRecentIllness());
        donor.setHasChronicCondition(req.hasChronicCondition());
        AuthService.evaluateDonorEligibility(donor);

        Donor saved = donorRepository.save(donor);
        auditLogService.log(user, "DONOR_PROFILE_UPDATED", "Donor", String.valueOf(saved.getId()),
                "Updated donor profile and recalculated eligibility (" + saved.isEligible() + ")");
        return mapper.toDonorDto(saved);
    }

    @Transactional(readOnly = true)
    public List<DonorDtos.BloodDonationDto> getMyDonations(User user) {
        Donor donor = getDonorByUser(user);
        return bloodDonationRepository.findByDonorIdOrderByDonationDateDesc(donor.getId())
                .stream()
                .map(mapper::toDonationDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<DonorDtos.BloodDonationDto> getAllDonations(Pageable pageable) {
        Page<DonorDtos.BloodDonationDto> page = bloodDonationRepository.findAllByOrderByDonationDateDesc(pageable)
                .map(mapper::toDonationDto);
        return mapper.toPageResponse(page);
    }

    @Transactional
    public DonorDtos.DonorProfileDto toggleActive(Long donorId, boolean active, User admin) {
        Donor donor = donorRepository.findById(donorId)
                .orElseThrow(() -> new ResourceNotFoundException("Donor not found"));
        donor.getUser().setActive(active);
        userRepository.save(donor.getUser());
        auditLogService.log(admin, "DONOR_STATUS_CHANGED", "Donor", String.valueOf(donorId),
                "Set donor account active=" + active);
        return mapper.toDonorDto(donor);
    }

    public Donor getDonorByUser(User user) {
        return donorRepository.findByUserId(user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Donor profile not found for user"));
    }
}
