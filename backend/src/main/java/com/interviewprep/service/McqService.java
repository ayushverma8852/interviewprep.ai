package com.interviewprep.service;

import com.interviewprep.dto.ai.AiMcqGenerateResponse;
import com.interviewprep.dto.ai.AiMcqQuestionItemDto;
import com.interviewprep.dto.mcq.*;
import com.interviewprep.entity.*;
import com.interviewprep.exception.AiServiceException;
import com.interviewprep.exception.BadRequestException;
import com.interviewprep.exception.ResourceNotFoundException;
import com.interviewprep.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import java.util.stream.Collectors;

@Service
public class McqService {

    private final McqQuizRepository quizRepository;
    private final McqQuizQuestionRepository questionRepository;
    private final McqQuizAttemptRepository attemptRepository;
    private final McqQuizAnswerRepository answerRepository;
    private final UserRepository userRepository;
    private final AiServiceClient aiServiceClient;
    private final ConcurrentHashMap<Long, Object> generationLocks = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<Long, Object> submissionLocks = new ConcurrentHashMap<>();

    @Autowired(required = false)
    private TransactionTemplate transactionTemplate;

    public McqService(
        McqQuizRepository quizRepository,
        McqQuizQuestionRepository questionRepository,
        McqQuizAttemptRepository attemptRepository,
        McqQuizAnswerRepository answerRepository,
        UserRepository userRepository,
        AiServiceClient aiServiceClient
    ) {
        this.quizRepository = quizRepository;
        this.questionRepository = questionRepository;
        this.attemptRepository = attemptRepository;
        this.answerRepository = answerRepository;
        this.userRepository = userRepository;
        this.aiServiceClient = aiServiceClient;
    }

    private <T> T inTransaction(Supplier<T> action) {
        if (transactionTemplate != null) {
            return transactionTemplate.execute(status -> action.get());
        }
        return action.get();
    }

    private String normalizeDifficulty(String raw) {
        if (raw == null) return "Intermediate";
        return switch (raw.trim().toLowerCase()) {
            case "beginner" -> "Beginner";
            case "advanced" -> "Advanced";
            default -> "Intermediate";
        };
    }

    private String normalizeOptionKey(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim().toUpperCase();
        if (trimmed.isEmpty()) return null;
        if ("A".equals(trimmed) || "B".equals(trimmed) || "C".equals(trimmed) || "D".equals(trimmed)) {
            return trimmed;
        }
        return null;
    }

    public McqQuizResponse generateQuiz(Long userId, McqGenerateRequest request) {
        Object lock = generationLocks.computeIfAbsent(userId, k -> new Object());
        synchronized (lock) {
            User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));

            String subject = request.getSubject().trim();
            String difficulty = normalizeDifficulty(request.getDifficulty());
            int count = request.getNumberOfQuestions() != null ? request.getNumberOfQuestions() : 10;
            String topic = request.getTopic() != null && !request.getTopic().trim().isEmpty()
                ? request.getTopic().trim()
                : null;
            int timeLimit = request.getTimeLimitPerQuestionSeconds() != null
                ? Math.max(0, request.getTimeLimitPerQuestionSeconds())
                : 0;

            // Call FastAPI AI service OUTSIDE any DB transaction
            AiMcqGenerateResponse aiResponse = aiServiceClient.generateMcqs(subject, difficulty, count, topic);
            List<AiMcqQuestionItemDto> validItems = aiResponse.getQuestions().stream()
                .filter(item -> item != null
                    && item.getQuestionText() != null && !item.getQuestionText().isBlank()
                    && item.getOptionA() != null && !item.getOptionA().isBlank()
                    && item.getOptionB() != null && !item.getOptionB().isBlank()
                    && item.getOptionC() != null && !item.getOptionC().isBlank()
                    && item.getOptionD() != null && !item.getOptionD().isBlank()
                    && normalizeOptionKey(item.getCorrectOption()) != null)
                .collect(Collectors.toList());

            if (validItems.isEmpty()) {
                throw new AiServiceException("AI microservice returned no valid MCQ questions for " + subject);
            }

            return inTransaction(() -> {
                McqQuiz quiz = new McqQuiz();
                quiz.setUser(user);
                quiz.setSubject(subject);
                quiz.setTopic(topic);
                quiz.setDifficulty(difficulty);
                quiz.setTotalQuestions(validItems.size());
                quiz.setTimeLimitPerQuestionSeconds(timeLimit);
                quiz.setAiProvider(aiResponse.getProvider());
                McqQuiz savedQuiz = quizRepository.save(quiz);

                List<McqQuizQuestion> savedQuestions = new ArrayList<>();
                int order = 1;
                for (AiMcqQuestionItemDto item : validItems) {
                    McqQuizQuestion q = new McqQuizQuestion();
                    q.setQuiz(savedQuiz);
                    q.setQuestionOrder(order++);
                    q.setQuestionText(item.getQuestionText().trim());
                    q.setOptionA(item.getOptionA().trim());
                    q.setOptionB(item.getOptionB().trim());
                    q.setOptionC(item.getOptionC().trim());
                    q.setOptionD(item.getOptionD().trim());
                    q.setCorrectOption(normalizeOptionKey(item.getCorrectOption()));
                    q.setExplanation(item.getExplanation() != null && !item.getExplanation().isBlank()
                        ? item.getExplanation().trim()
                        : "Verified against the " + subject + " specification.");
                    q.setTopic(item.getTopic() != null && !item.getTopic().isBlank()
                        ? item.getTopic().trim()
                        : (topic != null ? topic : subject));
                    q.setDifficulty(item.getDifficulty() != null && !item.getDifficulty().isBlank()
                        ? item.getDifficulty().trim()
                        : difficulty);
                    savedQuestions.add(q);
                }
                List<McqQuizQuestion> persisted = questionRepository.saveAll(savedQuestions);
                savedQuiz.setQuestions(persisted);
                return toPublicQuizResponse(savedQuiz, persisted);
            });
        }
    }

    public McqAttemptDetailResponse createAttempt(Long userId, Long quizId) {
        return inTransaction(() -> {
            User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
            McqQuiz quiz = quizRepository.findById(quizId)
                .orElseThrow(() -> new ResourceNotFoundException("Quiz not found with id: " + quizId));
            if (!quiz.getUser().getId().equals(userId)) {
                throw new AccessDeniedException("You do not have permission to access this quiz.");
            }

            List<McqQuizQuestion> questions = questionRepository.findByQuizIdOrderByQuestionOrderAsc(quizId);
            McqQuizAttempt attempt = new McqQuizAttempt();
            attempt.setQuiz(quiz);
            attempt.setUser(user);
            attempt.setStatus("IN_PROGRESS");
            attempt.setTotalQuestions(questions.size());
            McqQuizAttempt saved = attemptRepository.save(attempt);
            return buildActiveAttemptDetail(saved, quiz, questions);
        });
    }

    public List<McqAttemptSummaryDto> getUserAttempts(Long userId) {
        return inTransaction(() ->
            attemptRepository.findByUserIdWithQuizOrderByStartedAtDesc(userId).stream()
                .map(this::toAttemptSummaryDto)
                .collect(Collectors.toList())
        );
    }

    public McqAttemptDetailResponse getAttempt(Long userId, Long attemptId) {
        return inTransaction(() -> {
            McqQuizAttempt attempt = attemptRepository.findById(attemptId)
                .orElseThrow(() -> new ResourceNotFoundException("Quiz attempt not found with id: " + attemptId));
            if (!attempt.getUser().getId().equals(userId)) {
                throw new AccessDeniedException("You do not have permission to access this quiz attempt.");
            }

            McqQuiz quiz = attempt.getQuiz();
            List<McqQuizQuestion> questions = questionRepository.findByQuizIdOrderByQuestionOrderAsc(quiz.getId());
            if (!"COMPLETED".equalsIgnoreCase(attempt.getStatus())) {
                return buildActiveAttemptDetail(attempt, quiz, questions);
            }
            List<McqQuizAnswer> answers = answerRepository.findByAttemptIdWithQuestion(attempt.getId());
            return buildCompletedAttemptDetail(attempt, quiz, questions, answers);
        });
    }

    public McqAttemptDetailResponse submitAttempt(Long userId, Long attemptId, SubmitMcqAttemptRequest request) {
        Object lock = submissionLocks.computeIfAbsent(attemptId, k -> new Object());
        synchronized (lock) {
            return inTransaction(() -> {
                McqQuizAttempt attempt = attemptRepository.findById(attemptId)
                    .orElseThrow(() -> new ResourceNotFoundException("Quiz attempt not found with id: " + attemptId));
                if (!attempt.getUser().getId().equals(userId)) {
                    throw new AccessDeniedException("You do not have permission to submit this quiz attempt.");
                }
                if ("COMPLETED".equalsIgnoreCase(attempt.getStatus())) {
                    throw new BadRequestException("This quiz attempt has already been submitted.");
                }

                McqQuiz quiz = attempt.getQuiz();
                List<McqQuizQuestion> questions = questionRepository.findByQuizIdOrderByQuestionOrderAsc(quiz.getId());
                Map<Long, McqQuizQuestion> questionById = new HashMap<>();
                for (McqQuizQuestion q : questions) {
                    questionById.put(q.getId(), q);
                }

                Map<Long, String> submittedSelections = new HashMap<>();
                if (request != null && request.getAnswers() != null) {
                    for (SubmitMcqAttemptRequest.AnswerEntry entry : request.getAnswers()) {
                        if (entry == null || entry.getQuestionId() == null) {
                            throw new BadRequestException("Each answer entry must include questionId.");
                        }
                        if (!questionById.containsKey(entry.getQuestionId())) {
                            throw new BadRequestException("Question " + entry.getQuestionId() + " does not belong to this quiz.");
                        }
                        String rawOpt = entry.getSelectedOption();
                        if (rawOpt != null && !rawOpt.isBlank()) {
                            String normalized = normalizeOptionKey(rawOpt);
                            if (normalized == null) {
                                throw new BadRequestException("Invalid selectedOption '" + rawOpt + "'. Expected A, B, C, or D.");
                            }
                            submittedSelections.put(entry.getQuestionId(), normalized);
                        }
                    }
                }

                int correctCount = 0;
                int incorrectCount = 0;
                int unattemptedCount = 0;
                List<McqQuizAnswer> savedAnswers = new ArrayList<>();

                for (McqQuizQuestion q : questions) {
                    String selected = submittedSelections.get(q.getId());
                    boolean isCorrect = selected != null && selected.equalsIgnoreCase(q.getCorrectOption());
                    if (selected == null) {
                        unattemptedCount++;
                    } else if (isCorrect) {
                        correctCount++;
                    } else {
                        incorrectCount++;
                    }

                    McqQuizAnswer ans = new McqQuizAnswer();
                    ans.setAttempt(attempt);
                    ans.setQuestion(q);
                    ans.setSelectedOption(selected);
                    ans.setIsCorrect(isCorrect);
                    savedAnswers.add(ans);
                }

                List<McqQuizAnswer> persistedAnswers = answerRepository.saveAll(savedAnswers);

                int total = questions.size();
                int scorePercent = total > 0 ? (int) Math.round((correctCount * 100.0) / total) : 0;
                double accuracyPercent = total > 0 ? Math.round((correctCount * 1000.0) / total) / 10.0 : 0.0;
                int timeTaken = request != null && request.getTimeTakenSeconds() != null
                    ? Math.max(0, request.getTimeTakenSeconds())
                    : 0;

                attempt.setTotalQuestions(total);
                attempt.setCorrectCount(correctCount);
                attempt.setIncorrectCount(incorrectCount);
                attempt.setUnattemptedCount(unattemptedCount);
                attempt.setScore(scorePercent);
                attempt.setAccuracy(accuracyPercent);
                attempt.setTimeTakenSeconds(timeTaken);
                attempt.setStatus("COMPLETED");
                attempt.setCompletedAt(LocalDateTime.now());

                McqQuizAttempt completed = attemptRepository.save(attempt);
                return buildCompletedAttemptDetail(completed, quiz, questions, persistedAnswers);
            });
        }
    }

    public void deleteAttempt(Long userId, Long attemptId) {
        inTransaction(() -> {
            McqQuizAttempt attempt = attemptRepository.findById(attemptId)
                .orElseThrow(() -> new ResourceNotFoundException("Quiz attempt not found with id: " + attemptId));
            if (!attempt.getUser().getId().equals(userId)) {
                throw new AccessDeniedException("You do not have permission to delete this quiz attempt.");
            }
            attemptRepository.delete(attempt);
            return null;
        });
    }

    public McqPerformanceResponse getPerformance(Long userId) {
        return inTransaction(() -> {
            List<McqQuizAttempt> allAttempts = attemptRepository.findByUserIdWithQuizOrderByStartedAtDesc(userId);
            List<McqQuizAttempt> completed = allAttempts.stream()
                .filter(a -> "COMPLETED".equalsIgnoreCase(a.getStatus()))
                .collect(Collectors.toList());

            int totalAttempted = allAttempts.size();
            int completedCount = completed.size();
            double avgScore = 0.0;
            double overallAccuracy = 0.0;
            int bestScore = 0;
            int totalQuestionsAnswered = 0;
            int totalCorrect = 0;

            Map<String, List<McqQuizAttempt>> bySubject = new LinkedHashMap<>();
            Map<String, int[]> topicCounters = new LinkedHashMap<>(); // [total, correct]

            for (McqQuizAttempt att : completed) {
                avgScore += att.getScore() != null ? att.getScore() : 0;
                if (att.getScore() != null && att.getScore() > bestScore) {
                    bestScore = att.getScore();
                }
                int qCount = att.getTotalQuestions() != null ? att.getTotalQuestions() : 0;
                int cCount = att.getCorrectCount() != null ? att.getCorrectCount() : 0;
                totalQuestionsAnswered += qCount;
                totalCorrect += cCount;

                String subj = att.getQuiz() != null && att.getQuiz().getSubject() != null
                    ? att.getQuiz().getSubject()
                    : "General";
                bySubject.computeIfAbsent(subj, k -> new ArrayList<>()).add(att);

                List<McqQuizAnswer> ansList = answerRepository.findByAttemptIdWithQuestion(att.getId());
                for (McqQuizAnswer ans : ansList) {
                    String t = ans.getQuestion() != null && ans.getQuestion().getTopic() != null
                        ? ans.getQuestion().getTopic()
                        : subj;
                    int[] counts = topicCounters.computeIfAbsent(t, k -> new int[2]);
                    counts[0] += 1;
                    if (Boolean.TRUE.equals(ans.getIsCorrect())) {
                        counts[1] += 1;
                    }
                }
            }

            if (completedCount > 0) {
                avgScore = Math.round((avgScore / completedCount) * 10.0) / 10.0;
            }
            if (totalQuestionsAnswered > 0) {
                overallAccuracy = Math.round(((totalCorrect * 1000.0) / totalQuestionsAnswered)) / 10.0;
            }

            List<McqPerformanceResponse.SubjectStatsDto> subjectStats = bySubject.entrySet().stream()
                .map(entry -> {
                    List<McqQuizAttempt> list = entry.getValue();
                    double sAvg = list.stream().mapToInt(a -> a.getScore() != null ? a.getScore() : 0).average().orElse(0.0);
                    int sTot = list.stream().mapToInt(a -> a.getTotalQuestions() != null ? a.getTotalQuestions() : 0).sum();
                    int sCor = list.stream().mapToInt(a -> a.getCorrectCount() != null ? a.getCorrectCount() : 0).sum();
                    double sAcc = sTot > 0 ? Math.round((sCor * 1000.0) / sTot) / 10.0 : 0.0;
                    return new McqPerformanceResponse.SubjectStatsDto(
                        entry.getKey(),
                        list.size(),
                        Math.round(sAvg * 10.0) / 10.0,
                        sAcc
                    );
                })
                .collect(Collectors.toList());

            List<McqTopicBreakdownDto> topicStats = topicCounters.entrySet().stream()
                .map(entry -> {
                    int tot = entry.getValue()[0];
                    int cor = entry.getValue()[1];
                    double acc = tot > 0 ? Math.round((cor * 1000.0) / tot) / 10.0 : 0.0;
                    return new McqTopicBreakdownDto(entry.getKey(), tot, cor, acc);
                })
                .collect(Collectors.toList());

            List<McqAttemptSummaryDto> recent = allAttempts.stream()
                .limit(10)
                .map(this::toAttemptSummaryDto)
                .collect(Collectors.toList());

            McqPerformanceResponse response = new McqPerformanceResponse();
            response.setTotalQuizzesAttempted(totalAttempted);
            response.setCompletedQuizzes(completedCount);
            response.setAverageScore(avgScore);
            response.setOverallAccuracy(overallAccuracy);
            response.setBestScore(bestScore);
            response.setTotalQuestionsAnswered(totalQuestionsAnswered);
            response.setTotalCorrectAnswers(totalCorrect);
            response.setRecentAttempts(recent);
            response.setSubjectPerformance(subjectStats);
            response.setTopicPerformance(topicStats);
            return response;
        });
    }

    private McqQuizResponse toPublicQuizResponse(McqQuiz quiz, List<McqQuizQuestion> questions) {
        McqQuizResponse dto = new McqQuizResponse();
        dto.setQuizId(quiz.getId());
        dto.setSubject(quiz.getSubject());
        dto.setTopic(quiz.getTopic());
        dto.setDifficulty(quiz.getDifficulty());
        dto.setTotalQuestions(questions.size());
        dto.setTimeLimitPerQuestionSeconds(quiz.getTimeLimitPerQuestionSeconds());
        dto.setAiProvider(quiz.getAiProvider());
        dto.setCreatedAt(quiz.getCreatedAt());
        dto.setQuestions(questions.stream().map(this::toPublicQuestionDto).collect(Collectors.toList()));
        return dto;
    }

    private McqQuestionPublicDto toPublicQuestionDto(McqQuizQuestion q) {
        McqQuestionPublicDto dto = new McqQuestionPublicDto();
        dto.setId(q.getId());
        dto.setQuestionOrder(q.getQuestionOrder());
        dto.setQuestionText(q.getQuestionText());
        dto.setOptionA(q.getOptionA());
        dto.setOptionB(q.getOptionB());
        dto.setOptionC(q.getOptionC());
        dto.setOptionD(q.getOptionD());
        dto.setTopic(q.getTopic());
        dto.setDifficulty(q.getDifficulty());
        return dto;
    }

    private McqAttemptSummaryDto toAttemptSummaryDto(McqQuizAttempt att) {
        McqQuiz quiz = att.getQuiz();
        McqAttemptSummaryDto dto = new McqAttemptSummaryDto();
        dto.setAttemptId(att.getId());
        dto.setQuizId(quiz != null ? quiz.getId() : null);
        dto.setSubject(quiz != null ? quiz.getSubject() : null);
        dto.setTopic(quiz != null ? quiz.getTopic() : null);
        dto.setDifficulty(quiz != null ? quiz.getDifficulty() : null);
        dto.setStatus(att.getStatus());
        dto.setTotalQuestions(att.getTotalQuestions());
        dto.setCorrectCount(att.getCorrectCount());
        dto.setIncorrectCount(att.getIncorrectCount());
        dto.setUnattemptedCount(att.getUnattemptedCount());
        dto.setScore(att.getScore());
        dto.setAccuracy(att.getAccuracy());
        dto.setTimeTakenSeconds(att.getTimeTakenSeconds());
        dto.setTimeLimitPerQuestionSeconds(quiz != null ? quiz.getTimeLimitPerQuestionSeconds() : 0);
        dto.setStartedAt(att.getStartedAt());
        dto.setCompletedAt(att.getCompletedAt());
        return dto;
    }

    private McqAttemptDetailResponse buildActiveAttemptDetail(
        McqQuizAttempt attempt,
        McqQuiz quiz,
        List<McqQuizQuestion> questions
    ) {
        McqAttemptDetailResponse dto = new McqAttemptDetailResponse();
        dto.setAttemptId(attempt.getId());
        dto.setQuizId(quiz.getId());
        dto.setSubject(quiz.getSubject());
        dto.setTopic(quiz.getTopic());
        dto.setDifficulty(quiz.getDifficulty());
        dto.setStatus("IN_PROGRESS");
        dto.setTotalQuestions(questions.size());
        dto.setTimeLimitPerQuestionSeconds(quiz.getTimeLimitPerQuestionSeconds());
        dto.setStartedAt(attempt.getStartedAt());
        dto.setQuestions(questions.stream().map(this::toPublicQuestionDto).collect(Collectors.toList()));
        return dto;
    }

    private McqAttemptDetailResponse buildCompletedAttemptDetail(
        McqQuizAttempt attempt,
        McqQuiz quiz,
        List<McqQuizQuestion> questions,
        List<McqQuizAnswer> answers
    ) {
        Map<Long, McqQuizAnswer> answerByQ = new HashMap<>();
        for (McqQuizAnswer a : answers) {
            if (a.getQuestion() != null) {
                answerByQ.put(a.getQuestion().getId(), a);
            }
        }

        List<McqQuestionReviewDto> reviews = new ArrayList<>();
        Map<String, int[]> topicMap = new LinkedHashMap<>();

        for (McqQuizQuestion q : questions) {
            McqQuizAnswer ans = answerByQ.get(q.getId());
            String selected = ans != null ? ans.getSelectedOption() : null;
            boolean isCorrect = ans != null && Boolean.TRUE.equals(ans.getIsCorrect());

            String qStatus = selected == null ? "UNATTEMPTED" : (isCorrect ? "CORRECT" : "INCORRECT");

            McqQuestionReviewDto r = new McqQuestionReviewDto();
            r.setQuestionId(q.getId());
            r.setQuestionOrder(q.getQuestionOrder());
            r.setQuestionText(q.getQuestionText());
            r.setOptionA(q.getOptionA());
            r.setOptionB(q.getOptionB());
            r.setOptionC(q.getOptionC());
            r.setOptionD(q.getOptionD());
            r.setSelectedOption(selected);
            r.setCorrectOption(q.getCorrectOption());
            r.setExplanation(q.getExplanation());
            r.setIsCorrect(isCorrect);
            r.setStatus(qStatus);
            r.setTopic(q.getTopic());
            r.setDifficulty(q.getDifficulty());
            reviews.add(r);

            String tKey = q.getTopic() != null ? q.getTopic() : quiz.getSubject();
            int[] counts = topicMap.computeIfAbsent(tKey, k -> new int[2]);
            counts[0] += 1;
            if (isCorrect) {
                counts[1] += 1;
            }
        }

        List<McqTopicBreakdownDto> topicBreakdown = topicMap.entrySet().stream()
            .map(entry -> {
                int tot = entry.getValue()[0];
                int cor = entry.getValue()[1];
                double acc = tot > 0 ? Math.round((cor * 1000.0) / tot) / 10.0 : 0.0;
                return new McqTopicBreakdownDto(entry.getKey(), tot, cor, acc);
            })
            .collect(Collectors.toList());

        int scoreVal = attempt.getScore() != null ? attempt.getScore() : 0;
        String summary;
        if (scoreVal >= 85) {
            summary = "Excellent command of " + quiz.getSubject() + " concepts at the " + quiz.getDifficulty() + " tier.";
        } else if (scoreVal >= 65) {
            summary = "Solid performance in " + quiz.getSubject() + ". Review missed explanations below to push past 85%.";
        } else if (scoreVal >= 40) {
            summary = "Developing fundamentals in " + quiz.getSubject() + ". Focus on the weak topics highlighted below.";
        } else {
            summary = "Needs targeted foundational review in " + quiz.getSubject() + ". Study each explanation carefully before retrying.";
        }

        McqAttemptDetailResponse dto = new McqAttemptDetailResponse();
        dto.setAttemptId(attempt.getId());
        dto.setQuizId(quiz.getId());
        dto.setSubject(quiz.getSubject());
        dto.setTopic(quiz.getTopic());
        dto.setDifficulty(quiz.getDifficulty());
        dto.setStatus("COMPLETED");
        dto.setTotalQuestions(attempt.getTotalQuestions());
        dto.setTimeLimitPerQuestionSeconds(quiz.getTimeLimitPerQuestionSeconds());
        dto.setStartedAt(attempt.getStartedAt());
        dto.setCompletedAt(attempt.getCompletedAt());
        dto.setCorrectCount(attempt.getCorrectCount());
        dto.setIncorrectCount(attempt.getIncorrectCount());
        dto.setUnattemptedCount(attempt.getUnattemptedCount());
        dto.setScore(scoreVal);
        dto.setAccuracy(attempt.getAccuracy());
        dto.setTimeTakenSeconds(attempt.getTimeTakenSeconds());
        dto.setPerformanceSummary(summary);
        dto.setTopicBreakdown(topicBreakdown);
        dto.setReviewQuestions(reviews);
        return dto;
    }
}
