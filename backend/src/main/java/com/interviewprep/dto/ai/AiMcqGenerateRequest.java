package com.interviewprep.dto.ai;

public class AiMcqGenerateRequest {
    private String subject;
    private String difficulty;
    private int numberOfQuestions;
    private String topic;

    public AiMcqGenerateRequest() {}

    public AiMcqGenerateRequest(String subject, String difficulty, int numberOfQuestions, String topic) {
        this.subject = subject;
        this.difficulty = difficulty;
        this.numberOfQuestions = numberOfQuestions;
        this.topic = topic;
    }

    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }

    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }

    public int getNumberOfQuestions() { return numberOfQuestions; }
    public void setNumberOfQuestions(int numberOfQuestions) { this.numberOfQuestions = numberOfQuestions; }

    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }
}
