package com.interviewprep.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import java.time.LocalDateTime;

@Entity
@Table(name = "answer_authenticity_reports")
public class AnswerAuthenticityReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User user;

    @Column(name = "interview_id")
    private Long interviewId;

    @Column(name = "question_id")
    private Long questionId;

    @Column(length = 80)
    private String technology;

    @Column(name = "question_text", columnDefinition = "TEXT")
    private String questionText;

    @Column(name = "submitted_answer", nullable = false, columnDefinition = "LONGTEXT")
    private String submittedAnswer;

    @Column(name = "answer_hash", length = 64)
    private String answerHash;

    @Column(name = "analysis_type", nullable = false, length = 30)
    private String analysisType = "FULL";

    @Column(name = "word_count", nullable = false)
    private Integer wordCount = 0;

    @Column(name = "character_count", nullable = false)
    private Integer characterCount = 0;

    @Column(name = "ai_likelihood")
    private Integer aiLikelihood;

    @Column(name = "human_likelihood")
    private Integer humanLikelihood;

    @Column(name = "confidence_level", length = 30)
    private String confidenceLevel;

    @Column(name = "similarity_score")
    private Double similarityScore;

    @Column(name = "plagiarism_available", nullable = false)
    private Boolean plagiarismAvailable = Boolean.FALSE;

    @Column(name = "plagiarism_status_message", length = 255)
    private String plagiarismStatusMessage;

    @Column(name = "matched_sources_json", columnDefinition = "LONGTEXT")
    private String matchedSourcesJson;

    @Column(name = "report_payload_json", nullable = false, columnDefinition = "LONGTEXT")
    private String reportPayloadJson;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    public AnswerAuthenticityReport() {}

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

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

    public String getAnswerHash() { return answerHash; }
    public void setAnswerHash(String answerHash) { this.answerHash = answerHash; }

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

    public String getMatchedSourcesJson() { return matchedSourcesJson; }
    public void setMatchedSourcesJson(String matchedSourcesJson) { this.matchedSourcesJson = matchedSourcesJson; }

    public String getReportPayloadJson() { return reportPayloadJson; }
    public void setReportPayloadJson(String reportPayloadJson) { this.reportPayloadJson = reportPayloadJson; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
