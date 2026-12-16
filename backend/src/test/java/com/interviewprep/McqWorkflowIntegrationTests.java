package com.interviewprep;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewprep.dto.ai.AiMcqGenerateResponse;
import com.interviewprep.dto.ai.AiMcqQuestionItemDto;
import com.interviewprep.exception.AiServiceException;
import com.interviewprep.repository.*;
import com.interviewprep.service.AiServiceClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.jwt.secret=test-secret-key-at-least-32-characters-long-for-testing-only-12345")
class McqWorkflowIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private McqQuizRepository mcqQuizRepository;

    @Autowired
    private McqQuizAttemptRepository mcqQuizAttemptRepository;

    @Autowired
    private McqQuizAnswerRepository mcqQuizAnswerRepository;

    @MockBean
    private AiServiceClient aiServiceClient;

    @BeforeEach
    void cleanDatabase() {
        mcqQuizAnswerRepository.deleteAll();
        mcqQuizAttemptRepository.deleteAll();
        mcqQuizRepository.deleteAll();
        userRepository.deleteAll();
    }

    private String registerAndGetToken(String username, String email, String password) throws Exception {
        Map<String, Object> body = Map.of(
            "username", username,
            "email", email,
            "password", password,
            "fullName", username + " Candidate"
        );
        MvcResult res = mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)))
            .andExpect(status().isCreated())
            .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private AiMcqGenerateResponse buildSampleAiMcqResponse() {
        AiMcqQuestionItemDto q1 = new AiMcqQuestionItemDto();
        q1.setQuestionId("m1");
        q1.setQuestionText("Which Java keyword guarantees memory visibility of reads and writes across threads?");
        q1.setOptionA("volatile");
        q1.setOptionB("transient");
        q1.setOptionC("static");
        q1.setOptionD("default");
        q1.setCorrectOption("A");
        q1.setExplanation("volatile establishes a happens-before memory barrier for variable visibility.");
        q1.setTopic("Concurrency");
        q1.setDifficulty("Intermediate");

        AiMcqQuestionItemDto q2 = new AiMcqQuestionItemDto();
        q2.setQuestionId("m2");
        q2.setQuestionText("In Java 8 HashMap, what structure replaces a linked bucket after treeification?");
        q2.setOptionA("Skip list");
        q2.setOptionB("Red-Black Tree");
        q2.setOptionC("AVL Heap");
        q2.setOptionD("B+ Trie");
        q2.setCorrectOption("B");
        q2.setExplanation("Java 8 HashMap converts long collision chains into balanced Red-Black Trees.");
        q2.setTopic("Collections");
        q2.setDifficulty("Intermediate");

        AiMcqQuestionItemDto q3 = new AiMcqQuestionItemDto();
        q3.setQuestionId("m3");
        q3.setQuestionText("Which JVM memory region stores method local frames and primitive variables?");
        q3.setOptionA("Metaspace");
        q3.setOptionB("Heap");
        q3.setOptionC("JVM Stack");
        q3.setOptionD("Code Cache");
        q3.setCorrectOption("C");
        q3.setExplanation("Each thread maintains a JVM Stack holding stack frames for local primitives and references.");
        q3.setTopic("JVM Memory");
        q3.setDifficulty("Intermediate");

        AiMcqGenerateResponse resp = new AiMcqGenerateResponse();
        resp.setStatus("success");
        resp.setProvider("groq");
        resp.setSubject("Java");
        resp.setDifficulty("Intermediate");
        resp.setCount(3);
        resp.setQuestions(List.of(q1, q2, q3));
        return resp;
    }

    @Test
    void unauthenticatedMcqRequestsReturnUnauthorized() throws Exception {
        mockMvc.perform(get("/api/v1/mcq/attempts"))
            .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/mcq/generate")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"subject\":\"Java\",\"difficulty\":\"Intermediate\",\"numberOfQuestions\":5}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void fullMcqLifecycleHidesAnswersBeforeSubmitPreventsDuplicatesAndIsolatesUsers() throws Exception {
        String tokenUser1 = registerAndGetToken("mcq_u1", "mcqu1@example.com", "Password123!");
        String tokenUser2 = registerAndGetToken("mcq_u2", "mcqu2@example.com", "Password123!");

        when(aiServiceClient.generateMcqs(eq("Java"), eq("Intermediate"), eq(3), isNull()))
            .thenReturn(buildSampleAiMcqResponse());

        // 1. Generate quiz -> must NEVER leak correctOption or explanation
        MvcResult genRes = mockMvc.perform(post("/api/v1/mcq/generate")
                .header("Authorization", "Bearer " + tokenUser1)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"subject\":\"Java\",\"difficulty\":\"Intermediate\",\"numberOfQuestions\":3,\"timeLimitPerQuestionSeconds\":30}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.quizId").isNumber())
            .andExpect(jsonPath("$.subject", is("Java")))
            .andExpect(jsonPath("$.totalQuestions", is(3)))
            .andExpect(jsonPath("$.questions", hasSize(3)))
            .andReturn();

        String genJsonStr = genRes.getResponse().getContentAsString();
        assertFalse(genJsonStr.contains("correctOption"), "Generated quiz response must never expose correctOption");
        assertFalse(genJsonStr.contains("happens-before"), "Generated quiz response must never expose explanation");

        JsonNode genJson = objectMapper.readTree(genJsonStr);
        long quizId = genJson.get("quizId").asLong();
        long q1Id = genJson.get("questions").get(0).get("id").asLong();
        long q2Id = genJson.get("questions").get(1).get("id").asLong();
        long q3Id = genJson.get("questions").get(2).get("id").asLong();

        // 2. User 2 cannot start an attempt on User 1's quiz
        mockMvc.perform(post("/api/v1/mcq/attempts")
                .header("Authorization", "Bearer " + tokenUser2)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"quizId\":" + quizId + "}"))
            .andExpect(status().isForbidden());

        // 3. User 1 starts attempt
        MvcResult attRes = mockMvc.perform(post("/api/v1/mcq/attempts")
                .header("Authorization", "Bearer " + tokenUser1)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"quizId\":" + quizId + "}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status", is("IN_PROGRESS")))
            .andExpect(jsonPath("$.questions", hasSize(3)))
            .andReturn();

        String attJsonStr = attRes.getResponse().getContentAsString();
        assertFalse(attJsonStr.contains("correctOption"), "Active attempt must never leak correctOption");
        long attemptId = objectMapper.readTree(attJsonStr).get("attemptId").asLong();

        // 4. GET active attempt must remain sanitized and reject User 2
        MvcResult activeGet = mockMvc.perform(get("/api/v1/mcq/attempts/" + attemptId)
                .header("Authorization", "Bearer " + tokenUser1))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status", is("IN_PROGRESS")))
            .andReturn();
        assertFalse(activeGet.getResponse().getContentAsString().contains("correctOption"));

        mockMvc.perform(get("/api/v1/mcq/attempts/" + attemptId)
                .header("Authorization", "Bearer " + tokenUser2))
            .andExpect(status().isForbidden());

        // 5. Submit answers: q1=A (correct), q2=A (wrong, correct=B), q3 omitted (unattempted)
        Map<String, Object> submitPayload = Map.of(
            "timeTakenSeconds", 42,
            "answers", List.of(
                Map.of("questionId", q1Id, "selectedOption", "A"),
                Map.of("questionId", q2Id, "selectedOption", "A")
            )
        );

        MvcResult submitRes = mockMvc.perform(post("/api/v1/mcq/attempts/" + attemptId + "/submit")
                .header("Authorization", "Bearer " + tokenUser1)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(submitPayload)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status", is("COMPLETED")))
            .andExpect(jsonPath("$.correctCount", is(1)))
            .andExpect(jsonPath("$.incorrectCount", is(1)))
            .andExpect(jsonPath("$.unattemptedCount", is(1)))
            .andExpect(jsonPath("$.score", is(33)))
            .andExpect(jsonPath("$.timeTakenSeconds", is(42)))
            .andExpect(jsonPath("$.reviewQuestions", hasSize(3)))
            .andExpect(jsonPath("$.reviewQuestions[0].correctOption", is("A")))
            .andExpect(jsonPath("$.reviewQuestions[0].status", is("CORRECT")))
            .andExpect(jsonPath("$.reviewQuestions[1].correctOption", is("B")))
            .andExpect(jsonPath("$.reviewQuestions[1].status", is("INCORRECT")))
            .andExpect(jsonPath("$.reviewQuestions[2].status", is("UNATTEMPTED")))
            .andExpect(jsonPath("$.topicBreakdown", hasSize(3)))
            .andReturn();

        assertTrue(submitRes.getResponse().getContentAsString().contains("happens-before"));

        // 6. Duplicate submission must be rejected
        mockMvc.perform(post("/api/v1/mcq/attempts/" + attemptId + "/submit")
                .header("Authorization", "Bearer " + tokenUser1)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(submitPayload)))
            .andExpect(status().isBadRequest());

        // 7. History & Performance reflect completed quiz for User 1 and stay isolated from User 2
        mockMvc.perform(get("/api/v1/mcq/attempts")
                .header("Authorization", "Bearer " + tokenUser1))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].attemptId", is((int) attemptId)));

        mockMvc.perform(get("/api/v1/mcq/performance")
                .header("Authorization", "Bearer " + tokenUser1))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalQuizzesAttempted", is(1)))
            .andExpect(jsonPath("$.completedQuizzes", is(1)))
            .andExpect(jsonPath("$.bestScore", is(33)))
            .andExpect(jsonPath("$.subjectPerformance", hasSize(1)));

        mockMvc.perform(get("/api/v1/mcq/performance")
                .header("Authorization", "Bearer " + tokenUser2))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalQuizzesAttempted", is(0)));

        // 8. Invalid attempt ID returns 404
        mockMvc.perform(get("/api/v1/mcq/attempts/999999")
                .header("Authorization", "Bearer " + tokenUser1))
            .andExpect(status().isNotFound());
    }

    @Test
    void aiFailurePropagatesErrorWithoutPersistingFakeQuiz() throws Exception {
        String token = registerAndGetToken("mcq_err", "mcqerr@example.com", "Password123!");
        when(aiServiceClient.generateMcqs(anyString(), anyString(), anyInt(), any()))
            .thenThrow(new AiServiceException("AI service unavailable", HttpStatus.SERVICE_UNAVAILABLE));

        mockMvc.perform(post("/api/v1/mcq/generate")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"subject\":\"Python\",\"difficulty\":\"Beginner\",\"numberOfQuestions\":5}"))
            .andExpect(status().isServiceUnavailable());

        assertEquals(0, mcqQuizRepository.count());
    }
}
