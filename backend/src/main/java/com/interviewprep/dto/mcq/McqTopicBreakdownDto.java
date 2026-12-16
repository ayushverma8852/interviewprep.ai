package com.interviewprep.dto.mcq;

public class McqTopicBreakdownDto {
    private String topic;
    private Integer totalQuestions;
    private Integer correctCount;
    private Double accuracy;

    public McqTopicBreakdownDto() {}

    public McqTopicBreakdownDto(String topic, Integer totalQuestions, Integer correctCount, Double accuracy) {
        this.topic = topic;
        this.totalQuestions = totalQuestions;
        this.correctCount = correctCount;
        this.accuracy = accuracy;
    }

    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }

    public Integer getTotalQuestions() { return totalQuestions; }
    public void setTotalQuestions(Integer totalQuestions) { this.totalQuestions = totalQuestions; }

    public Integer getCorrectCount() { return correctCount; }
    public void setCorrectCount(Integer correctCount) { this.correctCount = correctCount; }

    public Double getAccuracy() { return accuracy; }
    public void setAccuracy(Double accuracy) { this.accuracy = accuracy; }
}
