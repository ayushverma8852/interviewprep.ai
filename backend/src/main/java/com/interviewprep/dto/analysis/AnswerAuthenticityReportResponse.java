package com.interviewprep.dto.analysis;

import java.time.LocalDateTime;
import java.util.Map;

public class AnswerAuthenticityReportResponse {

    private Long id;
    private Long interviewId;
    private Long questionId;
    private String technology;
    private String questionText;
    private String submittedAnswer;
    private String analysisType;
    private Integer wordCount;
    private Integer characterCount;
    private Map<String, Object> aiContent;
    private Map<String, Object> plagiarism;
    private Map<String, Object> originality;
    private Map<String, Object> writingPatterns;
    private Map<String, Object> answerQuality;
    private String analyzedAt;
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

    public String getSubmittedAnswer() { return submittedAnswer; }
    public void setSubmittedAnswer(String submittedAnswer) { this.submittedAnswer = submittedAnswer; }

    public String getAnalysisType() { return analysisType; }
    public void setAnalysisType(String analysisType) { this.analysisType = analysisType; }

    public Integer getWordCount() { return wordCount; }
    public void setWordCount(Integer wordCount) { this.wordCount = wordCount; }

    public Integer getCharacterCount() { return characterCount; }
    public void setCharacterCount(Integer characterCount) { this.characterCount = characterCount; }

    public Map<String, Object> getAiContent() { return aiContent; }
    public void setAiContent(Map<String, Object> aiContent) { this.aiContent = aiContent; }

    public Map<String, Object> getPlagiarism() { return plagiarism; }
    public void setPlagiarism(Map<String, Object> plagiarism) { this.plagiarism = plagiarism; }

    public Map<String, Object> getOriginality() { return originality; }
    public void setOriginality(Map<String, Object> originality) { this.originality = originality; }

    public Map<String, Object> getWritingPatterns() { return writingPatterns; }
    public void setWritingPatterns(Map<String, Object> writingPatterns) { this.writingPatterns = writingPatterns; }

    public Map<String, Object> getAnswerQuality() { return answerQuality; }
    public void setAnswerQuality(Map<String, Object> answerQuality) { this.answerQuality = answerQuality; }

    public String getAnalyzedAt() { return analyzedAt; }
    public void setAnalyzedAt(String analyzedAt) { this.analyzedAt = analyzedAt; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
