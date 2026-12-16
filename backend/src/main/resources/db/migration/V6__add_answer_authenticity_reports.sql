-- =============================================================================
-- Flyway Database Migration: V6 Answer Authenticity & Plagiarism Checker Reports
-- =============================================================================

CREATE TABLE IF NOT EXISTS answer_authenticity_reports (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    interview_id BIGINT DEFAULT NULL,
    question_id BIGINT DEFAULT NULL,
    technology VARCHAR(80) DEFAULT NULL,
    question_text TEXT DEFAULT NULL,
    submitted_answer LONGTEXT NOT NULL,
    analysis_type VARCHAR(30) NOT NULL DEFAULT 'FULL',
    word_count INT NOT NULL DEFAULT 0,
    character_count INT NOT NULL DEFAULT 0,
    ai_likelihood INT DEFAULT NULL,
    human_likelihood INT DEFAULT NULL,
    confidence_level VARCHAR(30) DEFAULT NULL,
    similarity_score DOUBLE DEFAULT NULL,
    plagiarism_available BOOLEAN NOT NULL DEFAULT FALSE,
    plagiarism_status_message VARCHAR(255) DEFAULT NULL,
    matched_sources_json LONGTEXT DEFAULT NULL,
    report_payload_json LONGTEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_authenticity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_authenticity_interview FOREIGN KEY (interview_id) REFERENCES interviews(id) ON DELETE SET NULL,
    INDEX idx_authenticity_user_created (user_id, created_at),
    INDEX idx_authenticity_user_interview (user_id, interview_id)
);
