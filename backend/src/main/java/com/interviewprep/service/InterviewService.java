package com.interviewprep.service;

import com.interviewprep.dto.*;
import com.interviewprep.dto.ai.AiQuestionItemDto;
import com.interviewprep.entity.*;
import com.interviewprep.exception.AiServiceException;
import com.interviewprep.exception.BadRequestException;
import com.interviewprep.exception.ResourceNotFoundException;
import com.interviewprep.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import java.util.stream.Collectors;

@Service
public class InterviewService {

    private static final Logger logger = LoggerFactory.getLogger(InterviewService.class);

    private final InterviewRepository interviewRepository;
    private final InterviewQuestionRepository questionRepository;
    private final InterviewAnswerRepository answerRepository;
    private final UserRepository userRepository;
    private final AiServiceClient aiServiceClient;
    private final EvaluationService evaluationService;
    private final ConcurrentHashMap<Long, Object> creationLocks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, Object> completionLocks = new ConcurrentHashMap<>();

    @Autowired(required = false)
    private TransactionTemplate transactionTemplate;

    public InterviewService(
        InterviewRepository interviewRepository,
        InterviewQuestionRepository questionRepository,
        InterviewAnswerRepository answerRepository,
        UserRepository userRepository,
        AiServiceClient aiServiceClient,
        @Lazy EvaluationService evaluationService
    ) {
        this.interviewRepository = interviewRepository;
        this.questionRepository = questionRepository;
        this.answerRepository = answerRepository;
        this.userRepository = userRepository;
        this.aiServiceClient = aiServiceClient;
        this.evaluationService = evaluationService;
    }

    private <T> T inTransaction(Supplier<T> action) {
        if (transactionTemplate != null) {
            return transactionTemplate.execute(status -> action.get());
        }
        return action.get();
    }

    private String normalizeDifficulty(String raw) {
        if (raw == null) return "Intermediate";
        String trimmed = raw.trim().toLowerCase();
        return switch (trimmed) {
            case "beginner" -> "Beginner";
            case "advanced" -> "Advanced";
            default -> "Intermediate";
        };
    }

    private String normalizeInterviewType(String raw) {
        if (raw == null) return "Technical";
        String trimmed = raw.trim().toLowerCase();
        return switch (trimmed) {
            case "hr" -> "HR";
            case "mixed" -> "Mixed";
            default -> "Technical";
        };
    }

    public InterviewResponse createInterview(Long userId, CreateInterviewRequest request) {
        Object lock = creationLocks.computeIfAbsent(userId, k -> new Object());
        synchronized (lock) {
            User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));

            String technology = request.getTechnology().trim();
            String difficulty = normalizeDifficulty(request.getDifficulty());
            String interviewType = normalizeInterviewType(request.getInterviewType());
            int requestedCount = request.getNumberOfQuestions() != null ? request.getNumberOfQuestions() : 5;

            // Fetch questions from AI Microservice OUTSIDE any open DB transaction
            List<AiQuestionItemDto> aiQuestions = aiServiceClient.generateQuestions(
                technology,
                difficulty,
                interviewType,
                requestedCount
            );

            List<AiQuestionItemDto> validQuestions = aiQuestions.stream()
                .filter(q -> q != null && q.getQuestionText() != null && !q.getQuestionText().isBlank())
                .collect(Collectors.toList());

            if (validQuestions.isEmpty()) {
                throw new AiServiceException("AI microservice returned no valid questions for " + technology);
            }

            return inTransaction(() -> {
                Interview interview = new Interview(
                    user,
                    technology,
                    difficulty,
                    interviewType,
                    validQuestions.size()
                );
                Interview savedInterview = interviewRepository.save(interview);

                List<InterviewQuestion> questionsToSave = new ArrayList<>();
                int order = 1;
                for (AiQuestionItemDto item : validQuestions) {
                    String concepts = item.getExpectedConcepts() != null
                        ? String.join(",", item.getExpectedConcepts())
                        : "";
                    InterviewQuestion q = new InterviewQuestion(
                        savedInterview,
                        order++,
                        item.getQuestionText().trim(),
                        item.getTopic() != null && !item.getTopic().isBlank() ? item.getTopic().trim() : technology,
                        item.getDifficulty() != null && !item.getDifficulty().isBlank() ? item.getDifficulty().trim() : difficulty,
                        concepts,
                        item.getSampleIdealAnswer() != null ? item.getSampleIdealAnswer().trim() : ""
                    );
                    questionsToSave.add(q);
                }

                List<InterviewQuestion> savedQuestions = questionRepository.saveAll(questionsToSave);
                logger.info("Created interview id={} for userId={} ({}, {}, {} questions)",
                    savedInterview.getId(), userId, technology, difficulty, savedQuestions.size());
                return InterviewResponse.fromEntity(savedInterview, savedQuestions);
            });
        }
    }

    @Transactional(readOnly = true)
    public InterviewResponse getInterviewById(Long interviewId, Long userId) {
        Interview interview = interviewRepository.findById(interviewId)
            .orElseThrow(() -> new ResourceNotFoundException("Interview not found with id: " + interviewId));

        if (!interview.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Unauthorized access to interview session.");
        }

        List<InterviewQuestion> questions = questionRepository.findByInterviewIdOrderByQuestionOrderAsc(interviewId);
        InterviewResponse response = InterviewResponse.fromEntity(interview, questions);

        List<InterviewAnswer> answers = answerRepository.findByInterviewId(interviewId);
        if (answers != null && !answers.isEmpty()) {
            Map<Long, String> savedMap = new HashMap<>();
            for (InterviewAnswer ans : answers) {
                if (ans.getQuestion() != null && ans.getStudentAnswer() != null) {
                    savedMap.put(ans.getQuestion().getId(), ans.getStudentAnswer());
                }
            }
            response.setSavedAnswers(savedMap);
        }
        return response;
    }

    @Transactional(readOnly = true)
    public List<InterviewResponse> getUserInterviews(Long userId) {
        List<Interview> interviews = interviewRepository.findByUserIdOrderByCreatedAtDesc(userId);
        return interviews.stream().map(InterviewResponse::fromEntitySummary).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<InterviewResponse> getUserInterviews(
        Long userId, String technology, String difficulty, String status, Integer page, Integer size
    ) {
        String cleanTech = normalizeFilter(technology);
        String cleanDiff = normalizeFilter(difficulty);
        String cleanStatus = normalizeFilter(status);

        boolean hasFilters = cleanTech != null || cleanDiff != null || cleanStatus != null;
        boolean hasPagination = page != null || size != null;

        if (!hasFilters && !hasPagination) {
            return getUserInterviews(userId);
        }

        int safePage = page != null && page >= 0 ? page : 0;
        int safeSize = size != null && size > 0 ? Math.min(size, 100) : (hasPagination ? 20 : 1000);
        Pageable pageable = PageRequest.of(safePage, safeSize);

        Page<Interview> results = interviewRepository.findFilteredByUserId(
            userId, cleanTech, cleanDiff, cleanStatus, pageable
        );
        return results.getContent().stream()
            .map(InterviewResponse::fromEntitySummary)
            .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public PagedResponse<InterviewResponse> getUserInterviewsPaged(
        Long userId, String technology, String difficulty, String status, int page, int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, 100));
        Page<Interview> results = interviewRepository.findFilteredByUserId(
            userId,
            normalizeFilter(technology),
            normalizeFilter(difficulty),
            normalizeFilter(status),
            PageRequest.of(safePage, safeSize)
        );

        List<InterviewResponse> items = results.getContent().stream()
            .map(InterviewResponse::fromEntitySummary)
            .collect(Collectors.toList());

        return new PagedResponse<>(
            items,
            results.getNumber(),
            results.getSize(),
            results.getTotalElements(),
            results.getTotalPages(),
            results.hasNext()
        );
    }

    private String normalizeFilter(String raw) {
        if (raw == null || raw.isBlank() || "all".equalsIgnoreCase(raw.trim())) {
            return null;
        }
        return raw.trim();
    }

    @Transactional
    public void submitAnswer(Long interviewId, Long userId, SubmitAnswerRequest request) {
        Interview interview = interviewRepository.findById(interviewId)
            .orElseThrow(() -> new ResourceNotFoundException("Interview not found: " + interviewId));

        if (!interview.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Unauthorized access to this interview session.");
        }

        if ("COMPLETED".equalsIgnoreCase(interview.getStatus())) {
            throw new BadRequestException("Cannot submit or edit answers on a completed interview.");
        }

        InterviewQuestion question = questionRepository.findById(request.getQuestionId())
            .orElseThrow(() -> new ResourceNotFoundException("Question not found: " + request.getQuestionId()));

        if (question.getInterview() == null || !question.getInterview().getId().equals(interviewId)) {
            throw new BadRequestException("Question " + request.getQuestionId() + " does not belong to interview session: " + interviewId);
        }

        String sanitizedAnswer = request.getStudentAnswer() != null ? request.getStudentAnswer() : "";
        InterviewAnswer answer = answerRepository.findByInterviewIdAndQuestionId(interviewId, request.getQuestionId())
            .orElse(new InterviewAnswer(interview, question, sanitizedAnswer));

        answer.setStudentAnswer(sanitizedAnswer);
        answerRepository.save(answer);
    }

    public InterviewResponse completeInterview(Long interviewId, Long userId) {
        Object lock = completionLocks.computeIfAbsent(interviewId, k -> new Object());
        synchronized (lock) {
            Interview interview = interviewRepository.findById(interviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview not found: " + interviewId));

            if (!interview.getUser().getId().equals(userId)) {
                throw new AccessDeniedException("Unauthorized access to this interview.");
            }

            // Idempotent: If already completed and has score, return existing result without duplicate re-evaluation
            if ("COMPLETED".equals(interview.getStatus()) && interview.getTotalScore() != null) {
                List<InterviewQuestion> questions = questionRepository.findByInterviewIdOrderByQuestionOrderAsc(interviewId);
                return InterviewResponse.fromEntity(interview, questions);
            }

            // Evaluate via AI service OUTSIDE any long transaction; EvaluationService persists atomically on full success
            evaluationService.evaluateInterview(interview);

            Interview savedInterview = inTransaction(() -> {
                interview.setStatus("COMPLETED");
                if (interview.getCompletedAt() == null) {
                    interview.setCompletedAt(LocalDateTime.now());
                }
                return interviewRepository.save(interview);
            });

            List<InterviewQuestion> questions = questionRepository.findByInterviewIdOrderByQuestionOrderAsc(interviewId);
            logger.info("Completed interview id={} for userId={} with score={}",
                interviewId, userId, savedInterview.getTotalScore());
            return InterviewResponse.fromEntity(savedInterview, questions);
        }
    }

    @Transactional
    public void deleteInterview(Long interviewId, Long userId) {
        Interview interview = interviewRepository.findById(interviewId)
            .orElseThrow(() -> new ResourceNotFoundException("Interview not found: " + interviewId));

        if (!interview.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Unauthorized access to this interview.");
        }

        // Delete dependent evaluations before answers/questions to avoid non-null FK constraint issues in JPA/Hibernate
        interview.getEvaluations().clear();
        interviewRepository.flush();
        interview.getAnswers().clear();
        interviewRepository.flush();
        interview.getQuestions().clear();
        interviewRepository.flush();
        interviewRepository.delete(interview);
        completionLocks.remove(interviewId);
        logger.info("Deleted interview id={} for userId={}", interviewId, userId);
    }
}
