package com.interviewprep.dto.ai;

import java.util.ArrayList;
import java.util.List;

public class AiBatchEvaluationItemDto {
    private String questionId;
    private String question;
    private List<String> expectedConcepts = new ArrayList<>();
    private String studentAnswer;
    private String difficulty;

    public AiBatchEvaluationItemDto() {}

    public AiBatchEvaluationItemDto(
        String questionId,
        String question,
        List<String> expectedConcepts,
        String studentAnswer,
        String difficulty
    ) {
        this.questionId = questionId;
        this.question = question;
        this.expectedConcepts = expectedConcepts != null ? expectedConcepts : new ArrayList<>();
        this.studentAnswer = studentAnswer != null ? studentAnswer : "";
        this.difficulty = difficulty;
    }

    public String getQuestionId() { return questionId; }
    public void setQuestionId(String questionId) { this.questionId = questionId; }

    public String getQuestion() { return question; }
    public void setQuestion(String question) { this.question = question; }

    public List<String> getExpectedConcepts() { return expectedConcepts; }
    public void setExpectedConcepts(List<String> expectedConcepts) { this.expectedConcepts = expectedConcepts; }

    public String getStudentAnswer() { return studentAnswer; }
    public void setStudentAnswer(String studentAnswer) { this.studentAnswer = studentAnswer; }

    public String getDifficulty() { return difficulty; }
    public void setDifficulty(String difficulty) { this.difficulty = difficulty; }
}
