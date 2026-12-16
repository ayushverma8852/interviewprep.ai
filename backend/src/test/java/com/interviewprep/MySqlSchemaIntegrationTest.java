package com.interviewprep;

import com.interviewprep.entity.Evaluation;
import com.interviewprep.entity.Interview;
import com.interviewprep.entity.InterviewAnswer;
import com.interviewprep.entity.InterviewQuestion;
import com.interviewprep.entity.User;
import com.interviewprep.repository.EvaluationRepository;
import com.interviewprep.repository.InterviewAnswerRepository;
import com.interviewprep.repository.InterviewQuestionRepository;
import com.interviewprep.repository.InterviewRepository;
import com.interviewprep.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:mysql://${DB_HOST:localhost}:${DB_PORT:3306}/${DB_NAME:interviewprep_ai}?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC",
    "spring.datasource.username=${DB_USER:root}",
    "spring.datasource.password=${DB_PASSWORD}",
    "spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver",
    "spring.jpa.hibernate.ddl-auto=validate",
    "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.MySQLDialect",
    "spring.flyway.enabled=true",
    "spring.flyway.baseline-on-migrate=true",
    "spring.flyway.locations=classpath:db/migration",
    "app.jwt.secret=test-secret-key-at-least-64-characters-long-for-hs512-testing-only-01",
    "app.jwt.expiration-ms=86400000",
    "app.cors.allowed-origins=http://localhost:5173",
    "app.ai-service.url=http://localhost:8000"
})
public class MySqlSchemaIntegrationTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private InterviewRepository interviewRepository;

    @Autowired
    private InterviewQuestionRepository questionRepository;

    @Autowired
    private InterviewAnswerRepository answerRepository;

    @Autowired
    private EvaluationRepository evaluationRepository;

    @Test
    void testFlywayMigrationAndSchemaValidationWithMySql() {
        // 1. Verify demo user seeded by Flyway V1 exists and was disabled by V4
        Optional<User> demoUserOpt = userRepository.findByUsername("demouser");
        assertTrue(demoUserOpt.isPresent(), "Demo user seeded by Flyway V1 must exist");
        User demoUser = demoUserOpt.get();
        assertEquals("demo@interviewprep.ai", demoUser.getEmail());
        assertEquals("ROLE_USER", demoUser.getRole());
        assertEquals(Boolean.FALSE, demoUser.getEnabled(), "V4 migration must disable V1 demo account in MySQL/production");

        // 2. Verify full 5-table persistence (User -> Interview -> Question -> Answer -> Evaluation)
        Interview interview = new Interview(demoUser, "Spring Boot", "Advanced", "Technical", 3);
        interview = interviewRepository.save(interview);
        assertNotNull(interview.getId());

        InterviewQuestion question = new InterviewQuestion(
            interview, 1, "Explain Spring Security filter chain", "Security", "Advanced", "FilterChain,AuthenticationManager", "Sample answer"
        );
        question = questionRepository.save(question);
        assertNotNull(question.getId());

        InterviewAnswer answer = new InterviewAnswer();
        answer.setInterview(interview);
        answer.setQuestion(question);
        answer.setStudentAnswer("Spring Security routes HTTP requests through SecurityFilterChain and JwtAuthenticationFilter.");
        answer = answerRepository.save(answer);
        assertNotNull(answer.getId());

        Evaluation evaluation = new Evaluation();
        evaluation.setInterview(interview);
        evaluation.setQuestion(question);
        evaluation.setAnswer(answer);
        evaluation.setScore(85);
        evaluation.setCorrectness(88);
        evaluation.setRelevance(90);
        evaluation.setCompleteness(80);
        evaluation.setModelAnswer("Benchmark Spring Security filter chain answer.");
        evaluation.setAiProvider("groq");
        evaluation = evaluationRepository.save(evaluation);
        assertNotNull(evaluation.getId());

        // 3. Verify relational lookups (matching EvaluationService query with EntityGraph)
        List<InterviewQuestion> questions = questionRepository.findByInterviewIdOrderByQuestionOrderAsc(interview.getId());
        assertEquals(1, questions.size());
        assertEquals("Security", questions.get(0).getTopic());
        List<Evaluation> savedEvaluations = evaluationRepository.findByInterviewIdOrderByQuestionQuestionOrderAsc(interview.getId());
        assertEquals(1, savedEvaluations.size());
        assertEquals(85, savedEvaluations.get(0).getScore());
        assertEquals("Security", savedEvaluations.get(0).getQuestion().getTopic());

        // Clean up test interview (cascades via MySQL FKs / JPA cleanup)
        evaluationRepository.delete(evaluation);
        answerRepository.delete(answer);
        interviewRepository.delete(interview);
    }
}
