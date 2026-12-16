-- =============================================================================
-- Flyway Database Migration: V2 Unique Constraints & Extended User Profile
-- =============================================================================

-- 1. Remove duplicate evaluations first (keeping the latest evaluation per interview+question)
DELETE e1 FROM evaluations e1
INNER JOIN evaluations e2
    ON e1.interview_id = e2.interview_id
   AND e1.question_id = e2.question_id
   AND e1.id < e2.id;

-- 2. Reassign any surviving evaluation pointing to an older duplicate answer
--    so FK ON DELETE CASCADE on evaluations.answer_id cannot delete valid evaluations
UPDATE evaluations e
INNER JOIN (
    SELECT interview_id, question_id, MAX(id) AS keep_answer_id
    FROM interview_answers
    GROUP BY interview_id, question_id
) a
    ON e.interview_id = a.interview_id
   AND e.question_id = a.question_id
SET e.answer_id = a.keep_answer_id
WHERE e.answer_id <> a.keep_answer_id;

-- 3. Now safely delete older duplicate answers (no evaluations reference them)
DELETE a1 FROM interview_answers a1
INNER JOIN interview_answers a2
    ON a1.interview_id = a2.interview_id
   AND a1.question_id = a2.question_id
   AND a1.id < a2.id;

-- 4. Enforce one answer and one evaluation per interview question
ALTER TABLE interview_answers
    ADD CONSTRAINT uq_answers_interview_question UNIQUE (interview_id, question_id);

ALTER TABLE evaluations
    ADD CONSTRAINT uq_evaluations_interview_question UNIQUE (interview_id, question_id);

-- 5. Persist extended user profile fields in MySQL
ALTER TABLE users
    ADD COLUMN target_role VARCHAR(120) DEFAULT NULL,
    ADD COLUMN experience_level VARCHAR(100) DEFAULT NULL,
    ADD COLUMN college VARCHAR(150) DEFAULT NULL,
    ADD COLUMN degree VARCHAR(150) DEFAULT NULL,
    ADD COLUMN graduation_year VARCHAR(20) DEFAULT NULL,
    ADD COLUMN bio TEXT DEFAULT NULL;
