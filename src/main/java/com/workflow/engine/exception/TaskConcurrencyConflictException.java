package com.workflow.engine.exception;

public class TaskConcurrencyConflictException extends RuntimeException {
    public TaskConcurrencyConflictException(String message) {
        super(message);
    }
}