package com.interviewprep.repository;

import com.interviewprep.entity.McqQuiz;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface McqQuizRepository extends JpaRepository<McqQuiz, Long> {
    List<McqQuiz> findByUserIdOrderByCreatedAtDesc(Long userId);
}
