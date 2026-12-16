package com.interviewprep.dto.mcq;

import java.time.LocalDateTime;
import java.util.List;

public class McqQuizResponse {
    private Long quizId;
    private String subject;
    private String topic;
    private String difficulty;
    private Integer totalQuestions;
    private Integer timeLimitPerQuestionSeconds;
    private String aiProvider;
    private LocalDateTime createdAt;
    private List<McqQuestionPublicDto> questions;

    public McqQuizResponse() {}

    public Long getQuizId() { return quizId; }
    public void setQuizId(Long quizId) { this.quizId = quizId; }

    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }

    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }

    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }

    public Integer getTotalQuestions() { return totalQuestions; }
    public void setTotalQuestions(Integer totalQuestions) { this.totalQuestions = totalQuestions; }

    public Integer getTimeLimitPerQuestionSeconds() { return timeLimitPerQuestionSeconds; }
    public void setTimeLimitPerQuestionSeconds(Integer timeLimitPerQuestionSeconds) {
        this.timeLimitPerQuestionSeconds = timeLimitPerQuestionSeconds;
    }

    public String getAiProvider() { return aiProvider; }
    public void setAiProvider(String aiProvider) { this.aiProvider = aiProvider; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public List<McqQuestionPublicDto> getQuestions() { return questions; }
    public void setQuestions(List<McqQuestionPublicDto> questions) { this.questions = questions; }
}
