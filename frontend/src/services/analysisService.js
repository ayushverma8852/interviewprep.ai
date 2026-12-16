import api from './api';

export const analysisService = {
  /**
   * Run AI-writing pattern estimation on submitted text
   */
  async analyzeAiContent({
    text,
    questionText = null,
    technology = null,
    interviewId = null,
    questionId = null,
    saveToHistory = true,
  }) {
    const response = await api.post('/api/v1/analysis/ai-content', {
      text,
      questionText: questionText?.trim() || null,
      technology: technology?.trim() || null,
      interviewId,
      questionId,
      saveToHistory,
    });
    return response.data;
  },

  /**
   * Run external search/plagiarism similarity check (when configured on backend)
   */
  async analyzePlagiarism({
    text,
    questionText = null,
    technology = null,
    interviewId = null,
    questionId = null,
    saveToHistory = true,
  }) {
    const response = await api.post('/api/v1/analysis/plagiarism', {
      text,
      questionText: questionText?.trim() || null,
      technology: technology?.trim() || null,
      interviewId,
      questionId,
      saveToHistory,
    });
    return response.data;
  },

  /**
   * Run full answer authenticity analysis: AI pattern estimate, plagiarism similarity, and quality rubric
   */
  async analyzeFull({
    text,
    questionText = null,
    technology = null,
    interviewId = null,
    questionId = null,
    saveToHistory = true,
  }) {
    const response = await api.post('/api/v1/analysis/full', {
      text,
      questionText: questionText?.trim() || null,
      technology: technology?.trim() || null,
      interviewId,
      questionId,
      saveToHistory,
    });
    return response.data;
  },

  /**
   * Fetch user's saved analysis history
   */
  async getHistory() {
    const response = await api.get('/api/v1/analysis/history');
    return response.data;
  },

  /**
   * Fetch a single saved authenticity analysis report by ID
   */
  async getReportById(reportId) {
    const response = await api.get(`/api/v1/analysis/${reportId}`);
    return response.data;
  },

  /**
   * Delete an authenticity analysis report owned by current user
   */
  async deleteReport(reportId) {
    const response = await api.delete(`/api/v1/analysis/${reportId}`);
    return response.data;
  },
};

export default analysisService;
