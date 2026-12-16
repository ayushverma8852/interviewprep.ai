package com.interviewprep.dto.analysis;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class AnalyzeAnswerRequest {

    @NotBlank(message = "Submitted answer text must not be empty")
    @Size(max = 25000, message = "Submitted answer text cannot exceed 25,000 characters")
    private String text;

    @Size(max = 2000, message = "Question text cannot exceed 2,000 characters")
    private String questionText;

    @Size(max = 80, message = "Technology cannot exceed 80 characters")
    private String technology;

    private Long interviewId;
    private Long questionId;
    private Boolean saveToHistory = Boolean.TRUE;

    public AnalyzeAnswerRequest() {}

    public AnalyzeAnswerRequest(String text, String questionText, String technology) {
        this.text = text;
        this.questionText = questionText;
        this.technology = technology;
    }

    public String getText() { return text; }
    public void setText(String text) { this.text = text; }

    public String getQuestionText() { return questionText; }
    public void setQuestionText(String questionText) { this.questionText = questionText; }

    public String getTechnology() { return technology; }
    public void setTechnology(String technology) { this.technology = technology; }

    public Long getInterviewId() { return interviewId; }
    public void setInterviewId(Long interviewId) { this.interviewId = interviewId; }

    public Long getQuestionId() { return questionId; }
    public void setQuestionId(Long questionId) { this.questionId = questionId; }

    public Boolean getSaveToHistory() { return saveToHistory; }
    public void setSaveToHistory(Boolean saveToHistory) { this.saveToHistory = saveToHistory; }
}
