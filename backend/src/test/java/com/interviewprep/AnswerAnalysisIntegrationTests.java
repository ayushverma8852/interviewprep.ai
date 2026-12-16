package com.interviewprep;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewprep.dto.ai.*;
import com.interviewprep.exception.AiServiceException;
import com.interviewprep.service.AiServiceClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class AnswerAnalysisIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private AiServiceClient aiServiceClient;

    private String registerAndGetToken(String username, String email) throws Exception {
        Map<String, String> register = new LinkedHashMap<>();
        register.put("username", username);
        register.put("email", email);
        register.put("password", "StrongPass123!");
        register.put("fullName", "Analysis Test User");
        register.put("experienceLevel", "Intermediate");
        register.put("targetRole", "Software Engineer");

        MvcResult res = mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(register)))
            .andExpect(status().isCreated())
            .andReturn();

        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }

    @Test
    void endpointsRequireJwtAndValidateInput() throws Exception {
        mockMvc.perform(post("/api/v1/analysis/full")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Sample answer\"}"))
            .andExpect(status().isUnauthorized());

        String token = registerAndGetToken("analysis_val_" + System.nanoTime(), "analysis_val_" + System.nanoTime() + "@test.com");

        // Empty text rejected cleanly with 400
        mockMvc.perform(post("/api/v1/analysis/full")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"   \"}"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void fullAnalysisPersistsHistoryEnforcesOwnershipAndSupportsDelete() throws Exception {
        String userAToken = registerAndGetToken("analysis_a_" + System.nanoTime(), "analysis_a_" + System.nanoTime() + "@test.com");
        String userBToken = registerAndGetToken("analysis_b_" + System.nanoTime(), "analysis_b_" + System.nanoTime() + "@test.com");

        Map<String, Object> aiContent = new LinkedHashMap<>();
        aiContent.put("available", true);
        aiContent.put("estimatedAiLikelihood", 34);
        aiContent.put("estimatedHumanWriting", 66);
        aiContent.put("confidenceLevel", "Low");
        aiContent.put("detectedPatterns", List.of());
        aiContent.put("interpretation", "Shows mixed structure and natural phrasing.");
        aiContent.put("disclaimer", "Estimate only.");

        Map<String, Object> plagiarism = new LinkedHashMap<>();
        plagiarism.put("available", false);
        plagiarism.put("provider", "none");
        plagiarism.put("statusMessage", "Online plagiarism checking is currently unavailable.");
        plagiarism.put("similarityPercentage", null);
        plagiarism.put("matchedPassages", List.of());
        plagiarism.put("sources", List.of());

        Map<String, Object> quality = new LinkedHashMap<>();
        quality.put("available", true);
        quality.put("grammarAndClarityScore", 86);
        quality.put("technicalCorrectnessScore", 88);
        quality.put("relevanceScore", 90);
        quality.put("completenessScore", 82);
        quality.put("overallQualitySummary", "Clear explanation with concrete details.");
        quality.put("improvementSuggestions", List.of("Add Big-O complexity details."));

        Map<String, Object> fullMock = new LinkedHashMap<>();
        fullMock.put("wordCount", 24);
        fullMock.put("characterCount", 142);
        fullMock.put("aiContent", aiContent);
        fullMock.put("plagiarism", plagiarism);
        fullMock.put("answerQuality", quality);
        fullMock.put("analyzedAt", "2026-12-17T00:00:00Z");

        when(aiServiceClient.analyzeFull(anyString(), any(), any())).thenReturn(fullMock);

        Map<String, Object> req = new LinkedHashMap<>();
        req.put("text", "I resolved connection pool exhaustion in HikariCP by sizing maximumPoolSize and enabling leakDetectionThreshold in our Spring Boot service.");
        req.put("questionText", "How did you debug a database issue in production?");
        req.put("technology", "Spring Boot");

        MvcResult createRes = mockMvc.perform(post("/api/v1/analysis/full")
                .header("Authorization", "Bearer " + userAToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(req)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.id").isNumber())
            .andExpect(jsonPath("$.aiContent.estimatedAiLikelihood").value(34))
            .andExpect(jsonPath("$.plagiarism.available").value(false))
            .andExpect(jsonPath("$.plagiarism.statusMessage").value("Online plagiarism checking is currently unavailable."))
            .andExpect(jsonPath("$.answerQuality.technicalCorrectnessScore").value(88))
            .andReturn();

        long reportId = objectMapper.readTree(createRes.getResponse().getContentAsString()).get("id").asLong();

        // History returns saved report for User A
        mockMvc.perform(get("/api/v1/analysis/history")
                .header("Authorization", "Bearer " + userAToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].id").value(reportId))
            .andExpect(jsonPath("$[0].aiLikelihood").value(34));

        // Cross-user isolation: User B cannot view or delete User A's report
        mockMvc.perform(get("/api/v1/analysis/" + reportId)
                .header("Authorization", "Bearer " + userBToken))
            .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/analysis/" + reportId)
                .header("Authorization", "Bearer " + userBToken))
            .andExpect(status().isForbidden());

        // User A can view & delete cleanly
        mockMvc.perform(get("/api/v1/analysis/" + reportId)
                .header("Authorization", "Bearer " + userAToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(reportId));

        mockMvc.perform(delete("/api/v1/analysis/" + reportId)
                .header("Authorization", "Bearer " + userAToken))
            .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/analysis/" + reportId)
                .header("Authorization", "Bearer " + userAToken))
            .andExpect(status().isNotFound());
    }

    @Test
    void propagatesAiServiceUnavailableGracefully() throws Exception {
        String token = registerAndGetToken("analysis_err_" + System.nanoTime(), "analysis_err_" + System.nanoTime() + "@test.com");

        when(aiServiceClient.analyzeAiContent(anyString(), any(), any()))
            .thenThrow(new AiServiceException("Answer analysis service unavailable", HttpStatus.SERVICE_UNAVAILABLE));

        MvcResult res = mockMvc.perform(post("/api/v1/analysis/ai-content")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"Sample answer text for analysis testing.\"}"))
            .andExpect(status().isServiceUnavailable())
            .andReturn();

        assertThat(res.getResponse().getContentAsString()).contains("unavailable");
    }

    @Test
    void interviewCompletionAttachesAuthenticityWithoutReducingScoreAndDegradesSafelyOnFailure() throws Exception {
        String token = registerAndGetToken("int_auth_" + System.nanoTime(), "int_auth_" + System.nanoTime() + "@test.com");

        AiQuestionItemDto qDto = new AiQuestionItemDto();
        qDto.setQuestionText("Explain Java HashMap collisions.");
        qDto.setTopic("Java Collections");
        qDto.setDifficulty("Intermediate");
        qDto.setExpectedConcepts(List.of("hashCode", "equals"));
        qDto.setSampleIdealAnswer("HashMap resolves collisions using linked lists or red-black trees.");
        when(aiServiceClient.generateQuestions(anyString(), anyString(), anyString(), org.mockito.ArgumentMatchers.anyInt()))
            .thenReturn(List.of(qDto));

        AiEvaluationResponse evalDto = new AiEvaluationResponse();
        evalDto.setScore(90);
        evalDto.setCorrectness(90);
        evalDto.setRelevance(92);
        evalDto.setCompleteness(88);
        evalDto.setStrengths(List.of("Accurate collision explanation"));
        evalDto.setWeaknesses(List.of());
        evalDto.setImprovementSuggestions(List.of("Mention treeification threshold 8"));
        evalDto.setMatchedConcepts(List.of("hashCode", "equals"));
        evalDto.setMissedConcepts(List.of());
        evalDto.setModelAnswer("HashMap uses buckets.");
        evalDto.setExplanation("Strong answer.");
        when(aiServiceClient.evaluateAnswer(anyString(), any(), anyString(), anyString()))
            .thenReturn(evalDto);

        Map<String, Object> aiContent = Map.of(
            "available", true,
            "estimatedAiLikelihood", 78,
            "estimatedHumanWriting", 22,
            "confidenceLevel", "Low",
            "interpretation", "Contains some patterns commonly associated with AI-generated writing."
        );
        Map<String, Object> plag = Map.of(
            "available", false,
            "statusMessage", "Online plagiarism verification unavailable."
        );
        Map<String, Object> fullMock = new LinkedHashMap<>();
        fullMock.put("wordCount", 12);
        fullMock.put("characterCount", 80);
        fullMock.put("aiContent", aiContent);
        fullMock.put("plagiarism", plag);
        fullMock.put("analyzedAt", "2026-12-17T01:00:00Z");

        when(aiServiceClient.analyzeFull(anyString(), any(), any(), org.mockito.ArgumentMatchers.anyBoolean()))
            .thenReturn(fullMock);

        MvcResult createInterviewRes = mockMvc.perform(post("/api/interviews")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"technology\":\"Java\",\"difficulty\":\"Intermediate\",\"interviewType\":\"Technical\",\"numberOfQuestions\":1}"))
            .andExpect(status().isCreated())
            .andReturn();

        JsonNode createdInterview = objectMapper.readTree(createInterviewRes.getResponse().getContentAsString());
        long interviewId = createdInterview.get("id").asLong();
        long questionId = createdInterview.get("questions").get(0).get("id").asLong();

        mockMvc.perform(post("/api/interviews/" + interviewId + "/submit")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"questionId\":" + questionId + ",\"studentAnswer\":\"In Java HashMap collisions occur when hashCode maps keys to the same bucket.\"}"))
            .andExpect(status().isOk());

        mockMvc.perform(post("/api/interviews/" + interviewId + "/complete")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalScore").value(90));

        // Technical score stays 90 despite 78% AI estimate, and authenticityAnalysis is attached
        mockMvc.perform(get("/api/interviews/" + interviewId + "/results")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.overallScore").value(90))
            .andExpect(jsonPath("$.questions[0].authenticityAnalysis.aiContent.estimatedAiLikelihood").value(78))
            .andExpect(jsonPath("$.questions[0].authenticityAnalysis.plagiarism.statusMessage")
                .value("Online plagiarism verification unavailable."));

        // Also verify interview evaluation still completes if authenticity service fails
        when(aiServiceClient.analyzeFull(anyString(), any(), any(), org.mockito.ArgumentMatchers.anyBoolean()))
            .thenThrow(new AiServiceException("Timeout", HttpStatus.GATEWAY_TIMEOUT));

        MvcResult createSecondRes = mockMvc.perform(post("/api/interviews")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"technology\":\"Java\",\"difficulty\":\"Intermediate\",\"interviewType\":\"Technical\",\"numberOfQuestions\":1}"))
            .andExpect(status().isCreated())
            .andReturn();

        JsonNode secondInt = objectMapper.readTree(createSecondRes.getResponse().getContentAsString());
        long int2Id = secondInt.get("id").asLong();
        long q2Id = secondInt.get("questions").get(0).get("id").asLong();

        mockMvc.perform(post("/api/interviews/" + int2Id + "/submit")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"questionId\":" + q2Id + ",\"studentAnswer\":\"I use ConcurrentHashMap when thread safety matters.\"}"))
            .andExpect(status().isOk());

        mockMvc.perform(post("/api/interviews/" + int2Id + "/complete")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalScore").value(90));

        // Verify duplicate submission deduplication & relationship validation
        long duplicateTestReportCountBefore = mockMvc.perform(get("/api/v1/analysis/history")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString().length();

        Map<String, Object> dupReq = new LinkedHashMap<>();
        dupReq.put("text", "In Java HashMap collisions occur when hashCode maps keys to the same bucket.");
        dupReq.put("questionText", "Explain Java HashMap collisions.");
        dupReq.put("technology", "Java");
        dupReq.put("interviewId", interviewId);
        dupReq.put("questionId", questionId);

        mockMvc.perform(post("/api/v1/analysis/full")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(dupReq)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.aiContent.estimatedAiLikelihood").value(78));

        long duplicateTestReportCountAfter = mockMvc.perform(get("/api/v1/analysis/history")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString().length();
        assertThat(duplicateTestReportCountAfter).isEqualTo(duplicateTestReportCountBefore);

        // Mismatched questionId not belonging to interviewId returns 400
        Map<String, Object> badRelReq = new LinkedHashMap<>();
        badRelReq.put("text", "Sample answer text.");
        badRelReq.put("interviewId", interviewId);
        badRelReq.put("questionId", q2Id);

        mockMvc.perform(post("/api/v1/analysis/full")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(badRelReq)))
            .andExpect(status().isBadRequest());
    }
}
