package com.interviewprep.service;

import com.interviewprep.dto.EvaluationResultDto;
import com.interviewprep.dto.QuestionEvaluationDto;
import com.interviewprep.dto.ai.AiBatchEvaluationItemDto;
import com.interviewprep.dto.ai.AiEvaluationResponse;
import com.interviewprep.dto.analysis.AnswerAuthenticityReportResponse;
import com.interviewprep.entity.Evaluation;
import com.interviewprep.entity.Interview;
import com.interviewprep.entity.InterviewAnswer;
import com.interviewprep.entity.InterviewQuestion;
import com.interviewprep.exception.BadRequestException;
import com.interviewprep.exception.ResourceNotFoundException;
import com.interviewprep.repository.EvaluationRepository;
import com.interviewprep.repository.InterviewAnswerRepository;
import com.interviewprep.repository.InterviewQuestionRepository;
import com.interviewprep.repository.InterviewRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;
import java.util.concurrent.*;
import java.util.function.Supplier;

@Service
public class EvaluationService {

    private final EvaluationRepository evaluationRepository;
    private final InterviewQuestionRepository questionRepository;
    private final InterviewAnswerRepository answerRepository;
    private final InterviewRepository interviewRepository;
    private final AiServiceClient aiServiceClient;

    @Autowired(required = false)
    private TransactionTemplate transactionTemplate;

    @Autowired(required = false)
    private AnswerAnalysisService answerAnalysisService;

    public EvaluationService(
        EvaluationRepository evaluationRepository,
        InterviewQuestionRepository questionRepository,
        InterviewAnswerRepository answerRepository,
        InterviewRepository interviewRepository,
        AiServiceClient aiServiceClient
    ) {
        this.evaluationRepository = evaluationRepository;
        this.questionRepository = questionRepository;
        this.answerRepository = answerRepository;
        this.interviewRepository = interviewRepository;
        this.aiServiceClient = aiServiceClient;
    }

    private <T> T inTransaction(Supplier<T> action) {
        if (transactionTemplate != null) {
            return transactionTemplate.execute(status -> action.get());
        }
        return action.get();
    }

    public void evaluateInterview(Interview interview) {
        List<InterviewQuestion> questions = questionRepository.findByInterviewIdOrderByQuestionOrderAsc(interview.getId());
        if (questions == null || questions.isEmpty()) {
            throw new BadRequestException("Cannot evaluate an interview with no questions.");
        }

        // Concurrency & Idempotency Guard: if all questions already evaluated, recompute score without calling AI again
        List<Evaluation> existingEvaluations = evaluationRepository.findByInterviewId(interview.getId());
        if (existingEvaluations != null && existingEvaluations.size() == questions.size()) {
            int avgScore = (int) Math.round(existingEvaluations.stream().mapToInt(Evaluation::getScore).average().orElse(0.0));
            inTransaction(() -> {
                interview.setTotalScore(avgScore);
                return interviewRepository.save(interview);
            });
            backfillMissingAuthenticity(interview, existingEvaluations);
            return;
        }

        Map<Long, Evaluation> existingByQuestionId = new HashMap<>();
        if (existingEvaluations != null) {
            for (Evaluation ev : existingEvaluations) {
                if (ev.getQuestion() != null) {
                    existingByQuestionId.put(ev.getQuestion().getId(), ev);
                }
            }
        }

        List<InterviewAnswer> pendingAnswersToSave = new ArrayList<>();
        List<Evaluation> evaluationsToSave = new ArrayList<>();
        List<InterviewQuestion> pendingQuestions = new ArrayList<>();
        List<InterviewAnswer> pendingAnswers = new ArrayList<>();
        List<AiBatchEvaluationItemDto> batchItems = new ArrayList<>();
        int totalScoreAccumulator = 0;
        int evaluatedCount = 0;

        // Collect all unevaluated questions first without holding an open DB transaction
        for (InterviewQuestion question : questions) {
            Evaluation existingEval = existingByQuestionId.get(question.getId());
            if (existingEval != null) {
                totalScoreAccumulator += existingEval.getScore();
                evaluatedCount++;
                continue;
            }

            Optional<InterviewAnswer> existingAnswerOpt = answerRepository.findByInterviewIdAndQuestionId(
                interview.getId(), question.getId()
            );
            InterviewAnswer answer;
            boolean isNewFallback = false;
            if (existingAnswerOpt.isPresent()) {
                answer = existingAnswerOpt.get();
            } else {
                answer = new InterviewAnswer(interview, question, "[No response provided]");
                isNewFallback = true;
            }

            if (isNewFallback) {
                pendingAnswersToSave.add(answer);
            }

            List<String> concepts = question.getExpectedConcepts() != null && !question.getExpectedConcepts().isBlank()
                ? Arrays.asList(question.getExpectedConcepts().split(","))
                : Collections.emptyList();

            pendingQuestions.add(question);
            pendingAnswers.add(answer);
            batchItems.add(new AiBatchEvaluationItemDto(
                question.getId() != null ? String.valueOf(question.getId()) : null,
                question.getQuestionText(),
                concepts,
                answer.getStudentAnswer(),
                question.getDifficulty() != null ? question.getDifficulty() : interview.getDifficulty()
            ));
        }

        // Start bounded non-blocking authenticity tasks concurrently with technical AI evaluation
        Long ownerUserId = interview.getUser() != null ? interview.getUser().getId() : null;
        ExecutorService authExecutor = null;
        List<CompletableFuture<AnswerAnalysisService.AuthenticityBatchEntry>> authFutures = new ArrayList<>();
        if (answerAnalysisService != null && ownerUserId != null && !pendingQuestions.isEmpty()) {
            Map<Long, AnswerAuthenticityReportResponse> existingAuth =
                answerAnalysisService.getInterviewReportsByQuestionId(ownerUserId, interview.getId());
            int poolSize = Math.min(4, pendingQuestions.size());
            authExecutor = Executors.newFixedThreadPool(poolSize);
            for (int i = 0; i < pendingQuestions.size(); i++) {
                InterviewQuestion q = pendingQuestions.get(i);
                String rawAns = pendingAnswers.get(i).getStudentAnswer();
                String cleaned = rawAns != null ? rawAns.trim() : "";
                if (cleaned.isEmpty() || "[No response provided]".equals(cleaned) || existingAuth.containsKey(q.getId())) {
                    continue;
                }
                final String finalAns = cleaned.length() > 25000 ? cleaned.substring(0, 25000) : cleaned;
                authFutures.add(CompletableFuture.supplyAsync(() -> {
                    Map<String, Object> payload = answerAnalysisService.fetchAuthenticityPayloadSafely(
                        interview.getId(),
                        q.getId(),
                        q.getQuestionText(),
                        interview.getTechnology(),
                        finalAns
                    );
                    return new AnswerAnalysisService.AuthenticityBatchEntry(q, finalAns, payload);
                }, authExecutor));
            }
        }

        // Execute external AI evaluation outside any DB transaction:
        // Use a single batched AI request when 2+ answers need evaluation (5 answers -> 1 Groq call).
        List<AiEvaluationResponse> aiResponses = new ArrayList<>();
        try {
            if (pendingQuestions.size() == 1) {
                AiBatchEvaluationItemDto singleItem = batchItems.get(0);
                aiResponses.add(aiServiceClient.evaluateAnswer(
                    singleItem.getQuestion(),
                    singleItem.getExpectedConcepts(),
                    singleItem.getStudentAnswer(),
                    interview.getTechnology()
                ));
            } else if (pendingQuestions.size() > 1) {
                List<AiEvaluationResponse> batchResults = aiServiceClient.evaluateBatch(
                    interview.getTechnology(),
                    interview.getDifficulty(),
                    batchItems
                );
                if (batchResults == null || batchResults.size() != pendingQuestions.size()) {
                    throw new com.interviewprep.exception.AiServiceException(
                        "AI batch evaluation returned incomplete results for interview id: " + interview.getId()
                    );
                }
                aiResponses.addAll(batchResults);
            }
        } catch (RuntimeException ex) {
            if (authExecutor != null) {
                authExecutor.shutdownNow();
            }
            throw ex;
        }

        for (int i = 0; i < pendingQuestions.size(); i++) {
            InterviewQuestion question = pendingQuestions.get(i);
            InterviewAnswer answer = pendingAnswers.get(i);
            AiEvaluationResponse aiRes = aiResponses.get(i);

            if (aiRes == null || aiRes.getScore() == null) {
                throw new IllegalStateException("AI evaluation failed or returned null score for question id: " + question.getId());
            }
            if (aiRes.getScore() < 0 || aiRes.getScore() > 100) {
                throw new com.interviewprep.exception.AiServiceException(
                    "AI evaluation returned an out-of-range score (" + aiRes.getScore() + ") for question id: " + question.getId()
                );
            }

            int correctness = clampPercent(aiRes.getCorrectness());
            int relevance = clampPercent(aiRes.getRelevance());
            int completeness = clampPercent(aiRes.getCompleteness());
            String modelAnswer = (aiRes.getModelAnswer() != null && !aiRes.getModelAnswer().isBlank())
                ? aiRes.getModelAnswer().trim()
                : question.getSampleIdealAnswer();

            Evaluation evaluation = new Evaluation();
            evaluation.setInterview(interview);
            evaluation.setQuestion(question);
            evaluation.setAnswer(answer);
            evaluation.setScore(aiRes.getScore());
            evaluation.setCorrectness(correctness);
            evaluation.setRelevance(relevance);
            evaluation.setCompleteness(completeness);
            evaluation.setStrengths(aiRes.getStrengths() != null ? String.join("||", aiRes.getStrengths()) : "");
            evaluation.setWeaknesses(aiRes.getWeaknesses() != null ? String.join("||", aiRes.getWeaknesses()) : "");
            evaluation.setImprovementSuggestions(aiRes.getImprovementSuggestions() != null ? String.join("||", aiRes.getImprovementSuggestions()) : "");
            evaluation.setMatchedConcepts(aiRes.getMatchedConcepts() != null ? String.join(",", aiRes.getMatchedConcepts()) : "");
            evaluation.setMissedConcepts(aiRes.getMissedConcepts() != null ? String.join(",", aiRes.getMissedConcepts()) : "");
            evaluation.setModelAnswer(modelAnswer);
            evaluation.setExplanation(aiRes.getExplanation() != null ? aiRes.getExplanation() : "");
            evaluation.setAiProvider(aiRes.getProvider() != null ? aiRes.getProvider() : "groq");

            evaluationsToSave.add(evaluation);
            totalScoreAccumulator += aiRes.getScore();
            evaluatedCount++;
        }

        if (evaluatedCount != questions.size()) {
            throw new IllegalStateException("Evaluation incomplete: expected " + questions.size() + " evaluated answers but got " + evaluatedCount);
        }

        final int avgScore = evaluatedCount > 0
            ? (int) Math.round((double) totalScoreAccumulator / evaluatedCount)
            : 0;

        // Persist answers, evaluations, and total score in a single short atomic transaction
        inTransaction(() -> {
            if (!pendingAnswersToSave.isEmpty()) {
                answerRepository.saveAll(pendingAnswersToSave);
            }
            if (!evaluationsToSave.isEmpty()) {
                evaluationRepository.saveAll(evaluationsToSave);
            }
            interview.setTotalScore(avgScore);
            interviewRepository.save(interview);
            return null;
        });

        // Collect already-running authenticity futures safely without letting failures affect technical scores
        collectAndPersistAuthenticity(ownerUserId, interview, authFutures, authExecutor);
    }

    private void collectAndPersistAuthenticity(
        Long ownerUserId,
        Interview interview,
        List<CompletableFuture<AnswerAnalysisService.AuthenticityBatchEntry>> authFutures,
        ExecutorService authExecutor
    ) {
        if (answerAnalysisService == null || ownerUserId == null || authFutures == null || authFutures.isEmpty()) {
            if (authExecutor != null) {
                authExecutor.shutdown();
            }
            return;
        }
        try {
            List<AnswerAnalysisService.AuthenticityBatchEntry> completed = new ArrayList<>();
            for (CompletableFuture<AnswerAnalysisService.AuthenticityBatchEntry> fut : authFutures) {
                try {
                    AnswerAnalysisService.AuthenticityBatchEntry entry = fut.get(15, TimeUnit.SECONDS);
                    if (entry != null && entry.payload != null) {
                        completed.add(entry);
                    }
                } catch (Exception ignored) {
                    // Authenticity analysis is strictly informational and never fails interview evaluation
                }
            }
            if (!completed.isEmpty()) {
                answerAnalysisService.persistInterviewAuthenticityBatch(
                    ownerUserId,
                    interview.getId(),
                    interview.getTechnology(),
                    completed
                );
            }
        } finally {
            if (authExecutor != null) {
                authExecutor.shutdown();
            }
        }
    }

    private void backfillMissingAuthenticity(Interview interview, List<Evaluation> existingEvaluations) {
        if (answerAnalysisService == null || interview.getUser() == null || existingEvaluations == null) {
            return;
        }
        Long ownerUserId = interview.getUser().getId();
        Map<Long, AnswerAuthenticityReportResponse> existingAuth =
            answerAnalysisService.getInterviewReportsByQuestionId(ownerUserId, interview.getId());
        List<CompletableFuture<AnswerAnalysisService.AuthenticityBatchEntry>> futures = new ArrayList<>();
        ExecutorService exec = Executors.newFixedThreadPool(Math.min(4, Math.max(1, existingEvaluations.size())));
        try {
            for (Evaluation ev : existingEvaluations) {
                if (ev.getQuestion() == null || ev.getAnswer() == null) continue;
                Long qId = ev.getQuestion().getId();
                if (existingAuth.containsKey(qId)) continue;
                String rawAns = ev.getAnswer().getStudentAnswer();
                String cleaned = rawAns != null ? rawAns.trim() : "";
                if (cleaned.isEmpty() || "[No response provided]".equals(cleaned)) continue;
                final String finalAns = cleaned.length() > 25000 ? cleaned.substring(0, 25000) : cleaned;
                final InterviewQuestion q = ev.getQuestion();
                futures.add(CompletableFuture.supplyAsync(() -> {
                    Map<String, Object> payload = answerAnalysisService.fetchAuthenticityPayloadSafely(
                        interview.getId(),
                        qId,
                        q.getQuestionText(),
                        interview.getTechnology(),
                        finalAns
                    );
                    return new AnswerAnalysisService.AuthenticityBatchEntry(q, finalAns, payload);
                }, exec));
            }
            collectAndPersistAuthenticity(ownerUserId, interview, futures, exec);
        } catch (Exception ignored) {
            exec.shutdownNow();
        }
    }

    @Transactional(readOnly = true)
    public EvaluationResultDto getInterviewResults(Long interviewId, Long userId) {
        Interview interview = interviewRepository.findById(interviewId)
            .orElseThrow(() -> new ResourceNotFoundException("Interview not found with id: " + interviewId));

        if (!interview.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Unauthorized access to interview results.");
        }

        List<Evaluation> evaluations = evaluationRepository.findByInterviewIdOrderByQuestionQuestionOrderAsc(interviewId);
        Map<Long, AnswerAuthenticityReportResponse> authenticityByQuestion =
            answerAnalysisService != null
                ? answerAnalysisService.getInterviewReportsByQuestionId(userId, interviewId)
                : Collections.emptyMap();
        EvaluationResultDto dto = new EvaluationResultDto();
        dto.setInterviewId(interview.getId());
        dto.setTechnology(interview.getTechnology());
        dto.setDifficulty(interview.getDifficulty());
        dto.setInterviewType(interview.getInterviewType());
        dto.setOverallScore(interview.getTotalScore() != null ? interview.getTotalScore() : 0);
        dto.setCompletedAt(interview.getCompletedAt());

        List<QuestionEvaluationDto> qDtos = new ArrayList<>();
        Set<String> strengths = new LinkedHashSet<>();
        Set<String> weaknesses = new LinkedHashSet<>();
        Set<String> topics = new LinkedHashSet<>();

        for (Evaluation eval : evaluations) {
            QuestionEvaluationDto qd = new QuestionEvaluationDto();
            qd.setQuestionId(eval.getQuestion().getId());
            qd.setQuestionText(eval.getQuestion().getQuestionText());
            qd.setTopic(eval.getQuestion().getTopic());
            qd.setDifficulty(eval.getQuestion().getDifficulty());
            qd.setStudentAnswer(eval.getAnswer().getStudentAnswer());
            qd.setModelAnswer(eval.getModelAnswer());
            qd.setScore(eval.getScore());
            qd.setCorrectness(eval.getCorrectness());
            qd.setRelevance(eval.getRelevance());
            qd.setCompleteness(eval.getCompleteness());
            qd.setExplanation(eval.getExplanation() != null ? eval.getExplanation() : "");
            qd.setAiProvider(eval.getAiProvider());
            if (eval.getQuestion() != null) {
                qd.setAuthenticityAnalysis(authenticityByQuestion.get(eval.getQuestion().getId()));
            }

            if (eval.getStrengths() != null && !eval.getStrengths().isBlank()) {
                qd.setStrengths(Arrays.asList(eval.getStrengths().split("\\|\\|")));
                strengths.addAll(qd.getStrengths());
            }
            if (eval.getWeaknesses() != null && !eval.getWeaknesses().isBlank()) {
                qd.setWeaknesses(Arrays.asList(eval.getWeaknesses().split("\\|\\|")));
                weaknesses.addAll(qd.getWeaknesses());
            }
            if (eval.getImprovementSuggestions() != null && !eval.getImprovementSuggestions().isBlank()) {
                List<String> imps = Arrays.asList(eval.getImprovementSuggestions().split("\\|\\|"));
                qd.setImprovements(imps);
                qd.setImprovementSuggestions(imps);
            }
            if (eval.getMatchedConcepts() != null && !eval.getMatchedConcepts().isBlank()) {
                qd.setMatchedConcepts(Arrays.asList(eval.getMatchedConcepts().split(",")));
            }
            if (eval.getMissedConcepts() != null && !eval.getMissedConcepts().isBlank()) {
                List<String> missed = Arrays.asList(eval.getMissedConcepts().split(","));
                qd.setMissingConcepts(missed);
                qd.setMissedConcepts(missed);
            }
            if (eval.getQuestion().getTopic() != null) {
                topics.add(eval.getQuestion().getTopic());
            }

            qDtos.add(qd);
        }

        dto.setQuestions(qDtos);
        dto.setOverallStrengths(new ArrayList<>(strengths));
        dto.setOverallWeaknesses(new ArrayList<>(weaknesses));
        dto.setRecommendedTopics(new ArrayList<>(topics));

        return dto;
    }

    private int clampPercent(Integer value) {
        if (value == null) return 0;
        return Math.max(0, Math.min(100, value));
    }
}
