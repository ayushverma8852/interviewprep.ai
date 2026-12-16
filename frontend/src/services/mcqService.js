import api from './api';

export const mcqService = {
  /**
   * Generate an AI-powered MCQ quiz (persisted on Spring Boot without exposing answer keys)
   */
  async generateQuiz({
    subject,
    difficulty,
    numberOfQuestions = 10,
    topic = '',
    timeLimitPerQuestionSeconds = 0,
  }) {
    const response = await api.post('/api/v1/mcq/generate', {
      subject,
      difficulty,
      numberOfQuestions,
      topic: topic?.trim() || null,
      timeLimitPerQuestionSeconds: Number(timeLimitPerQuestionSeconds) || 0,
    });
    return response.data;
  },

  /**
   * Start a new MCQ attempt for an existing quiz
   */
  async createAttempt(quizId) {
    const response = await api.post('/api/v1/mcq/attempts', { quizId });
    return response.data;
  },

  /**
   * List all MCQ quiz attempts for the authenticated user
   */
  async getAttempts() {
    const response = await api.get('/api/v1/mcq/attempts');
    return response.data;
  },

  /**
   * Get details for a specific MCQ attempt (sanitized if IN_PROGRESS, full review if COMPLETED)
   */
  async getAttemptById(attemptId) {
    const response = await api.get(`/api/v1/mcq/attempts/${attemptId}`);
    return response.data;
  },

  /**
   * Submit selected answers for server-side scoring and AI evaluation breakdown
   */
  async submitAttempt(attemptId, { answers, timeTakenSeconds }) {
    const response = await api.post(`/api/v1/mcq/attempts/${attemptId}/submit`, {
      answers,
      timeTakenSeconds: Math.max(0, Math.round(Number(timeTakenSeconds) || 0)),
    });
    return response.data;
  },

  /**
   * Delete an MCQ quiz attempt from user history
   */
  async deleteAttempt(attemptId) {
    const response = await api.delete(`/api/v1/mcq/attempts/${attemptId}`);
    return response.data;
  },

  /**
   * Fetch aggregated MCQ practice analytics and subject/topic breakdown
   */
  async getPerformance() {
    const response = await api.get('/api/v1/mcq/performance');
    return response.data;
  },
};

export default mcqService;
