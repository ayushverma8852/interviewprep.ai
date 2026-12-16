package com.interviewprep.dto.ai;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.ArrayList;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public class AiBatchEvaluationResponse {
    private List<AiEvaluationResponse> evaluations = new ArrayList<>();
    private String provider;
    private Integer totalItems;
    private Integer aiCallsMade;

    public AiBatchEvaluationResponse() {}

    public List<AiEvaluationResponse> getEvaluations() { return evaluations; }
    public void setEvaluations(List<AiEvaluationResponse> evaluations) { this.evaluations = evaluations; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public Integer getTotalItems() { return totalItems; }
    public void setTotalItems(Integer totalItems) { this.totalItems = totalItems; }

    public Integer getAiCallsMade() { return aiCallsMade; }
    public void setAiCallsMade(Integer aiCallsMade) { this.aiCallsMade = aiCallsMade; }
}
