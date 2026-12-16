package com.interviewprep.controller;

import com.interviewprep.dto.analysis.AnalyzeAnswerRequest;
import com.interviewprep.dto.analysis.AnswerAuthenticityHistorySummaryDto;
import com.interviewprep.dto.analysis.AnswerAuthenticityReportResponse;
import com.interviewprep.security.UserPrincipal;
import com.interviewprep.service.AnswerAnalysisService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/analysis")
public class AnswerAnalysisController {

    private final AnswerAnalysisService answerAnalysisService;

    public AnswerAnalysisController(AnswerAnalysisService answerAnalysisService) {
        this.answerAnalysisService = answerAnalysisService;
    }

    @PostMapping("/ai-content")
    public ResponseEntity<AnswerAuthenticityReportResponse> analyzeAiContent(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @Valid @RequestBody AnalyzeAnswerRequest request
    ) {
        AnswerAuthenticityReportResponse resp =
            answerAnalysisService.analyzeAiContent(userPrincipal.getId(), request);
        return new ResponseEntity<>(resp, HttpStatus.CREATED);
    }

    @PostMapping("/plagiarism")
    public ResponseEntity<AnswerAuthenticityReportResponse> analyzePlagiarism(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @Valid @RequestBody AnalyzeAnswerRequest request
    ) {
        AnswerAuthenticityReportResponse resp =
            answerAnalysisService.analyzePlagiarism(userPrincipal.getId(), request);
        return new ResponseEntity<>(resp, HttpStatus.CREATED);
    }

    @PostMapping("/full")
    public ResponseEntity<AnswerAuthenticityReportResponse> analyzeFull(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @Valid @RequestBody AnalyzeAnswerRequest request
    ) {
        AnswerAuthenticityReportResponse resp =
            answerAnalysisService.analyzeFull(userPrincipal.getId(), request);
        return new ResponseEntity<>(resp, HttpStatus.CREATED);
    }

    @GetMapping("/history")
    public ResponseEntity<List<AnswerAuthenticityHistorySummaryDto>> getHistory(
        @AuthenticationPrincipal UserPrincipal userPrincipal
    ) {
        return ResponseEntity.ok(answerAnalysisService.getHistory(userPrincipal.getId()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AnswerAuthenticityReportResponse> getReportById(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @PathVariable("id") Long reportId
    ) {
        return ResponseEntity.ok(answerAnalysisService.getReportById(userPrincipal.getId(), reportId));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> deleteReport(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @PathVariable("id") Long reportId
    ) {
        answerAnalysisService.deleteReport(userPrincipal.getId(), reportId);
        return ResponseEntity.ok(Map.of("status", "success", "message", "Analysis report deleted successfully"));
    }
}
