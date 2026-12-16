-- =============================================================================
-- Flyway Database Migration: V5 MCQ Practice Mode Tables
-- =============================================================================

CREATE TABLE IF NOT EXISTS mcq_quizzes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    subject VARCHAR(80) NOT NULL,
    topic VARCHAR(120) DEFAULT NULL,
    difficulty VARCHAR(50) NOT NULL,
    total_questions INT NOT NULL DEFAULT 10,
    time_limit_per_question_sec INT NOT NULL DEFAULT 0,
    ai_provider VARCHAR(50) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_mcq_quizzes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_mcq_quizzes_user_created (user_id, created_at),
    INDEX idx_mcq_quizzes_user_subject (user_id, subject)
);

CREATE TABLE IF NOT EXISTS mcq_quiz_questions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    quiz_id BIGINT NOT NULL,
    question_order INT NOT NULL,
    question_text TEXT NOT NULL,
    option_a TEXT NOT NULL,
    option_b TEXT NOT NULL,
    option_c TEXT NOT NULL,
    option_d TEXT NOT NULL,
    correct_option VARCHAR(1) NOT NULL,
    explanation TEXT NOT NULL,
    topic VARCHAR(120) NOT NULL,
    difficulty VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_mcq_questions_quiz FOREIGN KEY (quiz_id) REFERENCES mcq_quizzes(id) ON DELETE CASCADE,
    CONSTRAINT uq_mcq_question_order UNIQUE (quiz_id, question_order),
    INDEX idx_mcq_questions_quiz (quiz_id)
);

CREATE TABLE IF NOT EXISTS mcq_quiz_attempts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    quiz_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
    total_questions INT NOT NULL,
    correct_count INT NOT NULL DEFAULT 0,
    incorrect_count INT NOT NULL DEFAULT 0,
    unattempted_count INT NOT NULL DEFAULT 0,
    score INT NOT NULL DEFAULT 0,
    accuracy DOUBLE NOT NULL DEFAULT 0,
    time_taken_seconds INT NOT NULL DEFAULT 0,
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT fk_mcq_attempts_quiz FOREIGN KEY (quiz_id) REFERENCES mcq_quizzes(id) ON DELETE CASCADE,
    CONSTRAINT fk_mcq_attempts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_mcq_attempts_user_started (user_id, started_at),
    INDEX idx_mcq_attempts_user_status (user_id, status),
    INDEX idx_mcq_attempts_quiz (quiz_id)
);

CREATE TABLE IF NOT EXISTS mcq_quiz_answers (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    attempt_id BIGINT NOT NULL,
    question_id BIGINT NOT NULL,
    selected_option VARCHAR(1) DEFAULT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,
    answered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_mcq_answers_attempt FOREIGN KEY (attempt_id) REFERENCES mcq_quiz_attempts(id) ON DELETE CASCADE,
    CONSTRAINT fk_mcq_answers_question FOREIGN KEY (question_id) REFERENCES mcq_quiz_questions(id) ON DELETE CASCADE,
    CONSTRAINT uq_mcq_attempt_question UNIQUE (attempt_id, question_id),
    INDEX idx_mcq_answers_attempt (attempt_id)
);
