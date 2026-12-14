package com.lifeflow.validation;

import com.lifeflow.enums.BloodGroup;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class BloodCompatibilityValidator {

    /**
     * Provides an educational ABO/Rh compatibility matrix for red blood cells.
     * Note: Compatibility reference never authorizes transfusion by itself;
     * clinical verification and crossmatching are mandatory before issuing units.
     */
    public boolean isRbcCompatible(BloodGroup donorGroup, BloodGroup recipientGroup) {
        return recipientGroup.compatibleRbcDonorGroups().contains(donorGroup);
    }

    public List<String> getCompatibleDonorLabels(BloodGroup recipientGroup) {
        return recipientGroup.compatibleRbcDonorGroups().stream()
                .map(BloodGroup::getDisplayName)
                .toList();
    }
}
