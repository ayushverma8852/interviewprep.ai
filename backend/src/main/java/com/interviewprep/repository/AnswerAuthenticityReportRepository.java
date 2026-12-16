package com.interviewprep.repository;

import com.interviewprep.entity.AnswerAuthenticityReport;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AnswerAuthenticityReportRepository extends JpaRepository<AnswerAuthenticityReport, Long> {
    List<AnswerAuthenticityReport> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<AnswerAuthenticityReport> findByUserIdAndInterviewIdOrderByCreatedAtDesc(Long userId, Long interviewId);
    Optional<AnswerAuthenticityReport> findFirstByUserIdAndInterviewIdAndQuestionIdAndAnswerHashOrderByCreatedAtDesc(
        Long userId,
        Long interviewId,
        Long questionId,
        String answerHash
    );
    Optional<AnswerAuthenticityReport> findFirstByUserIdAndInterviewIdIsNullAndQuestionIdIsNullAndAnswerHashOrderByCreatedAtDesc(
        Long userId,
        String answerHash
    );
}
