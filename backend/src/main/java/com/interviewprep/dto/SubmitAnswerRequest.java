package com.interviewprep.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class SubmitAnswerRequest {
    @NotNull(message = "Question ID is required")
    private Long questionId;

    @Size(max = 25000, message = "Student answer must not exceed 25000 characters")
    private String studentAnswer;

    public SubmitAnswerRequest() {}

    public SubmitAnswerRequest(Long questionId, String studentAnswer) {
        this.questionId = questionId;
        this.studentAnswer = studentAnswer;
    }

    public Long getQuestionId() { return questionId; }
    public void setQuestionId(Long questionId) { this.questionId = questionId; }

    public String getStudentAnswer() { return studentAnswer; }
    public void setStudentAnswer(String studentAnswer) { this.studentAnswer = studentAnswer; }
}
