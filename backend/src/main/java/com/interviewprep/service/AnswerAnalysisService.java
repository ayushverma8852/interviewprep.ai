package com.interviewprep.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewprep.dto.analysis.AnalyzeAnswerRequest;
import com.interviewprep.dto.analysis.AnswerAuthenticityHistorySummaryDto;
import com.interviewprep.dto.analysis.AnswerAuthenticityReportResponse;
import com.interviewprep.entity.AnswerAuthenticityReport;
import com.interviewprep.entity.Interview;
import com.interviewprep.entity.InterviewQuestion;
import com.interviewprep.entity.User;
import com.interviewprep.exception.BadRequestException;
import com.interviewprep.exception.ResourceNotFoundException;
import com.interviewprep.repository.AnswerAuthenticityReportRepository;
import com.interviewprep.repository.InterviewQuestionRepository;
import com.interviewprep.repository.InterviewRepository;
import com.interviewprep.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AnswerAnalysisService {

    private static final Logger logger = LoggerFactory.getLogger(AnswerAnalysisService.class);

    private final AnswerAuthenticityReportRepository reportRepository;
    private final UserRepository userRepository;
    private final InterviewRepository interviewRepository;
    private final AiServiceClient aiServiceClient;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final ConcurrentHashMap<String, Object> dedupLocks = new ConcurrentHashMap<>();

    @Autowired(required = false)
    private InterviewQuestionRepository questionRepository;

    public AnswerAnalysisService(
        AnswerAuthenticityReportRepository reportRepository,
        UserRepository userRepository,
        InterviewRepository interviewRepository,
        AiServiceClient aiServiceClient
    ) {
        this.reportRepository = reportRepository;
        this.userRepository = userRepository;
        this.interviewRepository = interviewRepository;
        this.aiServiceClient = aiServiceClient;
    }

    @Transactional
    public AnswerAuthenticityReportResponse analyzeAiContent(Long userId, AnalyzeAnswerRequest request) {
        String cleanedText = validateAndTrimText(request);
        Interview interview = resolveAuthorizedInterview(userId, request.getInterviewId());
        validateQuestionRelationship(interview, request.getQuestionId());

        Map<String, Object> aiContentResult = aiServiceClient.analyzeAiContent(
            cleanedText,
            request.getQuestionText(),
            request.getTechnology()
        );

        Map<String, Object> wrapper = new LinkedHashMap<>();
        wrapper.put("wordCount", countWords(cleanedText));
        wrapper.put("characterCount", cleanedText.length());
        wrapper.put("aiContent", aiContentResult);
        wrapper.put("plagiarism", null);
        wrapper.put("answerQuality", null);
        wrapper.put("analyzedAt", Instant.now().toString());

        return finalizeReport(userId, null, interview, request, cleanedText, "AI_CONTENT", wrapper);
    }

    @Transactional
    public AnswerAuthenticityReportResponse analyzePlagiarism(Long userId, AnalyzeAnswerRequest request) {
        String cleanedText = validateAndTrimText(request);
        Interview interview = resolveAuthorizedInterview(userId, request.getInterviewId());
        validateQuestionRelationship(interview, request.getQuestionId());

        Map<String, Object> plagiarismResult = aiServiceClient.analyzePlagiarism(
            cleanedText,
            request.getQuestionText(),
            request.getTechnology()
        );

        Map<String, Object> wrapper = new LinkedHashMap<>();
        wrapper.put("wordCount", countWords(cleanedText));
        wrapper.put("characterCount", cleanedText.length());
        wrapper.put("aiContent", null);
        wrapper.put("plagiarism", plagiarismResult);
        wrapper.put("answerQuality", null);
        wrapper.put("analyzedAt", Instant.now().toString());

        return finalizeReport(userId, null, interview, request, cleanedText, "PLAGIARISM", wrapper);
    }

    @Transactional
    public AnswerAuthenticityReportResponse analyzeFull(Long userId, AnalyzeAnswerRequest request) {
        String cleanedText = validateAndTrimText(request);
        Interview interview = resolveAuthorizedInterview(userId, request.getInterviewId());
        validateQuestionRelationship(interview, request.getQuestionId());

        String answerHash = computeSha256(cleanedText);
        boolean shouldSave = request.getSaveToHistory() == null || Boolean.TRUE.equals(request.getSaveToHistory());

        if (shouldSave && interview != null && request.getQuestionId() != null) {
            Optional<AnswerAuthenticityReport> existingOpt = reportRepository
                .findFirstByUserIdAndInterviewIdAndQuestionIdAndAnswerHashOrderByCreatedAtDesc(
                    userId, interview.getId(), request.getQuestionId(), answerHash
                );
            if (existingOpt.isPresent()) {
                return toResponseFromEntity(existingOpt.get());
            }
        }

        Map<String, Object> fullResult = (interview == null)
            ? aiServiceClient.analyzeFull(
                cleanedText,
                request.getQuestionText(),
                request.getTechnology()
            )
            : aiServiceClient.analyzeFull(
                cleanedText,
                request.getQuestionText(),
                request.getTechnology(),
                false
            );

        String type = interview != null ? "INTERVIEW_ANSWER" : "FULL";
        return finalizeReport(userId, null, interview, request, cleanedText, type, fullResult);
    }

    @Transactional(readOnly = true)
    public List<AnswerAuthenticityHistorySummaryDto> getHistory(Long userId) {
        return reportRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
            .map(this::toSummaryDto)
            .toList();
    }

    @Transactional(readOnly = true)
    public AnswerAuthenticityReportResponse getReportById(Long userId, Long reportId) {
        AnswerAuthenticityReport report = findAuthorizedReport(userId, reportId);
        return toResponseFromEntity(report);
    }

    @Transactional
    public void deleteReport(Long userId, Long reportId) {
        AnswerAuthenticityReport report = findAuthorizedReport(userId, reportId);
        reportRepository.delete(report);
    }

    @Transactional(readOnly = true)
    public Map<Long, AnswerAuthenticityReportResponse> getInterviewReportsByQuestionId(Long userId, Long interviewId) {
        if (userId == null || interviewId == null) {
            return Collections.emptyMap();
        }
        List<AnswerAuthenticityReport> reports =
            reportRepository.findByUserIdAndInterviewIdOrderByCreatedAtDesc(userId, interviewId);
        Map<Long, AnswerAuthenticityReportResponse> byQuestionId = new LinkedHashMap<>();
        for (AnswerAuthenticityReport r : reports) {
            if (r.getQuestionId() != null && !byQuestionId.containsKey(r.getQuestionId())) {
                byQuestionId.put(r.getQuestionId(), toResponseFromEntity(r));
            }
        }
        return byQuestionId;
    }

    /**
     * Pure network call executed safely in background/concurrent tasks without holding any DB session.
     * Never throws; returns null on provider unavailability so technical scoring is never blocked or invalidated.
     */
    public Map<String, Object> fetchAuthenticityPayloadSafely(
        Long interviewId,
        Long questionId,
        String questionText,
        String technology,
        String studentAnswer
    ) {
        if (studentAnswer == null || studentAnswer.trim().isEmpty()
            || "[No response provided]".equals(studentAnswer.trim())) {
            return null;
        }
        String cleaned = studentAnswer.trim();
        if (cleaned.length() > 25000) {
            cleaned = cleaned.substring(0, 25000);
        }
        try {
            return aiServiceClient.analyzeFull(cleaned, questionText, technology, false);
        } catch (Exception ex) {
            logger.warn(
                "Answer authenticity analysis unavailable for interviewId={} questionId={}: {}",
                interviewId,
                questionId,
                ex.getMessage()
            );
            return null;
        }
    }

    /**
     * Persists a batch of completed authenticity payloads for an interview in one clean transaction,
     * deduplicating by (userId, interviewId, questionId, answerHash).
     */
    @Transactional
    public void persistInterviewAuthenticityBatch(
        Long userId,
        Long interviewId,
        String technology,
        List<AuthenticityBatchEntry> entries
    ) {
        if (userId == null || interviewId == null || entries == null || entries.isEmpty()) {
            return;
        }
        User user = userRepository.findById(userId).orElse(null);
        if (user == null) {
            return;
        }

        List<AnswerAuthenticityReport> existingList =
            reportRepository.findByUserIdAndInterviewIdOrderByCreatedAtDesc(userId, interviewId);
        Set<String> existingKeys = new HashSet<>();
        for (AnswerAuthenticityReport r : existingList) {
            if (r.getQuestionId() != null && r.getAnswerHash() != null) {
                existingKeys.add(r.getQuestionId() + "::" + r.getAnswerHash());
            } else if (r.getQuestionId() != null) {
                existingKeys.add(String.valueOf(r.getQuestionId()));
            }
        }

        List<AnswerAuthenticityReport> toSave = new ArrayList<>();
        for (AuthenticityBatchEntry entry : entries) {
            if (entry.payload == null || entry.question == null || entry.cleanedAnswer == null) {
                continue;
            }
            String answerHash = computeSha256(entry.cleanedAnswer);
            String compositeKey = entry.question.getId() + "::" + answerHash;
            if (existingKeys.contains(compositeKey) || existingKeys.contains(String.valueOf(entry.question.getId()))) {
                continue;
            }

            AnswerAuthenticityReport entity = buildReportEntity(
                user,
                interviewId,
                entry.question.getId(),
                technology,
                entry.question.getQuestionText(),
                entry.cleanedAnswer,
                answerHash,
                "INTERVIEW_ANSWER",
                entry.payload
            );
            toSave.add(entity);
            existingKeys.add(compositeKey);
        }

        if (!toSave.isEmpty()) {
            reportRepository.saveAll(toSave);
        }
    }

    public static class AuthenticityBatchEntry {
        public final InterviewQuestion question;
        public final String cleanedAnswer;
        public final Map<String, Object> payload;

        public AuthenticityBatchEntry(InterviewQuestion question, String cleanedAnswer, Map<String, Object> payload) {
            this.question = question;
            this.cleanedAnswer = cleanedAnswer;
            this.payload = payload;
        }
    }

    @Transactional
    public AnswerAuthenticityReportResponse analyzeAndAttachForInterviewAnswer(
        User user,
        Interview interview,
        InterviewQuestion question,
        String studentAnswer
    ) {
        if (user == null || interview == null || question == null) {
            return null;
        }
        if (studentAnswer == null || studentAnswer.trim().isEmpty()
            || "[No response provided]".equals(studentAnswer.trim())) {
            return null;
        }

        String cleaned = studentAnswer.trim();
        if (cleaned.length() > 25000) {
            cleaned = cleaned.substring(0, 25000);
        }
        String answerHash = computeSha256(cleaned);

        Optional<AnswerAuthenticityReport> existingOpt = reportRepository
            .findFirstByUserIdAndInterviewIdAndQuestionIdAndAnswerHashOrderByCreatedAtDesc(
                user.getId(), interview.getId(), question.getId(), answerHash
            );
        if (existingOpt.isPresent()) {
            return toResponseFromEntity(existingOpt.get());
        }

        Map<String, Object> payload = fetchAuthenticityPayloadSafely(
            interview.getId(),
            question.getId(),
            question.getQuestionText(),
            interview.getTechnology(),
            cleaned
        );
        if (payload == null) {
            return null;
        }

        AnalyzeAnswerRequest req = new AnalyzeAnswerRequest(cleaned, question.getQuestionText(), interview.getTechnology());
        req.setInterviewId(interview.getId());
        req.setQuestionId(question.getId());
        req.setSaveToHistory(true);
        return finalizeReport(user.getId(), user, interview, req, cleaned, "INTERVIEW_ANSWER", payload);
    }

    private AnswerAuthenticityReport findAuthorizedReport(Long userId, Long reportId) {
        AnswerAuthenticityReport report = reportRepository.findById(reportId)
            .orElseThrow(() -> new ResourceNotFoundException("Analysis report not found with id: " + reportId));
        if (!report.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("You do not have permission to access this analysis report");
        }
        return report;
    }

    private Interview resolveAuthorizedInterview(Long userId, Long interviewId) {
        if (interviewId == null) {
            return null;
        }
        Interview interview = interviewRepository.findById(interviewId)
            .orElseThrow(() -> new ResourceNotFoundException("Interview not found with id: " + interviewId));
        if (!interview.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("You do not have permission to reference this interview");
        }
        return interview;
    }

    private void validateQuestionRelationship(Interview interview, Long questionId) {
        if (questionId == null) {
            return;
        }
        if (interview == null) {
            throw new BadRequestException("interviewId is required when questionId is specified");
        }
        if (questionRepository != null) {
            InterviewQuestion q = questionRepository.findById(questionId)
                .orElseThrow(() -> new ResourceNotFoundException("Question not found with id: " + questionId));
            if (q.getInterview() == null || !q.getInterview().getId().equals(interview.getId())) {
                throw new BadRequestException(
                    "Question " + questionId + " does not belong to interview " + interview.getId()
                );
            }
        }
    }

    private String validateAndTrimText(AnalyzeAnswerRequest request) {
        if (request == null || request.getText() == null || request.getText().trim().isEmpty()) {
            throw new BadRequestException("Submitted answer text must not be empty");
        }
        String trimmed = request.getText().trim();
        if (trimmed.length() > 25000) {
            throw new BadRequestException("Submitted answer text cannot exceed 25,000 characters");
        }
        return trimmed;
    }

    @SuppressWarnings("unchecked")
    private AnswerAuthenticityReportResponse finalizeReport(
        Long userId,
        User preloadedUser,
        Interview interview,
        AnalyzeAnswerRequest request,
        String cleanedText,
        String analysisType,
        Map<String, Object> payload
    ) {
        boolean shouldSave = request.getSaveToHistory() == null || Boolean.TRUE.equals(request.getSaveToHistory());
        if (!shouldSave) {
            AnswerAuthenticityReportResponse resp = new AnswerAuthenticityReportResponse();
            resp.setInterviewId(interview != null ? interview.getId() : null);
            resp.setQuestionId(request.getQuestionId());
            resp.setTechnology(request.getTechnology());
            resp.setQuestionText(request.getQuestionText());
            resp.setSubmittedAnswer(cleanedText);
            resp.setAnalysisType(analysisType);
            resp.setWordCount(asInteger(payload.get("wordCount"), countWords(cleanedText)));
            resp.setCharacterCount(asInteger(payload.get("characterCount"), cleanedText.length()));
            resp.setAiContent(asMap(payload.get("aiContent")));
            resp.setPlagiarism(asMap(payload.get("plagiarism")));
            resp.setOriginality(asMap(payload.get("originality")));
            resp.setWritingPatterns(asMap(payload.get("writingPatterns")));
            resp.setAnswerQuality(asMap(payload.get("answerQuality")));
            resp.setAnalyzedAt(payload.get("analyzedAt") != null ? String.valueOf(payload.get("analyzedAt")) : Instant.now().toString());
            resp.setCreatedAt(LocalDateTime.now());
            return resp;
        }

        String answerHash = computeSha256(cleanedText);
        Long interviewIdVal = interview != null ? interview.getId() : null;
        String lockKey = userId + ":" + interviewIdVal + ":" + request.getQuestionId() + ":" + answerHash;
        Object lock = dedupLocks.computeIfAbsent(lockKey, k -> new Object());

        synchronized (lock) {
            if (interviewIdVal != null && request.getQuestionId() != null) {
                Optional<AnswerAuthenticityReport> duplicate = reportRepository
                    .findFirstByUserIdAndInterviewIdAndQuestionIdAndAnswerHashOrderByCreatedAtDesc(
                        userId, interviewIdVal, request.getQuestionId(), answerHash
                    );
                if (duplicate.isPresent()) {
                    return toResponseFromEntity(duplicate.get());
                }
            }

            User user = preloadedUser != null
                ? preloadedUser
                : userRepository.findById(userId)
                    .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));

            AnswerAuthenticityReport entity = buildReportEntity(
                user,
                interviewIdVal,
                request.getQuestionId(),
                request.getTechnology(),
                request.getQuestionText(),
                cleanedText,
                answerHash,
                analysisType,
                payload
            );
            AnswerAuthenticityReport saved = reportRepository.save(entity);
            return toResponseFromEntity(saved);
        }
    }

    private AnswerAuthenticityReport buildReportEntity(
        User user,
        Long interviewId,
        Long questionId,
        String technology,
        String questionText,
        String cleanedText,
        String answerHash,
        String analysisType,
        Map<String, Object> payload
    ) {
        Map<String, Object> aiContent = asMap(payload.get("aiContent"));
        Map<String, Object> plagiarism = asMap(payload.get("plagiarism"));

        Integer wordCount = asInteger(payload.get("wordCount"), countWords(cleanedText));
        Integer charCount = asInteger(payload.get("characterCount"), cleanedText.length());

        Integer aiLikelihood = aiContent != null
            ? asInteger(
                aiContent.get("estimatedAiPatternScore") != null
                    ? aiContent.get("estimatedAiPatternScore")
                    : aiContent.get("estimatedAiLikelihood"),
                null
            )
            : null;
        Integer humanLikelihood = aiContent != null ? asInteger(aiContent.get("estimatedHumanWriting"), null) : null;
        String confidenceLevel = aiContent != null && aiContent.get("confidenceLevel") != null
            ? String.valueOf(aiContent.get("confidenceLevel"))
            : null;

        boolean plagiarismAvailable = plagiarism != null && Boolean.TRUE.equals(plagiarism.get("available"));
        Double similarityScore = plagiarism != null ? asDouble(plagiarism.get("similarityPercentage"), null) : null;
        String plagiarismStatusMsg = plagiarism != null && plagiarism.get("statusMessage") != null
            ? truncate(String.valueOf(plagiarism.get("statusMessage")), 250)
            : null;
        Object sourcesObj = plagiarism != null ? plagiarism.get("sources") : Collections.emptyList();

        AnswerAuthenticityReport entity = new AnswerAuthenticityReport();
        entity.setUser(user);
        entity.setInterviewId(interviewId);
        entity.setQuestionId(questionId);
        entity.setTechnology(truncate(technology, 80));
        entity.setQuestionText(questionText);
        entity.setSubmittedAnswer(cleanedText);
        entity.setAnswerHash(answerHash);
        entity.setAnalysisType(analysisType);
        entity.setWordCount(wordCount);
        entity.setCharacterCount(charCount);
        entity.setAiLikelihood(aiLikelihood);
        entity.setHumanLikelihood(humanLikelihood);
        entity.setConfidenceLevel(truncate(confidenceLevel, 30));
        entity.setSimilarityScore(similarityScore);
        entity.setPlagiarismAvailable(plagiarismAvailable);
        entity.setPlagiarismStatusMessage(plagiarismStatusMsg);
        entity.setMatchedSourcesJson(writeJsonSafe(sourcesObj));
        entity.setReportPayloadJson(writeJsonSafe(payload));
        return entity;
    }

    private AnswerAuthenticityReportResponse toResponseFromEntity(AnswerAuthenticityReport entity) {
        Map<String, Object> payload = readJsonMapSafe(entity.getReportPayloadJson());

        AnswerAuthenticityReportResponse resp = new AnswerAuthenticityReportResponse();
        resp.setId(entity.getId());
        resp.setInterviewId(entity.getInterviewId());
        resp.setQuestionId(entity.getQuestionId());
        resp.setTechnology(entity.getTechnology());
        resp.setQuestionText(entity.getQuestionText());
        resp.setSubmittedAnswer(entity.getSubmittedAnswer());
        resp.setAnalysisType(entity.getAnalysisType());
        resp.setWordCount(entity.getWordCount());
        resp.setCharacterCount(entity.getCharacterCount());
        resp.setAiContent(asMap(payload.get("aiContent")));
        resp.setPlagiarism(asMap(payload.get("plagiarism")));
        resp.setOriginality(asMap(payload.get("originality")));
        resp.setWritingPatterns(asMap(payload.get("writingPatterns")));
        resp.setAnswerQuality(asMap(payload.get("answerQuality")));
        resp.setAnalyzedAt(payload.get("analyzedAt") != null ? String.valueOf(payload.get("analyzedAt")) : null);
        resp.setCreatedAt(entity.getCreatedAt());
        return resp;
    }

    private AnswerAuthenticityHistorySummaryDto toSummaryDto(AnswerAuthenticityReport entity) {
        AnswerAuthenticityHistorySummaryDto dto = new AnswerAuthenticityHistorySummaryDto();
        dto.setId(entity.getId());
        dto.setInterviewId(entity.getInterviewId());
        dto.setQuestionId(entity.getQuestionId());
        dto.setTechnology(entity.getTechnology());
        dto.setQuestionText(entity.getQuestionText());
        dto.setAnswerPreview(truncate(entity.getSubmittedAnswer(), 140));
        dto.setAnalysisType(entity.getAnalysisType());
        dto.setWordCount(entity.getWordCount());
        dto.setCharacterCount(entity.getCharacterCount());
        dto.setAiLikelihood(entity.getAiLikelihood());
        dto.setHumanLikelihood(entity.getHumanLikelihood());
        dto.setConfidenceLevel(entity.getConfidenceLevel());
        dto.setSimilarityScore(entity.getSimilarityScore());
        dto.setPlagiarismAvailable(entity.getPlagiarismAvailable());
        dto.setPlagiarismStatusMessage(entity.getPlagiarismStatusMessage());
        dto.setCreatedAt(entity.getCreatedAt());
        return dto;
    }

    public static String computeSha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest((input != null ? input : "").getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            return Integer.toHexString(Objects.hashCode(input));
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> asMap(Object obj) {
        if (obj instanceof Map<?, ?> rawMap) {
            return (Map<String, Object>) rawMap;
        }
        return null;
    }

    private Integer asInteger(Object obj, Integer fallback) {
        if (obj instanceof Number num) {
            return num.intValue();
        }
        return fallback;
    }

    private Double asDouble(Object obj, Double fallback) {
        if (obj instanceof Number num) {
            return num.doubleValue();
        }
        return fallback;
    }

    private String writeJsonSafe(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj != null ? obj : Collections.emptyMap());
        } catch (Exception e) {
            return "{}";
        }
    }

    private Map<String, Object> readJsonMapSafe(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptyMap();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            return Collections.emptyMap();
        }
    }

    private int countWords(String text) {
        if (text == null || text.isBlank()) {
            return 0;
        }
        return text.trim().split("\\s+").length;
    }

    private String truncate(String val, int maxLen) {
        if (val == null) return null;
        return val.length() <= maxLen ? val : val.substring(0, maxLen);
    }
}
