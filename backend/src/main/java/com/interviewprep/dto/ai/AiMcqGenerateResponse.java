package com.interviewprep.dto.ai;

import java.util.List;

public class AiMcqGenerateResponse {
    private String status;
    private String provider;
    private String subject;
    private String difficulty;
    private String topic;
    private int count;
    private List<AiMcqQuestionItemDto> questions;

    public AiMcqGenerateResponse() {}

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }

    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }

    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }

    public int getCount() { return count; }
    public void setCount(int count) { this.count = count; }

    public List<AiMcqQuestionItemDto> getQuestions() { return questions; }
    public void setQuestions(List<AiMcqQuestionItemDto> questions) { this.questions = questions; }
}
