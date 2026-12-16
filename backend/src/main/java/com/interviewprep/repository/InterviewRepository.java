package com.interviewprep.repository;

import com.interviewprep.entity.Interview;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface InterviewRepository extends JpaRepository<Interview, Long> {
    List<Interview> findByUserIdOrderByCreatedAtDesc(Long userId);

    List<Interview> findTop5ByUserIdOrderByCreatedAtDesc(Long userId);

    @Query(
        "SELECT i FROM Interview i WHERE i.user.id = :userId " +
        "AND (:technology IS NULL OR LOWER(i.technology) = LOWER(:technology)) " +
        "AND (:difficulty IS NULL OR LOWER(i.difficulty) = LOWER(:difficulty)) " +
        "AND (:status IS NULL OR LOWER(i.status) = LOWER(:status)) " +
        "ORDER BY i.createdAt DESC"
    )
    Page<Interview> findFilteredByUserId(
        @Param("userId") Long userId,
        @Param("technology") String technology,
        @Param("difficulty") String difficulty,
        @Param("status") String status,
        Pageable pageable
    );

    @Query("SELECT AVG(i.totalScore) FROM Interview i WHERE i.user.id = :userId AND i.status = 'COMPLETED' AND i.totalScore IS NOT NULL")
    Double getAverageScoreByUserId(@Param("userId") Long userId);

    @Query("SELECT MAX(i.totalScore) FROM Interview i WHERE i.user.id = :userId AND i.status = 'COMPLETED' AND i.totalScore IS NOT NULL")
    Integer getBestScoreByUserId(@Param("userId") Long userId);

    @Query("SELECT i.technology, AVG(i.totalScore) FROM Interview i WHERE i.user.id = :userId AND i.status = 'COMPLETED' AND i.totalScore IS NOT NULL GROUP BY i.technology")
    List<Object[]> getTechnologyAverageScoresByUserId(@Param("userId") Long userId);

    Long countByUserIdAndStatus(Long userId, String status);

    Long countByUserId(Long userId);
}
