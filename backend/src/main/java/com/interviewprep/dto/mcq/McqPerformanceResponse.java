package com.interviewprep.dto.mcq;

import java.util.List;

public class McqPerformanceResponse {
    private Integer totalQuizzesAttempted;
    private Integer completedQuizzes;
    private Double averageScore;
    private Double overallAccuracy;
    private Integer bestScore;
    private Integer totalQuestionsAnswered;
    private Integer totalCorrectAnswers;
    private List<McqAttemptSummaryDto> recentAttempts;
    private List<SubjectStatsDto> subjectPerformance;
    private List<McqTopicBreakdownDto> topicPerformance;

    public static class SubjectStatsDto {
        private String subject;
        private Integer attemptsCount;
        private Double averageScore;
        private Double accuracy;

        public SubjectStatsDto() {}

        public SubjectStatsDto(String subject, Integer attemptsCount, Double averageScore, Double accuracy) {
            this.subject = subject;
            this.attemptsCount = attemptsCount;
            this.averageScore = averageScore;
            this.accuracy = accuracy;
        }

        public String getSubject() { return subject; }
        public void setSubject(String subject) { this.subject = subject; }

        public Integer getAttemptsCount() { return attemptsCount; }
        public void setAttemptsCount(Integer attemptsCount) { this.attemptsCount = attemptsCount; }

        public Double getAverageScore() { return averageScore; }
        public void setAverageScore(Double averageScore) { this.averageScore = averageScore; }

        public Double getAccuracy() { return accuracy; }
        public void setAccuracy(Double accuracy) { this.accuracy = accuracy; }
    }

    public McqPerformanceResponse() {}

    public Integer getTotalQuizzesAttempted() { return totalQuizzesAttempted; }
    public void setTotalQuizzesAttempted(Integer totalQuizzesAttempted) { this.totalQuizzesAttempted = totalQuizzesAttempted; }

    public Integer getCompletedQuizzes() { return completedQuizzes; }
    public void setCompletedQuizzes(Integer completedQuizzes) { this.completedQuizzes = completedQuizzes; }

    public Double getAverageScore() { return averageScore; }
    public void setAverageScore(Double averageScore) { this.averageScore = averageScore; }

    public Double getOverallAccuracy() { return overallAccuracy; }
    public void setOverallAccuracy(Double overallAccuracy) { this.overallAccuracy = overallAccuracy; }

    public Integer getBestScore() { return bestScore; }
    public void setBestScore(Integer bestScore) { this.bestScore = bestScore; }

    public Integer getTotalQuestionsAnswered() { return totalQuestionsAnswered; }
    public void setTotalQuestionsAnswered(Integer totalQuestionsAnswered) {
        this.totalQuestionsAnswered = totalQuestionsAnswered;
    }

    public Integer getTotalCorrectAnswers() { return totalCorrectAnswers; }
    public void setTotalCorrectAnswers(Integer totalCorrectAnswers) { this.totalCorrectAnswers = totalCorrectAnswers; }

    public List<McqAttemptSummaryDto> getRecentAttempts() { return recentAttempts; }
    public void setRecentAttempts(List<McqAttemptSummaryDto> recentAttempts) { this.recentAttempts = recentAttempts; }

    public List<SubjectStatsDto> getSubjectPerformance() { return subjectPerformance; }
    public void setSubjectPerformance(List<SubjectStatsDto> subjectPerformance) { this.subjectPerformance = subjectPerformance; }

    public List<McqTopicBreakdownDto> getTopicPerformance() { return topicPerformance; }
    public void setTopicPerformance(List<McqTopicBreakdownDto> topicPerformance) { this.topicPerformance = topicPerformance; }
}
