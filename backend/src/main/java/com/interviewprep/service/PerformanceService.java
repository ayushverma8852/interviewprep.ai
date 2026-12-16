package com.interviewprep.service;

import com.interviewprep.dto.InterviewResponse;
import com.interviewprep.dto.PerformanceAnalyticsDto;
import com.interviewprep.dto.PerformanceSummaryDto;
import com.interviewprep.entity.Evaluation;
import com.interviewprep.entity.Interview;
import com.interviewprep.repository.EvaluationRepository;
import com.interviewprep.repository.InterviewRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class PerformanceService {

    private final InterviewRepository interviewRepository;
    private final EvaluationRepository evaluationRepository;

    public PerformanceService(InterviewRepository interviewRepository, EvaluationRepository evaluationRepository) {
        this.interviewRepository = interviewRepository;
        this.evaluationRepository = evaluationRepository;
    }

    @Transactional(readOnly = true)
    public PerformanceSummaryDto getPerformanceSummary(Long userId) {
        PerformanceSummaryDto summary = new PerformanceSummaryDto();

        Long total = interviewRepository.countByUserId(userId);
        Long completedCount = interviewRepository.countByUserIdAndStatus(userId, "COMPLETED");
        summary.setTotalInterviews(total != null ? total : 0L);
        summary.setCompletedInterviews(completedCount != null ? completedCount : 0L);

        if (summary.getCompletedInterviews() > 0) {
            Double avg = interviewRepository.getAverageScoreByUserId(userId);
            Integer best = interviewRepository.getBestScoreByUserId(userId);
            summary.setAverageScore(avg != null ? Math.round(avg * 10.0) / 10.0 : 0.0);
            summary.setBestScore(best != null ? best : 0);
        }

        List<Interview> recent = interviewRepository.findTop5ByUserIdOrderByCreatedAtDesc(userId);
        summary.setRecentInterviews(
            recent != null
                ? recent.stream().map(InterviewResponse::fromEntitySummary).collect(Collectors.toList())
                : Collections.emptyList()
        );

        Map<String, Double> techAverages = new LinkedHashMap<>();
        List<Object[]> rows = interviewRepository.getTechnologyAverageScoresByUserId(userId);
        if (rows != null) {
            for (Object[] row : rows) {
                if (row != null && row.length >= 2 && row[0] != null && row[1] != null) {
                    String tech = String.valueOf(row[0]);
                    double avgVal = ((Number) row[1]).doubleValue();
                    techAverages.put(tech, Math.round(avgVal * 10.0) / 10.0);
                }
            }
        }
        summary.setTechnologyAverageScores(techAverages);

        return summary;
    }

    @Transactional(readOnly = true)
    public PerformanceAnalyticsDto getPerformanceAnalytics(Long userId) {
        List<Interview> interviews = interviewRepository.findByUserIdOrderByCreatedAtDesc(userId);
        PerformanceAnalyticsDto analytics = new PerformanceAnalyticsDto();

        List<Interview> completed = interviews.stream()
            .filter(i -> "COMPLETED".equals(i.getStatus()) && i.getTotalScore() != null)
            .sorted(Comparator.comparing(Interview::getCreatedAt))
            .collect(Collectors.toList());

        if (completed.isEmpty()) {
            return analytics;
        }

        double overallAvg = completed.stream().mapToInt(Interview::getTotalScore).average().orElse(0.0);
        int best = completed.stream().mapToInt(Interview::getTotalScore).max().orElse(0);
        analytics.setOverallAverageScore(Math.round(overallAvg * 10.0) / 10.0);
        analytics.setBestScore(best);

        DateTimeFormatter formatter = DateTimeFormatter.ofPattern("MMM dd");
        List<Map<String, Object>> trend = new ArrayList<>();
        for (Interview i : completed) {
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("date", i.getCreatedAt() != null ? i.getCreatedAt().format(formatter) : "");
            point.put("score", i.getTotalScore());
            point.put("technology", i.getTechnology());
            trend.add(point);
        }
        analytics.setScoreTrend(trend);

        Map<String, List<Integer>> techScores = new LinkedHashMap<>();
        for (Interview i : completed) {
            techScores.computeIfAbsent(i.getTechnology(), k -> new ArrayList<>()).add(i.getTotalScore());
        }

        List<Map<String, Object>> techList = new ArrayList<>();
        techScores.forEach((tech, scores) -> {
            double avg = scores.stream().mapToInt(Integer::intValue).average().orElse(0.0);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("technology", tech);
            m.put("averageScore", Math.round(avg * 10.0) / 10.0);
            m.put("interviewsCount", scores.size());
            techList.add(m);
        });
        analytics.setTechnologyPerformance(techList);

        // Single @EntityGraph batch query avoids N+1 on question entities
        Map<String, List<Integer>> topicScores = new TreeMap<>();
        List<Long> completedIds = completed.stream().map(Interview::getId).collect(Collectors.toList());
        List<Evaluation> allEvals = completedIds.isEmpty()
            ? Collections.emptyList()
            : evaluationRepository.findByInterviewIdIn(completedIds);
        for (Evaluation e : allEvals) {
            if (e.getQuestion() != null && e.getQuestion().getTopic() != null) {
                topicScores.computeIfAbsent(e.getQuestion().getTopic(), k -> new ArrayList<>()).add(e.getScore());
            }
        }

        List<String> strong = new ArrayList<>();
        List<String> weak = new ArrayList<>();
        topicScores.forEach((topic, scores) -> {
            double avg = scores.stream().mapToInt(Integer::intValue).average().orElse(0.0);
            if (avg >= 75) {
                strong.add(topic);
            } else if (avg < 70) {
                weak.add(topic);
            }
        });

        analytics.setStrongTopics(strong);
        analytics.setWeakTopics(weak);

        return analytics;
    }
}
