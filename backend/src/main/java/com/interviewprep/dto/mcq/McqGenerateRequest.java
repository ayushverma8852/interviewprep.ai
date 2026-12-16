package com.interviewprep.dto.mcq;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class McqGenerateRequest {

    @NotBlank(message = "Subject is required")
    @Size(max = 80, message = "Subject must be at most 80 characters")
    private String subject;

    @NotBlank(message = "Difficulty is required")
    @Size(max = 50, message = "Difficulty must be at most 50 characters")
    private String difficulty = "Intermediate";

    @Min(value = 1, message = "Number of questions must be at least 1")
    @Max(value = 30, message = "Number of questions cannot exceed 30")
    private Integer numberOfQuestions = 10;

    @Size(max = 120, message = "Topic must be at most 120 characters")
    private String topic;

    @Min(value = 0, message = "Time limit cannot be negative")
    @Max(value = 300, message = "Time limit per question cannot exceed 300 seconds")
    private Integer timeLimitPerQuestionSeconds = 0;

    public McqGenerateRequest() {}

    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }

    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }

    public Integer getNumberOfQuestions() { return numberOfQuestions; }
    public void setNumberOfQuestions(Integer numberOfQuestions) { this.numberOfQuestions = numberOfQuestions; }

    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }

    public Integer getTimeLimitPerQuestionSeconds() { return timeLimitPerQuestionSeconds; }
    public void setTimeLimitPerQuestionSeconds(Integer timeLimitPerQuestionSeconds) {
        this.timeLimitPerQuestionSeconds = timeLimitPerQuestionSeconds;
    }
}
