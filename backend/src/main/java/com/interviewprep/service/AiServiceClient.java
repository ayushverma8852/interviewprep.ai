package com.interviewprep.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewprep.dto.ai.*;
import com.interviewprep.exception.AiServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.time.Duration;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class AiServiceClient {

    private static final Logger logger = LoggerFactory.getLogger(AiServiceClient.class);
    private final WebClient aiServiceWebClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public AiServiceClient(WebClient aiServiceWebClient) {
        this.aiServiceWebClient = aiServiceWebClient;
    }

    public List<AiQuestionItemDto> generateQuestions(String technology, String difficulty, String interviewType, int count) {
        AiGenerateQuestionsRequest request = new AiGenerateQuestionsRequest(
            technology, difficulty, interviewType, count
        );

        try {
            AiGenerateQuestionsResponse response = aiServiceWebClient.post()
                .uri("/api/v1/questions/generate")
                .bodyValue(request)
                .retrieve()
                .bodyToMono(AiGenerateQuestionsResponse.class)
                .timeout(Duration.ofSeconds(40))
                .block();

            if (response != null && response.getQuestions() != null && !response.getQuestions().isEmpty()) {
                return response.getQuestions();
            }
            throw new AiServiceException("AI microservice returned empty questions list for " + technology);
        } catch (AiServiceException ex) {
            throw ex;
        } catch (WebClientResponseException ex) {
            throw translateWebClientError("AI service error while generating questions", ex);
        } catch (Exception ex) {
            logger.error("AI microservice call failed while generating questions: {}", ex.getMessage());
            throw new AiServiceException("AI service unavailable: " + ex.getMessage(), HttpStatus.SERVICE_UNAVAILABLE, ex);
        }
    }

    public AiMcqGenerateResponse generateMcqs(String subject, String difficulty, int count, String topic) {
        AiMcqGenerateRequest request = new AiMcqGenerateRequest(subject, difficulty, count, topic);

        try {
            AiMcqGenerateResponse response = aiServiceWebClient.post()
                .uri("/api/v1/mcq/generate")
                .bodyValue(request)
                .retrieve()
                .bodyToMono(AiMcqGenerateResponse.class)
                .timeout(Duration.ofSeconds(65))
                .block();

            if (response != null && response.getQuestions() != null && !response.getQuestions().isEmpty()) {
                return response;
            }
            throw new AiServiceException("AI microservice returned empty MCQ list for " + subject);
        } catch (AiServiceException ex) {
            throw ex;
        } catch (WebClientResponseException ex) {
            throw translateWebClientError("AI service error while generating MCQs", ex);
        } catch (Exception ex) {
            logger.error("AI microservice call failed while generating MCQs: {}", ex.getMessage());
            throw new AiServiceException("AI MCQ generation unavailable: " + ex.getMessage(), HttpStatus.SERVICE_UNAVAILABLE, ex);
        }
    }

    public List<AiEvaluationResponse> evaluateBatch(
        String technology,
        String difficulty,
        List<AiBatchEvaluationItemDto> items
    ) {
        if (items == null || items.isEmpty()) {
            return Collections.emptyList();
        }
        AiBatchEvaluationRequest request = new AiBatchEvaluationRequest(technology, difficulty, items);

        try {
            AiBatchEvaluationResponse response = aiServiceWebClient.post()
                .uri("/api/v1/evaluation/evaluate-batch")
                .bodyValue(request)
                .retrieve()
                .bodyToMono(AiBatchEvaluationResponse.class)
                .timeout(Duration.ofSeconds(55))
                .block();

            if (response != null
                && response.getEvaluations() != null
                && response.getEvaluations().size() == items.size()) {
                return response.getEvaluations();
            }
            int actualCount = (response != null && response.getEvaluations() != null)
                ? response.getEvaluations().size()
                : 0;
            throw new AiServiceException(
                "AI microservice returned incomplete batch evaluation (" + actualCount + " of " + items.size() + " items)."
            );
        } catch (AiServiceException ex) {
            throw ex;
        } catch (WebClientResponseException ex) {
            throw translateWebClientError("AI batch evaluation error", ex);
        } catch (Exception ex) {
            logger.error("AI microservice batch evaluation call failed: {}", ex.getMessage());
            throw new AiServiceException("AI evaluation service unavailable: " + ex.getMessage(), HttpStatus.SERVICE_UNAVAILABLE, ex);
        }
    }

    public AiEvaluationResponse evaluateAnswer(String question, List<String> expectedConcepts, String studentAnswer, String technology) {
        AiEvaluationRequest request = new AiEvaluationRequest(question, expectedConcepts, studentAnswer, technology);

        try {
            AiEvaluationResponse response = aiServiceWebClient.post()
                .uri("/api/v1/evaluation/evaluate")
                .bodyValue(request)
                .retrieve()
                .bodyToMono(AiEvaluationResponse.class)
                .timeout(Duration.ofSeconds(45))
                .block();

            if (response != null) {
                return response;
            }
            throw new AiServiceException("AI microservice returned null evaluation response");
        } catch (AiServiceException ex) {
            throw ex;
        } catch (WebClientResponseException ex) {
            throw translateWebClientError("AI evaluation error", ex);
        } catch (Exception ex) {
            logger.error("AI microservice evaluation call failed: {}", ex.getMessage());
            throw new AiServiceException("AI evaluation service unavailable: " + ex.getMessage(), HttpStatus.SERVICE_UNAVAILABLE, ex);
        }
    }

    public Map<String, Object> getAiHealth() {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            Map<String, Object> ready = aiServiceWebClient.get()
                .uri("/ready?check_connectivity=true")
                .retrieve()
                .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                .timeout(Duration.ofSeconds(8))
                .block();

            if (ready != null) {
                result.putAll(ready);
                return normalizeHealthResult(result);
            }
        } catch (WebClientResponseException ex) {
            String body = ex.getResponseBodyAsString();
            try {
                if (body != null && !body.isBlank()) {
                    Map<String, Object> parsed = objectMapper.readValue(
                        body,
                        new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {}
                    );
                    result.putAll(parsed);
                    return normalizeHealthResult(result);
                }
            } catch (Exception ignored) {
                // fall through
            }
            logger.warn("AI microservice readiness returned HTTP {}: {}", ex.getStatusCode().value(), body);
        } catch (Exception ex) {
            logger.warn("AI microservice readiness check failed: {}", ex.getMessage());
        }

        result.put("status", "UNAVAILABLE");
        result.put("healthState", "UNAVAILABLE");
        result.put("processStatus", "DOWN");
        result.put("ready", false);
        result.put("configured", false);
        result.put("connectivityChecked", false);
        result.put("reachable", false);
        result.put("configError", "AI microservice is unreachable. Start ai-service to enable live AI evaluation.");
        return result;
    }

    private Map<String, Object> normalizeHealthResult(Map<String, Object> raw) {
        boolean ready = Boolean.TRUE.equals(raw.get("ready"));
        boolean configured = Boolean.TRUE.equals(raw.get("configured"));
        boolean connectivityChecked = Boolean.TRUE.equals(raw.get("connectivityChecked"));
        Object reachableObj = raw.get("reachable");
        String provider = raw.get("provider") != null ? String.valueOf(raw.get("provider")) : "";
        boolean isMock = "mock".equalsIgnoreCase(provider);
        boolean reachable = Boolean.TRUE.equals(reachableObj) || (isMock && ready);

        String normalizedState;
        if (ready && reachable && (connectivityChecked || isMock)) {
            normalizedState = "READY";
        } else if (configured) {
            normalizedState = "DEGRADED";
            raw.put("ready", false);
        } else {
            normalizedState = "UNAVAILABLE";
            raw.put("ready", false);
        }

        raw.put("status", normalizedState);
        raw.put("healthState", normalizedState);
        raw.putIfAbsent("processStatus", "UP");
        if (!"READY".equals(normalizedState) && !isMock && reachableObj == null) {
            raw.put("reachable", false);
        }
        return raw;
    }

    private AiServiceException translateWebClientError(String fallbackPrefix, WebClientResponseException ex) {
        String body = ex.getResponseBodyAsString();
        String detail = extractDetailMessage(body);
        HttpStatus status = HttpStatus.resolve(ex.getStatusCode().value());
        if (status == null) {
            status = HttpStatus.SERVICE_UNAVAILABLE;
        }

        String message = (detail != null && !detail.isBlank())
            ? detail
            : fallbackPrefix + ": " + ex.getStatusCode();

        Integer retryAfterSeconds = null;
        String retryAfterHeader = ex.getHeaders().getFirst("Retry-After");
        if (retryAfterHeader != null && !retryAfterHeader.isBlank()) {
            try {
                int parsed = (int) Math.ceil(Double.parseDouble(retryAfterHeader.trim()));
                if (parsed > 0) {
                    retryAfterSeconds = parsed;
                }
            } catch (NumberFormatException ignored) {
                // ignore non-numeric Retry-After
            }
        }
        String rateLimitScope = ex.getHeaders().getFirst("X-RateLimit-Scope");

        logger.error("AI microservice returned HTTP {}: {}", ex.getStatusCode().value(), message);
        return new AiServiceException(message, status, ex, retryAfterSeconds, rateLimitScope);
    }

    public Map<String, Object> analyzeAiContent(String text, String questionText, String technology) {
        return callAnalysisEndpoint("/api/v1/analysis/ai-content", text, questionText, technology, true, 25);
    }

    public Map<String, Object> analyzePlagiarism(String text, String questionText, String technology) {
        return callAnalysisEndpoint("/api/v1/analysis/plagiarism", text, questionText, technology, true, 35);
    }

    public Map<String, Object> analyzeFull(String text, String questionText, String technology) {
        return callAnalysisEndpoint("/api/v1/analysis/full", text, questionText, technology, true, 50);
    }

    public Map<String, Object> analyzeFull(String text, String questionText, String technology, boolean includeQuality) {
        return callAnalysisEndpoint("/api/v1/analysis/full", text, questionText, technology, includeQuality, 50);
    }

    private Map<String, Object> callAnalysisEndpoint(
        String uri,
        String text,
        String questionText,
        String technology,
        boolean includeQuality,
        int timeoutSeconds
    ) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("text", text);
        payload.put("includeQuality", includeQuality);
        if (questionText != null && !questionText.isBlank()) {
            payload.put("questionText", questionText);
        }
        if (technology != null && !technology.isBlank()) {
            payload.put("technology", technology);
        }

        try {
            Map<String, Object> response = aiServiceWebClient.post()
                .uri(uri)
                .bodyValue(payload)
                .retrieve()
                .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                .timeout(Duration.ofSeconds(timeoutSeconds))
                .block();

            if (response != null) {
                return response;
            }
            throw new AiServiceException("AI analysis service returned an empty response.");
        } catch (AiServiceException ex) {
            throw ex;
        } catch (WebClientResponseException ex) {
            throw translateWebClientError("Answer analysis service error", ex);
        } catch (Exception ex) {
            logger.error("Answer analysis call to {} failed: {}", uri, ex.getMessage());
            throw new AiServiceException(
                "Answer analysis service unavailable: " + ex.getMessage(),
                HttpStatus.SERVICE_UNAVAILABLE,
                ex
            );
        }
    }

    private String extractDetailMessage(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return null;
        }
        try {
            JsonNode root = objectMapper.readTree(responseBody);
            if (root.hasNonNull("detail")) {
                return root.get("detail").asText();
            }
            if (root.hasNonNull("message")) {
                return root.get("message").asText();
            }
        } catch (Exception ignored) {
            // Fall back to default message if body is non-JSON
        }
        return null;
    }
}
