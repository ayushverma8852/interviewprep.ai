package com.interviewprep.controller;

import com.interviewprep.dto.mcq.*;
import com.interviewprep.security.UserPrincipal;
import com.interviewprep.service.McqService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/mcq")
public class McqController {

    private final McqService mcqService;

    public McqController(McqService mcqService) {
        this.mcqService = mcqService;
    }

    @PostMapping("/generate")
    public ResponseEntity<McqQuizResponse> generateQuiz(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @Valid @RequestBody McqGenerateRequest request
    ) {
        McqQuizResponse response = mcqService.generateQuiz(userPrincipal.getId(), request);
        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    @PostMapping("/attempts")
    public ResponseEntity<McqAttemptDetailResponse> createAttempt(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @Valid @RequestBody CreateMcqAttemptRequest request
    ) {
        McqAttemptDetailResponse response = mcqService.createAttempt(userPrincipal.getId(), request.getQuizId());
        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    @GetMapping("/attempts")
    public ResponseEntity<List<McqAttemptSummaryDto>> getUserAttempts(
        @AuthenticationPrincipal UserPrincipal userPrincipal
    ) {
        return ResponseEntity.ok(mcqService.getUserAttempts(userPrincipal.getId()));
    }

    @GetMapping("/attempts/{id}")
    public ResponseEntity<McqAttemptDetailResponse> getAttemptById(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @PathVariable("id") Long attemptId
    ) {
        return ResponseEntity.ok(mcqService.getAttempt(userPrincipal.getId(), attemptId));
    }

    @PostMapping("/attempts/{id}/submit")
    public ResponseEntity<McqAttemptDetailResponse> submitAttempt(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @PathVariable("id") Long attemptId,
        @Valid @RequestBody SubmitMcqAttemptRequest request
    ) {
        return ResponseEntity.ok(mcqService.submitAttempt(userPrincipal.getId(), attemptId, request));
    }

    @DeleteMapping("/attempts/{id}")
    public ResponseEntity<Map<String, String>> deleteAttempt(
        @AuthenticationPrincipal UserPrincipal userPrincipal,
        @PathVariable("id") Long attemptId
    ) {
        mcqService.deleteAttempt(userPrincipal.getId(), attemptId);
        return ResponseEntity.ok(Map.of("status", "success", "message", "Quiz attempt deleted successfully"));
    }

    @GetMapping("/performance")
    public ResponseEntity<McqPerformanceResponse> getPerformance(
        @AuthenticationPrincipal UserPrincipal userPrincipal
    ) {
        return ResponseEntity.ok(mcqService.getPerformance(userPrincipal.getId()));
    }
}
