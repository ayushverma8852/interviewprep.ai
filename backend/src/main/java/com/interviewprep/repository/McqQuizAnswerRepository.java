package com.interviewprep.repository;

import com.interviewprep.entity.McqQuizAnswer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface McqQuizAnswerRepository extends JpaRepository<McqQuizAnswer, Long> {

    @Query("SELECT ans FROM McqQuizAnswer ans JOIN FETCH ans.question WHERE ans.attempt.id = :attemptId")
    List<McqQuizAnswer> findByAttemptIdWithQuestion(@Param("attemptId") Long attemptId);
}
