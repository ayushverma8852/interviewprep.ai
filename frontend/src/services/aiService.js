/**
 * AI Service for InterviewPrep AI
 * Backend-mediated AI service client.
 * Direct browser calls to third-party LLM endpoints are prohibited for credential security.
 */

import api from './api';

export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

export const AI_MODES = {
  LIVE_AI: 'live_ai',
  DETERMINISTIC: 'deterministic'
};

export function getSelectedAIModel() {
  const saved = localStorage.getItem('interviewprep_selected_model');
  if (
    !saved ||
    saved.startsWith('gemini-') ||
    saved === 'llama-3.3-70b-versatile' ||
    saved === 'llama-3.1-8b-instant'
  ) {
    return DEFAULT_GROQ_MODEL;
  }
  return saved;
}

export function setSelectedAIModel(modelName) {
  localStorage.setItem('interviewprep_selected_model', modelName);
}

export function getEvaluationMode() {
  return localStorage.getItem('interviewprep_eval_mode') || AI_MODES.LIVE_AI;
}

export function setEvaluationMode(mode) {
  localStorage.setItem('interviewprep_eval_mode', mode);
}

/**
 * Check backend and AI microservice health, configuration, and upstream provider connectivity via Spring Boot API.
 * Distinguishes READY, DEGRADED, and UNAVAILABLE states without assuming connectivity from key presence alone.
 */
export async function checkAiServiceStatus() {
  try {
    const response = await api.get('/api/health');
    const data = response.data;
    if (!data || data.status !== 'UP') {
      return {
        success: false,
        state: 'UNAVAILABLE',
        processStatus: 'DOWN',
        configured: false,
        reachable: false,
        connectivityChecked: false,
        error: 'Backend health check returned non-OK status.'
      };
    }

    const aiService = data.aiService;
    if (!aiService) {
      return {
        success: false,
        state: 'UNAVAILABLE',
        processStatus: 'DOWN',
        configured: false,
        reachable: false,
        connectivityChecked: false,
        error: 'Backend did not report AI microservice status.'
      };
    }

    const provider = aiService.provider || 'groq';
    const model = aiService.model || DEFAULT_GROQ_MODEL;
    const configured = Boolean(aiService.configured);
    const connectivityChecked = Boolean(aiService.connectivityChecked);
    const reachable = aiService.reachable === true || (provider === 'mock' && aiService.ready === true);
    const rawState = String(aiService.healthState || aiService.status || '').toUpperCase();
    const processStatus = aiService.processStatus || (rawState === 'DOWN' ? 'DOWN' : 'UP');

    let state = 'UNAVAILABLE';
    if (rawState === 'READY' && aiService.ready === true && reachable) {
      state = 'READY';
    } else if (rawState === 'DEGRADED' || (configured && (!aiService.ready || !reachable))) {
      state = 'DEGRADED';
    }

    if (state !== 'READY') {
      return {
        success: false,
        state,
        processStatus,
        configured,
        reachable: false,
        connectivityChecked,
        provider,
        model,
        error:
          aiService.configError ||
          (state === 'DEGRADED'
            ? `${provider} provider is configured, but live upstream connectivity could not be verified.`
            : 'AI service is unavailable or missing provider configuration.')
      };
    }

    return {
      success: true,
      state: 'READY',
      processStatus,
      configured: true,
      reachable: true,
      connectivityChecked,
      provider,
      model,
      message: `Connected to ${provider} (${model}) via Spring Boot & FastAPI.`
    };
  } catch (error) {
    return {
      success: false,
      state: 'UNAVAILABLE',
      processStatus: 'DOWN',
      configured: false,
      reachable: false,
      connectivityChecked: false,
      error: error.message || 'Cannot connect to backend server. Verify the Spring Boot backend is running.'
    };
  }
}

export async function testGeminiConnection() {
  return checkAiServiceStatus();
}
