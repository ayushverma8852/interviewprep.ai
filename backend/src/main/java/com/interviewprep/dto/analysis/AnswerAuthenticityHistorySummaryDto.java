package com.interviewprep.dto.analysis;

import java.time.LocalDateTime;

public class AnswerAuthenticityHistorySummaryDto {

    private Long id;
    private Long interviewId;
    private Long questionId;
    private String technology;
    private String questionText;
    private String answerPreview;
    private String analysisType;
    private Integer wordCount;
    private Integer characterCount;
    private Integer aiLikelihood;
    private Integer humanLikelihood;
    private String confidenceLevel;
    private Double similarityScore;
    private Boolean plagiarismAvailable;
    private String plagiarismStatusMessage;
    private LocalDateTime createdAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getInterviewId() { return interviewId; }
    public void setInterviewId(Long interviewId) { this.interviewId = interviewId; }

    public Long getQuestionId() { return questionId; }
    public void setQuestionId(Long questionId) { this.questionId = questionId; }

    public String getTechnology() { return technology; }
    public void setTechnology(String technology) { this.technology = technology; }

    public String getQuestionText() { return questionText; }
    public void setQuestionText(String questionText) { this.questionText = questionText; }

    public String getAnswerPreview() { return answerPreview; }
    public void setAnswerPreview(String answerPreview) { this.answerPreview = answerPreview; }

    public String getAnalysisType() { return analysisType; }
    public void setAnalysisType(String analysisType) { this.analysisType = analysisType; }

    public Integer getWordCount() { return wordCount; }
    public void setWordCount(Integer wordCount) { this.wordCount = wordCount; }

    public Integer getCharacterCount() { return characterCount; }
    public void setCharacterCount(Integer characterCount) { this.characterCount = characterCount; }

    public Integer getAiLikelihood() { return aiLikelihood; }
    public void setAiLikelihood(Integer aiLikelihood) { this.aiLikelihood = aiLikelihood; }

    public Integer getHumanLikelihood() { return humanLikelihood; }
    public void setHumanLikelihood(Integer humanLikelihood) { this.humanLikelihood = humanLikelihood; }

    public String getConfidenceLevel() { return confidenceLevel; }
    public void setConfidenceLevel(String confidenceLevel) { this.confidenceLevel = confidenceLevel; }

    public Double getSimilarityScore() { return similarityScore; }
    public void setSimilarityScore(Double similarityScore) { this.similarityScore = similarityScore; }

    public Boolean getPlagiarismAvailable() { return plagiarismAvailable; }
    public void setPlagiarismAvailable(Boolean plagiarismAvailable) { this.plagiarismAvailable = plagiarismAvailable; }

    public String getPlagiarismStatusMessage() { return plagiarismStatusMessage; }
    public void setPlagiarismStatusMessage(String plagiarismStatusMessage) { this.plagiarismStatusMessage = plagiarismStatusMessage; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
