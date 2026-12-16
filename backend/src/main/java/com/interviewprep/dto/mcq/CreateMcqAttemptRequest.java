package com.interviewprep.dto.mcq;

import jakarta.validation.constraints.NotNull;

public class CreateMcqAttemptRequest {

    @NotNull(message = "quizId is required")
    private Long quizId;

    public CreateMcqAttemptRequest() {}

    public CreateMcqAttemptRequest(Long quizId) {
        this.quizId = quizId;
    }

    public Long getQuizId() { return quizId; }
    public void setQuizId(Long quizId) { this.quizId = quizId; }
}
