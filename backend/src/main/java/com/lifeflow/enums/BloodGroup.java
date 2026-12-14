package com.lifeflow.enums;

import java.util.Arrays;
import java.util.List;

public enum BloodGroup {
    A_POS("A+"),
    A_NEG("A-"),
    B_POS("B+"),
    B_NEG("B-"),
    AB_POS("AB+"),
    AB_NEG("AB-"),
    O_POS("O+"),
    O_NEG("O-");

    private final String displayName;

    BloodGroup(String displayName) {
        this.displayName = displayName;
    }

    public String getDisplayName() {
        return displayName;
    }

    public static BloodGroup fromValue(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Blood group must not be blank");
        }
        String normalized = value.trim().toUpperCase();
        return Arrays.stream(values())
                .filter(bg -> bg.name().equals(normalized) || bg.displayName.equalsIgnoreCase(normalized))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unsupported blood group: " + value));
    }

    /**
     * Educational red blood cell compatibility reference only.
     * Clinical crossmatching and verification remain mandatory before allocation.
     */
    public List<BloodGroup> compatibleRbcDonorGroups() {
        return switch (this) {
            case O_NEG -> List.of(O_NEG);
            case O_POS -> List.of(O_NEG, O_POS);
            case A_NEG -> List.of(O_NEG, A_NEG);
            case A_POS -> List.of(O_NEG, O_POS, A_NEG, A_POS);
            case B_NEG -> List.of(O_NEG, B_NEG);
            case B_POS -> List.of(O_NEG, O_POS, B_NEG, B_POS);
            case AB_NEG -> List.of(O_NEG, A_NEG, B_NEG, AB_NEG);
            case AB_POS -> List.of(O_NEG, O_POS, A_NEG, A_POS, B_NEG, B_POS, AB_NEG, AB_POS);
        };
    }
}
