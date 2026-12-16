import axios from 'axios';

// Single centralized backend base URL configured via Vite environment
const rawApiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim();
const API_BASE_URL = rawApiBaseUrl
  ? (/^https?:\/\//i.test(rawApiBaseUrl) ? rawApiBaseUrl : `https://${rawApiBaseUrl}`).replace(/\/+$/, '')
  : 'http://localhost:8080';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  withCredentials: false,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  }
});

/**
 * Public unauthenticated backend health check via GET /api/health.
 */
export async function checkBackendHealth() {
  const response = await api.get('/api/health', { timeout: 10000 });
  return response.data;
}

// Request Interceptor: Attach JWT Bearer token to outgoing requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token') || localStorage.getItem('interviewprep_jwt');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

function parseRetryAfterSeconds(headers, message) {
  const rawHeader = headers?.['retry-after'] ?? headers?.['Retry-After'];
  if (rawHeader !== undefined && rawHeader !== null) {
    const parsed = Number(rawHeader);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.ceil(parsed);
    }
  }
  if (typeof message === 'string') {
    const match = message.match(/wait about\s+(\d+)\s+second/i);
    if (match) {
      return Number(match[1]);
    }
  }
  return null;
}

function parseRateLimitScope(headers, message, retryAfterSeconds) {
  const rawScope = headers?.['x-ratelimit-scope'] ?? headers?.['X-RateLimit-Scope'];
  if (typeof rawScope === 'string' && rawScope.trim()) {
    return rawScope.trim().toLowerCase();
  }
  const msg = String(message || '').toLowerCase();
  if (msg.includes('daily') || msg.includes('quota reset') || (retryAfterSeconds && retryAfterSeconds >= 120)) {
    return 'daily_quota';
  }
  if (msg.includes('token-per-minute') || msg.includes('tpm')) {
    return 'tpm';
  }
  if (msg.includes('requests-per-minute') || msg.includes('rpm')) {
    return 'rpm';
  }
  return 'rate_limit';
}

function buildHttpError(status, data, headers) {
  const backendMsg =
    data?.message ||
    (Array.isArray(data?.details) && data.details[0]) ||
    data?.error;

  const retryAfterSeconds = status === 429 ? parseRetryAfterSeconds(headers, backendMsg) : null;
  const rateLimitScope = status === 429 ? parseRateLimitScope(headers, backendMsg, retryAfterSeconds) : null;

  let message = backendMsg;
  if (status === 429) {
    if (!message || /^too many requests$/i.test(String(message).trim())) {
      if (rateLimitScope === 'daily_quota') {
        message = retryAfterSeconds
          ? `Groq daily API quota reached. Please wait for the quota reset (about ${Math.ceil(retryAfterSeconds / 60)} minute(s)) before retrying.`
          : 'Groq daily API quota reached. Please wait for the quota reset before retrying.';
      } else {
        message = retryAfterSeconds
          ? `Groq AI rate limit reached. Please retry shortly (suggested wait: ${retryAfterSeconds} seconds).`
          : 'Groq AI rate limit reached. Please wait a moment and retry shortly.';
      }
    }
  } else if (!message) {
    if (status === 401) message = 'Unauthorized (HTTP 401). Please sign in again.';
    else if (status === 403) message = 'Access denied (HTTP 403). You do not have permission to perform this action.';
    else if (status === 404) message = 'Requested API endpoint or resource was not found (HTTP 404).';
    else if (status >= 500) message = `Backend server error (HTTP ${status}). Check the Spring Boot server logs.`;
    else message = `Request failed with HTTP ${status}.`;
  }

  const err = new Error(message);
  err.status = status;
  err.data = data;
  if (status === 429) {
    err.code = 'ERR_RATE_LIMIT';
    err.isRateLimit = true;
    err.rateLimitScope = rateLimitScope;
    err.requiresQuotaReset = rateLimitScope === 'daily_quota';
    if (retryAfterSeconds) {
      err.retryAfterSeconds = retryAfterSeconds;
    }
  }
  return err;
}

// Response Interceptor: Distinguish HTTP errors, timeouts, CORS blocks, and connection refused
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response) {
      const { status, data, headers } = error.response;
      const requestUrl = error.config?.url || '';
      const isAuthCredentialCall =
        requestUrl.includes('/api/auth/login') || requestUrl.includes('/api/auth/register');

      // Only treat 401 as expired session on authenticated endpoints (never on failed login/register)
      if (status === 401 && !isAuthCredentialCall) {
        console.warn('[API] 401 Unauthorized received. Clearing stored auth session.');
        localStorage.removeItem('token');
        localStorage.removeItem('interviewprep_jwt');
        localStorage.removeItem('interviewprep_user');
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
      }

      return Promise.reject(buildHttpError(status, data, headers));
    }

    if (error.code === 'ECONNABORTED') {
      const err = new Error(`Request to backend (${API_BASE_URL}) timed out.`);
      err.code = error.code;
      return Promise.reject(err);
    }

    if (error.request) {
      const isBrowser = typeof window !== 'undefined' && typeof fetch === 'function';
      const isLocalFrontend =
        typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
      const pointsToLocalBackend = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(API_BASE_URL);
      const requestUrl = error.config?.url || '';

      if (isBrowser && !requestUrl.includes('/api/health')) {
        try {
          // Opaque no-cors probe distinguishes a reachable backend blocked by CORS from connection refused
          await fetch(`${API_BASE_URL}/api/health`, { mode: 'no-cors', cache: 'no-store' });
          const corsErr = new Error(
            `Request to ${API_BASE_URL} was blocked by CORS for origin ${window.location.origin}. Add ${window.location.origin} to backend CORS_ALLOWED_ORIGINS.`
          );
          corsErr.code = 'ERR_CORS';
          return Promise.reject(corsErr);
        } catch {
          // Server is unreachable / connection refused
        }
      }

      const message =
        !isLocalFrontend && pointsToLocalBackend
          ? `Connection refused: backend (${API_BASE_URL}) is not reachable from ${window.location.origin}. Configure VITE_API_BASE_URL to your deployed backend URL.`
          : `Connection refused: backend server is not reachable at ${API_BASE_URL}. Start Spring Boot on port 8080 and verify firewall/port settings.`;
      const netErr = new Error(message);
      netErr.code = error.code || 'ERR_CONNECTION_REFUSED';
      return Promise.reject(netErr);
    }

    return Promise.reject(new Error(error.message || 'An unexpected network error occurred.'));
  }
);

export default api;
export { API_BASE_URL };
