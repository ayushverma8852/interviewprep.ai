package com.interviewprep.repository;

import com.interviewprep.entity.McqQuizAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface McqQuizAttemptRepository extends JpaRepository<McqQuizAttempt, Long> {

    @Query("SELECT a FROM McqQuizAttempt a JOIN FETCH a.quiz WHERE a.user.id = :userId ORDER BY a.startedAt DESC")
    List<McqQuizAttempt> findByUserIdWithQuizOrderByStartedAtDesc(@Param("userId") Long userId);

    @Query("SELECT a FROM McqQuizAttempt a JOIN FETCH a.quiz WHERE a.user.id = :userId AND a.status = 'COMPLETED' ORDER BY a.completedAt DESC")
    List<McqQuizAttempt> findCompletedByUserIdWithQuiz(@Param("userId") Long userId);
}
