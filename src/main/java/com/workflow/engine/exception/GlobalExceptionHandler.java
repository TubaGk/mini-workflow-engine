package com.workflow.engine.exception;

import com.workflow.engine.dto.ErrorResponse;
import org.springframework.http.HttpStatus;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public ErrorResponse handleNotFound(ResourceNotFoundException ex) {
        return new ErrorResponse("RESOURCE_NOT_FOUND", ex.getMessage());
    }

    @ExceptionHandler(InvalidTaskStateException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ErrorResponse handleInvalidTaskState(InvalidTaskStateException ex) {
        return new ErrorResponse("INVALID_TASK_STATE", ex.getMessage());
    }

    @ExceptionHandler(TaskConcurrencyConflictException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public ErrorResponse handleTaskConcurrencyConflict(TaskConcurrencyConflictException ex) {
        return new ErrorResponse("CONCURRENCY_CONFLICT", ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ErrorResponse handleValidationExceptions(MethodArgumentNotValidException ex) {
        String errorMessage = ex.getBindingResult().getFieldErrors().get(0).getDefaultMessage();
        return new ErrorResponse("INVALID_INPUT_FORMAT", errorMessage);
    }

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public ErrorResponse handleOptimisticLocking(ObjectOptimisticLockingFailureException ex) {
        return new ErrorResponse(
                "CONCURRENCY_CONFLICT",
                "Bu kayıt siz işlemi yaparken başka bir kullanıcı tarafından güncellendi. Lütfen sayfayı yenileyip tekrar deneyin."
        );
    }
}