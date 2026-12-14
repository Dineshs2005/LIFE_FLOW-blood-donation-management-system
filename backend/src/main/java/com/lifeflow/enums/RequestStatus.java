package com.lifeflow.enums;

import java.util.EnumSet;
import java.util.Set;

public enum RequestStatus {
    PENDING,
    APPROVED,
    RESERVED,
    ISSUED,
    REJECTED,
    CANCELLED;

    public Set<RequestStatus> allowedNextStatuses() {
        return switch (this) {
            case PENDING -> EnumSet.of(APPROVED, RESERVED, REJECTED, CANCELLED);
            case APPROVED -> EnumSet.of(RESERVED, REJECTED, CANCELLED);
            case RESERVED -> EnumSet.of(ISSUED, CANCELLED);
            case ISSUED, REJECTED, CANCELLED -> EnumSet.noneOf(RequestStatus.class);
        };
    }

    public boolean canTransitionTo(RequestStatus next) {
        return allowedNextStatuses().contains(next);
    }
}
