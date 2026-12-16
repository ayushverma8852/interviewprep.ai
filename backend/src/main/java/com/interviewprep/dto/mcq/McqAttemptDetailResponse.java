package com.interviewprep.dto.mcq;

import java.time.LocalDateTime;
import java.util.List;

public class McqAttemptDetailResponse {
    private Long attemptId;
    private Long quizId;
    private String subject;
    private String topic;
    private String difficulty;
    private String status;
    private Integer totalQuestions;
    private Integer timeLimitPerQuestionSeconds;
    private LocalDateTime startedAt;
    private LocalDateTime completedAt;

    // Active quiz payload (sanitized: NEVER includes correctOption or explanation)
    private List<McqQuestionPublicDto> questions;

    // Completed quiz result payload (populated ONLY after COMPLETED submission)
    private Integer correctCount;
    private Integer incorrectCount;
    private Integer unattemptedCount;
    private Integer score;
    private Double accuracy;
    private Integer timeTakenSeconds;
    private String performanceSummary;
    private List<McqTopicBreakdownDto> topicBreakdown;
    private List<McqQuestionReviewDto> reviewQuestions;

    public McqAttemptDetailResponse() {}

    public Long getAttemptId() { return attemptId; }
    public void setAttemptId(Long attemptId) { this.attemptId = attemptId; }

    public Long getQuizId() { return quizId; }
    public void setQuizId(Long quizId) { this.quizId = quizId; }

    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }

    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }

    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Integer getTotalQuestions() { return totalQuestions; }
    public void setTotalQuestions(Integer totalQuestions) { this.totalQuestions = totalQuestions; }

    public Integer getTimeLimitPerQuestionSeconds() { return timeLimitPerQuestionSeconds; }
    public void setTimeLimitPerQuestionSeconds(Integer timeLimitPerQuestionSeconds) {
        this.timeLimitPerQuestionSeconds = timeLimitPerQuestionSeconds;
    }

    public LocalDateTime getStartedAt() { return startedAt; }
    public void setStartedAt(LocalDateTime startedAt) { this.startedAt = startedAt; }

    public LocalDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(LocalDateTime completedAt) { this.completedAt = completedAt; }

    public List<McqQuestionPublicDto> getQuestions() { return questions; }
    public void setQuestions(List<McqQuestionPublicDto> questions) { this.questions = questions; }

    public Integer getCorrectCount() { return correctCount; }
    public void setCorrectCount(Integer correctCount) { this.correctCount = correctCount; }

    public Integer getIncorrectCount() { return incorrectCount; }
    public void setIncorrectCount(Integer incorrectCount) { this.incorrectCount = incorrectCount; }

    public Integer getUnattemptedCount() { return unattemptedCount; }
    public void setUnattemptedCount(Integer unattemptedCount) { this.unattemptedCount = unattemptedCount; }

    public Integer getScore() { return score; }
    public void setScore(Integer score) { this.score = score; }

    public Double getAccuracy() { return accuracy; }
    public void setAccuracy(Double accuracy) { this.accuracy = accuracy; }

    public Integer getTimeTakenSeconds() { return timeTakenSeconds; }
    public void setTimeTakenSeconds(Integer timeTakenSeconds) { this.timeTakenSeconds = timeTakenSeconds; }

    public String getPerformanceSummary() { return performanceSummary; }
    public void setPerformanceSummary(String performanceSummary) { this.performanceSummary = performanceSummary; }

    public List<McqTopicBreakdownDto> getTopicBreakdown() { return topicBreakdown; }
    public void setTopicBreakdown(List<McqTopicBreakdownDto> topicBreakdown) { this.topicBreakdown = topicBreakdown; }

    public List<McqQuestionReviewDto> getReviewQuestions() { return reviewQuestions; }
    public void setReviewQuestions(List<McqQuestionReviewDto> reviewQuestions) { this.reviewQuestions = reviewQuestions; }
}
