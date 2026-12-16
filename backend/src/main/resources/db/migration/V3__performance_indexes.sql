-- =============================================================================
-- Flyway Database Migration: V3 Performance Indexes
-- =============================================================================

-- Speed up user interview history & status/date queries
CREATE INDEX idx_interviews_user_created ON interviews (user_id, created_at);
CREATE INDEX idx_interviews_user_status ON interviews (user_id, status);

-- Speed up ordered question lookup per interview
CREATE INDEX idx_questions_interview_order ON interview_questions (interview_id, question_order);

-- Support FK cascade deletes and answer-evaluation lookups
CREATE INDEX idx_evaluations_answer ON evaluations (answer_id);
