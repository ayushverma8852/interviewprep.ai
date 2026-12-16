package com.interviewprep.dto.ai;

import java.util.ArrayList;
import java.util.List;

public class AiBatchEvaluationRequest {
    private String technology;
    private String difficulty;
    private List<AiBatchEvaluationItemDto> items = new ArrayList<>();

    public AiBatchEvaluationRequest() {}

    public AiBatchEvaluationRequest(String technology, String difficulty, List<AiBatchEvaluationItemDto> items) {
        this.technology = technology;
        this.difficulty = difficulty;
        this.items = items != null ? items : new ArrayList<>();
    }

    public String getTechnology() { return technology; }
    public void setTechnology(String technology) { this.technology = technology; }

    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }

    public List<AiBatchEvaluationItemDto> getItems() { return items; }
    public void setItems(List<AiBatchEvaluationItemDto> items) { this.items = items; }
}
