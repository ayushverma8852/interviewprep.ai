package com.interviewprep.repository;

import com.interviewprep.entity.McqQuizQuestion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface McqQuizQuestionRepository extends JpaRepository<McqQuizQuestion, Long> {
    List<McqQuizQuestion> findByQuizIdOrderByQuestionOrderAsc(Long quizId);
}
