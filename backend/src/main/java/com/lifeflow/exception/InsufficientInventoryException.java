package com.lifeflow.exception;

public class InsufficientInventoryException extends BusinessRuleException {
    public InsufficientInventoryException(String message) {
        super(message);
    }
}
