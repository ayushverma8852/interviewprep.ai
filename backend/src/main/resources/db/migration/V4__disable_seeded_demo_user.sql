-- =============================================================================
-- Flyway Database Migration: V4 Disable Seeded Demo Account in Production
-- =============================================================================

ALTER TABLE users
    ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- Neutralize only the publicly documented V1 demo seed without deleting any real users
UPDATE users
SET enabled = FALSE,
    password = '$2a$10$DISABLED.DEMO.ACCOUNT.IN.PRODUCTION.ONLY.NO.LOGIN.KEY'
WHERE username = 'demouser'
  AND email = 'demo@interviewprep.ai'
  AND password = '$2a$10$7rKkUjS3x290c0fScmr6r.ZomI8ZqHkJxkWu7Q1Xvhg0Bfv88e2w2';
