package com.interviewprep;

import com.interviewprep.dto.ai.AiBatchEvaluationItemDto;
import com.interviewprep.dto.ai.AiEvaluationResponse;
import com.interviewprep.entity.*;
import com.interviewprep.exception.AiServiceException;
import com.interviewprep.exception.BadRequestException;
import com.interviewprep.repository.*;
import com.interviewprep.service.AiServiceClient;
import com.interviewprep.service.EvaluationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EvaluationServiceTests {

    @Mock
    private EvaluationRepository evaluationRepository;

    @Mock
    private InterviewQuestionRepository questionRepository;

    @Mock
    private InterviewAnswerRepository answerRepository;

    @Mock
    private InterviewRepository interviewRepository;

    @Mock
    private AiServiceClient aiServiceClient;

    @InjectMocks
    private EvaluationService evaluationService;

    private User testUser;
    private Interview testInterview;
    private InterviewQuestion q1;

    @BeforeEach
    void setUp() {
        testUser = new User("tester", "tester@test.com", "pass123", "Tester");
        testUser.setId(1L);

        testInterview = new Interview(testUser, "Java", "Intermediate", "Technical", 1);
        testInterview.setId(10L);

        q1 = new InterviewQuestion(testInterview, 1, "Explain Java Threads", "Concurrency", "Intermediate", "threads,runnable", "Ideal answer");
        q1.setId(101L);
    }

    @Test
    void testEvaluateInterviewPreventsDuplicateAiCallsWhenAlreadyEvaluated() {
        when(questionRepository.findByInterviewIdOrderByQuestionOrderAsc(10L)).thenReturn(List.of(q1));

        Evaluation existingEval = new Evaluation();
        existingEval.setScore(88);
        when(evaluationRepository.findByInterviewId(10L)).thenReturn(List.of(existingEval));

        evaluationService.evaluateInterview(testInterview);

        assertEquals(88, testInterview.getTotalScore());
        verify(aiServiceClient, never()).evaluateAnswer(any(), any(), any(), any());
        verify(evaluationRepository, never()).saveAll(any());
    }

    @Test
    void testEvaluateInterviewThrowsWhenNoQuestionsExist() {
        when(questionRepository.findByInterviewIdOrderByQuestionOrderAsc(10L)).thenReturn(List.of());

        assertThrows(BadRequestException.class, () ->
            evaluationService.evaluateInterview(testInterview)
        );
    }

    @Test
    void testEvaluateInterviewThrowsWhenAiReturnsNullScore() {
        when(questionRepository.findByInterviewIdOrderByQuestionOrderAsc(10L)).thenReturn(List.of(q1));
        when(evaluationRepository.findByInterviewId(10L)).thenReturn(List.of());

        InterviewAnswer ans = new InterviewAnswer(testInterview, q1, "Threads run concurrently.");
        when(answerRepository.findByInterviewIdAndQuestionId(10L, 101L)).thenReturn(Optional.of(ans));

        AiEvaluationResponse aiRes = new AiEvaluationResponse();
        aiRes.setScore(null); // Invalid AI response
        when(aiServiceClient.evaluateAnswer(any(), any(), any(), any())).thenReturn(aiRes);

        assertThrows(IllegalStateException.class, () ->
            evaluationService.evaluateInterview(testInterview)
        );

        verify(evaluationRepository, never()).saveAll(any());
    }

    @Test
    void testEvaluateInterviewSuccessPersistsTransactionally() {
        when(questionRepository.findByInterviewIdOrderByQuestionOrderAsc(10L)).thenReturn(List.of(q1));
        when(evaluationRepository.findByInterviewId(10L)).thenReturn(List.of());

        InterviewAnswer ans = new InterviewAnswer(testInterview, q1, "Threads run concurrently.");
        when(answerRepository.findByInterviewIdAndQuestionId(10L, 101L)).thenReturn(Optional.of(ans));

        AiEvaluationResponse aiRes = new AiEvaluationResponse();
        aiRes.setScore(90);
        aiRes.setCorrectness(95);
        aiRes.setRelevance(90);
        aiRes.setCompleteness(85);
        aiRes.setModelAnswer("Threads in Java are created via Thread class or Runnable interface.");
        aiRes.setExplanation("Well explained.");
        aiRes.setProvider("gemini");
        when(aiServiceClient.evaluateAnswer(any(), any(), any(), any())).thenReturn(aiRes);

        evaluationService.evaluateInterview(testInterview);

        assertEquals(90, testInterview.getTotalScore());
        verify(evaluationRepository, times(1)).saveAll(anyList());
        verify(interviewRepository, times(1)).save(testInterview);
    }

    @Test
    void testEvaluateInterviewDoesNotPersistPartialEvaluationsOnAiFailure() {
        InterviewQuestion q2 = new InterviewQuestion(testInterview, 2, "Explain HashMap", "Collections", "Intermediate", "hashCode,equals", "Ideal");
        q2.setId(102L);
        when(questionRepository.findByInterviewIdOrderByQuestionOrderAsc(10L)).thenReturn(List.of(q1, q2));
        when(evaluationRepository.findByInterviewId(10L)).thenReturn(List.of());

        InterviewAnswer ans1 = new InterviewAnswer(testInterview, q1, "Threads run concurrently.");
        when(answerRepository.findByInterviewIdAndQuestionId(10L, 101L)).thenReturn(Optional.of(ans1));
        when(answerRepository.findByInterviewIdAndQuestionId(10L, 102L)).thenReturn(Optional.empty());

        when(aiServiceClient.evaluateBatch(eq("Java"), eq("Intermediate"), anyList()))
            .thenThrow(new AiServiceException("Groq AI rate limit exceeded.", HttpStatus.TOO_MANY_REQUESTS, null, 15, "tpm"));

        AiServiceException ex = assertThrows(AiServiceException.class, () ->
            evaluationService.evaluateInterview(testInterview)
        );
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatus());

        verify(answerRepository, never()).saveAll(any());
        verify(evaluationRepository, never()).saveAll(any());
        verify(interviewRepository, never()).save(any());
        assertNull(testInterview.getTotalScore());
    }

    @Test
    void testEvaluateInterviewEvaluatesFiveQuestionsInSingleBatchCall() {
        List<InterviewQuestion> fiveQuestions = new ArrayList<>();
        List<AiEvaluationResponse> batchResponses = new ArrayList<>();

        for (int i = 1; i <= 5; i++) {
            InterviewQuestion q = new InterviewQuestion(
                testInterview, i, "Question " + i, "Topic " + i, "Intermediate", "concept", "Ideal " + i
            );
            q.setId(200L + i);
            fiveQuestions.add(q);

            InterviewAnswer ans = new InterviewAnswer(testInterview, q, "Student answer " + i);
            when(answerRepository.findByInterviewIdAndQuestionId(10L, 200L + i)).thenReturn(Optional.of(ans));

            AiEvaluationResponse eval = new AiEvaluationResponse();
            eval.setScore(80);
            eval.setCorrectness(80);
            eval.setRelevance(85);
            eval.setCompleteness(75);
            eval.setModelAnswer("Model answer " + i);
            eval.setProvider("groq");
            batchResponses.add(eval);
        }

        when(questionRepository.findByInterviewIdOrderByQuestionOrderAsc(10L)).thenReturn(fiveQuestions);
        when(evaluationRepository.findByInterviewId(10L)).thenReturn(List.of());
        when(aiServiceClient.evaluateBatch(eq("Java"), eq("Intermediate"), anyList())).thenReturn(batchResponses);

        evaluationService.evaluateInterview(testInterview);

        assertEquals(80, testInterview.getTotalScore());
        verify(aiServiceClient, times(1)).evaluateBatch(eq("Java"), eq("Intermediate"), argThat(items -> items.size() == 5));
        verify(aiServiceClient, never()).evaluateAnswer(any(), any(), any(), any());
        verify(evaluationRepository, times(1)).saveAll(argThat((List<Evaluation> saved) -> saved.size() == 5));
    }
}
