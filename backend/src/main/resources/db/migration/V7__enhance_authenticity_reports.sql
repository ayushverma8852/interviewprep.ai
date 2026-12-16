-- =============================================================================
-- Flyway Database Migration: V7 Authenticity Report Deduplication & Indexing
-- =============================================================================

ALTER TABLE answer_authenticity_reports
    ADD COLUMN answer_hash VARCHAR(64) DEFAULT NULL;

CREATE INDEX idx_authenticity_dedup
    ON answer_authenticity_reports (user_id, interview_id, question_id, answer_hash);
