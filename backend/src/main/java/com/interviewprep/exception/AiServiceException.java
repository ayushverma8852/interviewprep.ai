package com.interviewprep.exception;

import org.springframework.http.HttpStatus;

public class AiServiceException extends RuntimeException {

    private final HttpStatus status;
    private final Integer retryAfterSeconds;
    private final String rateLimitScope;

    public AiServiceException(String message) {
        this(message, HttpStatus.SERVICE_UNAVAILABLE, null, null, null);
    }

    public AiServiceException(String message, HttpStatus status) {
        this(message, status, null, null, null);
    }

    public AiServiceException(String message, Throwable cause) {
        this(message, HttpStatus.SERVICE_UNAVAILABLE, cause, null, null);
    }

    public AiServiceException(String message, HttpStatus status, Throwable cause) {
        this(message, status, cause, null, null);
    }

    public AiServiceException(
        String message,
        HttpStatus status,
        Throwable cause,
        Integer retryAfterSeconds,
        String rateLimitScope
    ) {
        super(message, cause);
        this.status = status != null ? status : HttpStatus.SERVICE_UNAVAILABLE;
        this.retryAfterSeconds = retryAfterSeconds;
        this.rateLimitScope = rateLimitScope;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public Integer getRetryAfterSeconds() {
        return retryAfterSeconds;
    }

    public String getRateLimitScope() {
        return rateLimitScope;
    }
}
