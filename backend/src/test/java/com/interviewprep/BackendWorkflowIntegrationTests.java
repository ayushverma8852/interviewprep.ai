package com.interviewprep;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.interviewprep.dto.ai.AiEvaluationResponse;
import com.interviewprep.dto.ai.AiQuestionItemDto;
import com.interviewprep.entity.User;
import com.interviewprep.exception.AiServiceException;
import com.interviewprep.repository.EvaluationRepository;
import com.interviewprep.repository.InterviewAnswerRepository;
import com.interviewprep.repository.InterviewRepository;
import com.interviewprep.repository.UserRepository;
import com.interviewprep.service.AiServiceClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.jwt.secret=test-secret-key-at-least-32-characters-long-for-testing-only-12345")
class BackendWorkflowIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private InterviewRepository interviewRepository;

    @Autowired
    private InterviewAnswerRepository answerRepository;

    @Autowired
    private EvaluationRepository evaluationRepository;

    @Autowired
    private com.interviewprep.repository.AnswerAuthenticityReportRepository answerAuthenticityReportRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @MockBean
    private AiServiceClient aiServiceClient;

    @BeforeEach
    void cleanDatabase() {
        answerAuthenticityReportRepository.deleteAll();
        evaluationRepository.deleteAll();
        answerRepository.deleteAll();
        interviewRepository.deleteAll();
        userRepository.deleteAll();
    }

    private String registerAndGetToken(String username, String email, String password) throws Exception {
        Map<String, Object> body = Map.of(
            "username", username,
            "email", email,
            "password", password,
            "fullName", username + " Full"
        );
        MvcResult res = mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.accessToken", not(blankOrNullString())))
            .andReturn();

        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }

    @Test
    void testRegistrationLoginBcryptAndUnauthorizedAccess() throws Exception {
        // 1. Unauthenticated request returns standardized 401 JSON
        mockMvc.perform(get("/api/interviews"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401))
            .andExpect(jsonPath("$.error").value("Unauthorized"));

        // 2. Invalid registration payload fails validation with 400
        mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"ab\",\"email\":\"not-an-email\",\"password\":\"123\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error").value("Validation Error"));

        // 3. Valid registration hashes password with BCrypt and returns JWT
        String token = registerAndGetToken("alice_dev", "alice@interviewprep.ai", "SecurePass123!");
        User saved = userRepository.findByEmail("alice@interviewprep.ai").orElseThrow();
        assertNotEquals("SecurePass123!", saved.getPassword());
        assertTrue(passwordEncoder.matches("SecurePass123!", saved.getPassword()));

        // 4. Duplicate email rejected with 400
        mockMvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                    "username", "alice_2",
                    "email", "alice@interviewprep.ai",
                    "password", "SecurePass123!"
                ))))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message", containsString("Email is already registered")));

        // 5. Wrong password login rejected with 401
        mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"usernameOrEmail\":\"alice@interviewprep.ai\",\"password\":\"WrongPass!\"}"))
            .andExpect(status().isUnauthorized());

        // 6. Valid login returns 200 and accesses /api/auth/me
        mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"usernameOrEmail\":\"alice@interviewprep.ai\",\"password\":\"SecurePass123!\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.accessToken", not(blankOrNullString())));

        mockMvc.perform(get("/api/auth/me")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("alice@interviewprep.ai"));
    }

    @Test
    void testCompleteInterviewLifecycleOwnershipFilteringAndAnalytics() throws Exception {
        String aliceToken = registerAndGetToken("alice_flow", "alice_flow@test.com", "Password123!");
        String bobToken = registerAndGetToken("bob_flow", "bob_flow@test.com", "Password123!");

        AiQuestionItemDto q1 = new AiQuestionItemDto();
        q1.setQuestionId("q-1");
        q1.setQuestionText("How does Java HashMap resolve hash collisions?");
        q1.setTopic("Collections");
        q1.setDifficulty("Intermediate");
        q1.setExpectedConcepts(List.of("hashcode", "equals", "red-black tree"));
        q1.setSampleIdealAnswer("HashMap maps keys via hashCode and uses linked lists or Red-Black trees.");

        AiQuestionItemDto q2 = new AiQuestionItemDto();
        q2.setQuestionId("q-2");
        q2.setQuestionText("Explain volatile vs synchronized in Java.");
        q2.setTopic("Concurrency");
        q2.setDifficulty("Intermediate");
        q2.setExpectedConcepts(List.of("visibility", "atomicity"));
        q2.setSampleIdealAnswer("volatile ensures visibility; synchronized ensures both atomicity and visibility.");

        when(aiServiceClient.generateQuestions("Java", "Intermediate", "Technical", 2))
            .thenReturn(List.of(q1, q2));

        // 1. Invalid interview configuration rejected with 400
        mockMvc.perform(post("/api/interviews")
                .header("Authorization", "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"technology\":\"Java\",\"difficulty\":\"Impossible\",\"interviewType\":\"Technical\",\"numberOfQuestions\":2}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error").value("Validation Error"));

        // 2. Malformed JSON rejected with 400 (not 500)
        mockMvc.perform(post("/api/interviews")
                .header("Authorization", "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{bad-json"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message", containsString("Malformed JSON")));

        // 3. Create interview succeeds (201)
        MvcResult createRes = mockMvc.perform(post("/api/interviews")
                .header("Authorization", "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"technology\":\"Java\",\"difficulty\":\"intermediate\",\"interviewType\":\"technical\",\"numberOfQuestions\":2}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.technology").value("Java"))
            .andExpect(jsonPath("$.difficulty").value("Intermediate"))
            .andExpect(jsonPath("$.interviewType").value("Technical"))
            .andExpect(jsonPath("$.questions", hasSize(2)))
            .andReturn();

        JsonNode createdJson = objectMapper.readTree(createRes.getResponse().getContentAsString());
        long interviewId = createdJson.get("id").asLong();
        long q1Id = createdJson.get("questions").get(0).get("id").asLong();
        long q2Id = createdJson.get("questions").get(1).get("id").asLong();

        // 4. Bob cannot access, submit, complete, view results, or delete Alice's interview (403)
        mockMvc.perform(get("/api/interviews/" + interviewId)
                .header("Authorization", "Bearer " + bobToken))
            .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/interviews/" + interviewId + "/submit")
                .header("Authorization", "Bearer " + bobToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("questionId", q1Id, "studentAnswer", "Hacked"))))
            .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/interviews/" + interviewId + "/results")
                .header("Authorization", "Bearer " + bobToken))
            .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/interviews/" + interviewId)
                .header("Authorization", "Bearer " + bobToken))
            .andExpect(status().isForbidden());

        // 5. Submit & re-submit answer for Q1 updates single row (no duplicate InterviewAnswer)
        mockMvc.perform(post("/api/interviews/" + interviewId + "/submit")
                .header("Authorization", "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("questionId", q1Id, "studentAnswer", "Draft answer"))))
            .andExpect(status().isOk());

        mockMvc.perform(post("/api/interviews/" + interviewId + "/submit")
                .header("Authorization", "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("questionId", q1Id, "studentAnswer", "Uses hashCode and equals with Red-Black trees."))))
            .andExpect(status().isOk());

        mockMvc.perform(post("/api/interviews/" + interviewId + "/submit")
                .header("Authorization", "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("questionId", q2Id, "studentAnswer", "volatile is for visibility only."))))
            .andExpect(status().isOk());

        assertEquals(2, answerRepository.findByInterviewId(interviewId).size());

        // 6. Complete interview with mocked AI evaluation responses
        AiEvaluationResponse eval1 = new AiEvaluationResponse();
        eval1.setScore(88);
        eval1.setCorrectness(90);
        eval1.setRelevance(90);
        eval1.setCompleteness(84);
        eval1.setStrengths(List.of("Mentioned hashCode, equals, and Red-Black tree"));
        eval1.setWeaknesses(List.of("Add capacity threshold 64 detail"));
        eval1.setMatchedConcepts(List.of("hashcode", "equals", "red-black tree"));
        eval1.setMissingConcepts(List.of());
        eval1.setModelAnswer("Ideal HashMap answer");
        eval1.setExplanation("Strong answer.");
        eval1.setProvider("groq");

        AiEvaluationResponse eval2 = new AiEvaluationResponse();
        eval2.setScore(64);
        eval2.setCorrectness(65);
        eval2.setRelevance(80);
        eval2.setCompleteness(50);
        eval2.setStrengths(List.of("Identified visibility guarantee"));
        eval2.setWeaknesses(List.of("Did not explain synchronized atomicity"));
        eval2.setMatchedConcepts(List.of("visibility"));
        eval2.setMissingConcepts(List.of("atomicity"));
        eval2.setModelAnswer("Ideal concurrency answer");
        eval2.setExplanation("Incomplete on atomicity.");
        eval2.setProvider("groq");

        when(aiServiceClient.evaluateBatch(eq("Java"), eq("Intermediate"), anyList()))
            .thenReturn(List.of(eval1, eval2));

        mockMvc.perform(post("/api/interviews/" + interviewId + "/complete")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("COMPLETED"))
            .andExpect(jsonPath("$.totalScore").value(76));

        // Duplicate complete call on already-completed interview must be idempotent (no second AI call)
        mockMvc.perform(post("/api/interviews/" + interviewId + "/complete")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("COMPLETED"))
            .andExpect(jsonPath("$.totalScore").value(76));
        verify(aiServiceClient, times(1)).evaluateBatch(eq("Java"), eq("Intermediate"), anyList());

        // 7. Reject answer modification after completion
        mockMvc.perform(post("/api/interviews/" + interviewId + "/submit")
                .header("Authorization", "Bearer " + aliceToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("questionId", q1Id, "studentAnswer", "Late edit"))))
            .andExpect(status().isBadRequest());

        // 8. Retrieve evaluation report (single EntityGraph query, ordered)
        mockMvc.perform(get("/api/interviews/" + interviewId + "/results")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.overallScore").value(76))
            .andExpect(jsonPath("$.questions", hasSize(2)))
            .andExpect(jsonPath("$.questions[0].topic").value("Collections"))
            .andExpect(jsonPath("$.questions[1].topic").value("Concurrency"));

        // 9. History filtering & pagination + Performance summary/analytics
        mockMvc.perform(get("/api/interviews?technology=Java&status=COMPLETED")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].totalScore").value(76));

        mockMvc.perform(get("/api/interviews/paged?page=0&size=5")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.items[0].id").value(interviewId));

        mockMvc.perform(get("/api/performance/summary")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.completedInterviews").value(1))
            .andExpect(jsonPath("$.bestScore").value(76))
            .andExpect(jsonPath("$.technologyAverageScores.Java").value(76.0));

        mockMvc.perform(get("/api/performance/analytics")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.overallAverageScore").value(76.0))
            .andExpect(jsonPath("$.strongTopics", hasItem("Collections")))
            .andExpect(jsonPath("$.weakTopics", hasItem("Concurrency")));

        // 10. Invalid ID and non-numeric ID return clean 404 / 400
        mockMvc.perform(get("/api/interviews/999999")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/interviews/not-a-number")
                .header("Authorization", "Bearer " + aliceToken))
            .andExpect(status().isBadRequest());
    }

    @Test
    void testAiServiceFailureDoesNotCreateOrphanInterview() throws Exception {
        String token = registerAndGetToken("fail_user", "fail_user@test.com", "Password123!");

        when(aiServiceClient.generateQuestions(anyString(), anyString(), anyString(), anyInt()))
            .thenThrow(new AiServiceException("AI service unavailable", HttpStatus.SERVICE_UNAVAILABLE, null));

        mockMvc.perform(post("/api/interviews")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"technology\":\"Python\",\"difficulty\":\"Beginner\",\"interviewType\":\"Technical\",\"numberOfQuestions\":3}"))
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath("$.message", containsString("AI service unavailable")));

        assertEquals(0, interviewRepository.count());

        // Also verify HTTP 429 rate-limit response propagates Retry-After and X-RateLimit-Scope cleanly
        doThrow(new AiServiceException(
            "Groq AI token-per-minute (TPM) limit exceeded. Please wait about 12 seconds and click Retry.",
            HttpStatus.TOO_MANY_REQUESTS,
            null,
            12,
            "tpm"
        )).when(aiServiceClient).generateQuestions(anyString(), anyString(), anyString(), anyInt());

        mockMvc.perform(post("/api/interviews")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"technology\":\"Java\",\"difficulty\":\"Intermediate\",\"interviewType\":\"Technical\",\"numberOfQuestions\":5}"))
            .andExpect(status().isTooManyRequests())
            .andExpect(header().string("Retry-After", "12"))
            .andExpect(header().string("X-RateLimit-Scope", "tpm"))
            .andExpect(jsonPath("$.status").value(429))
            .andExpect(jsonPath("$.message", containsString("TPM")));
    }

    @Test
    void testSecuritySqlInjectionCorsAndSensitiveFieldProtection() throws Exception {
        String token = registerAndGetToken("sec_user", "sec_user@test.com", "StrongPass123!");

        // 1. User endpoints never leak password hashes
        mockMvc.perform(get("/api/auth/me")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("sec_user@test.com"))
            .andExpect(jsonPath("$.password").doesNotExist());

        // 2. Malformed, tampered, or non-Bearer tokens are rejected with 401
        mockMvc.perform(get("/api/interviews")
                .header("Authorization", "Bearer invalid.jwt.payload"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401));

        // 3. SQL injection payloads in query parameters / login fields are safely parameterized
        mockMvc.perform(get("/api/interviews?technology=Java' OR '1'='1&status=COMPLETED")
                .header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(0)));

        mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"usernameOrEmail\":\"sec_user' OR '1'='1\",\"password\":\"anything\"}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.message").value("Invalid username, email or password"));

        // 4. CORS rejects untrusted origins and allows configured localhost origin
        mockMvc.perform(options("/api/interviews")
                .header("Origin", "https://evil.example.com")
                .header("Access-Control-Request-Method", "GET"))
            .andExpect(status().isForbidden());

        mockMvc.perform(options("/api/interviews")
                .header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "GET"))
            .andExpect(status().isOk())
            .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
    }
}
