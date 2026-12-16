package com.interviewprep.controller;

import com.interviewprep.service.AiServiceClient;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
public class HealthController {

    private final AiServiceClient aiServiceClient;

    public HealthController(AiServiceClient aiServiceClient) {
        this.aiServiceClient = aiServiceClient;
    }

    @GetMapping({"/health", "/api/health"})
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("status", "UP");
        payload.put("service", "InterviewPrep AI Spring Boot Backend");
        payload.put("version", "1.0.0");
        payload.put("timestamp", LocalDateTime.now().toString());
        payload.put("aiService", aiServiceClient.getAiHealth());
        return ResponseEntity.ok(payload);
    }

    @GetMapping("/api/ready")
    public ResponseEntity<Map<String, Object>> readiness() {
        Map<String, Object> aiReady = aiServiceClient.getAiHealth();
        boolean ready = Boolean.TRUE.equals(aiReady.get("ready"));
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("status", ready ? "READY" : "NOT_READY");
        payload.put("ready", ready);
        payload.put("aiService", aiReady);
        return ready ? ResponseEntity.ok(payload) : ResponseEntity.status(503).body(payload);
    }
}
