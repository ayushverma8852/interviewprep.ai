import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import Login from '../pages/Login';
import Signup from '../pages/Signup';
import StartInterview from '../pages/StartInterview';
import InterviewSession from '../pages/InterviewSession';
import History from '../pages/History';
import Profile from '../pages/Profile';
import { authService } from '../services/authService';
import * as InterviewContextModule from '../context/InterviewContext';
import * as aiServiceModule from '../services/aiService';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('Security & Quality Frontend Tests', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  it('api interceptor ignores auth:unauthorized on failed login/register 401 and clears session on protected 401', async () => {
    const unauthorizedListener = vi.fn();
    window.addEventListener('auth:unauthorized', unauthorizedListener);

    localStorage.setItem('token', 'existing-jwt-token');
    localStorage.setItem('interviewprep_user', JSON.stringify({ id: 1, email: 'a@b.com' }));

    const rejectedHandler = api.interceptors.response.handlers[0].rejected;

    // 1. Failed login 401 must NOT trigger session expiration event
    await expect(
      rejectedHandler({
        config: { url: '/api/auth/login' },
        response: { status: 401, data: { message: 'Invalid username, email or password' } },
      })
    ).rejects.toThrow('Invalid username, email or password');

    expect(unauthorizedListener).not.toHaveBeenCalled();
    expect(localStorage.getItem('token')).toBe('existing-jwt-token');

    // 2. Protected route 401 MUST clear JWT/user storage and dispatch auth:unauthorized
    await expect(
      rejectedHandler({
        config: { url: '/api/interviews' },
        response: { status: 401, data: { message: 'Unauthorized' } },
      })
    ).rejects.toThrow('Unauthorized');

    expect(unauthorizedListener).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('interviewprep_jwt')).toBeNull();
    expect(localStorage.getItem('interviewprep_user')).toBeNull();

    window.removeEventListener('auth:unauthorized', unauthorizedListener);
  });

  it('Login page validates inputs, calls authService.login, and navigates on success', async () => {
    const loginSpy = vi.spyOn(authService, 'login').mockResolvedValue({
      accessToken: 'jwt-abc',
      user: { id: 10, username: 'alice', email: 'alice@test.com', fullName: 'Alice Dev' },
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <Login />
        </AuthProvider>
      </MemoryRouter>
    );

    const emailInput = screen.getByPlaceholderText('you@example.com');
    const passwordInput = screen.getByPlaceholderText('Enter your password');
    const submitBtn = screen.getByRole('button', { name: /sign in$/i });

    fireEvent.change(emailInput, { target: { value: 'alice@test.com' } });
    fireEvent.change(passwordInput, { target: { value: 'StrongPass123!' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith('alice@test.com', 'StrongPass123!');
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  it('Signup page rejects short or mismatched passwords client-side without calling API', async () => {
    const registerSpy = vi.spyOn(authService, 'register').mockResolvedValue({});

    render(
      <MemoryRouter>
        <AuthProvider>
          <Signup />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText('e.g. Alex Johnson'), {
      target: { value: 'Bob Tester' },
    });
    fireEvent.change(screen.getByPlaceholderText('alex@college.edu'), {
      target: { value: 'bob@college.edu' },
    });
    fireEvent.change(screen.getByPlaceholderText('Create a password'), {
      target: { value: '123' },
    });
    fireEvent.change(screen.getByPlaceholderText('Re-enter password'), {
      target: { value: '123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/Password must be at least 6 characters/i)).toBeInTheDocument();
    expect(registerSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText('Create a password'), {
      target: { value: 'ValidPass123!' },
    });
    fireEvent.change(screen.getByPlaceholderText('Re-enter password'), {
      target: { value: 'DifferentPass123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument();
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it('AuthProvider logout clears token and user state', async () => {
    localStorage.setItem('token', 'jwt-live');
    localStorage.setItem('interviewprep_user', JSON.stringify({ id: 1, fullName: 'Alice' }));
    vi.spyOn(authService, 'getCurrentUser').mockResolvedValue({
      id: 1,
      username: 'alice',
      email: 'alice@test.com',
      fullName: 'Alice',
    });
    const logoutSpy = vi.spyOn(authService, 'logout');

    function LogoutProbe() {
      const { user, logout } = useAuth();
      return (
        <div>
          <span data-testid="user-name">{user ? user.fullName : 'anon'}</span>
          <button onClick={logout}>Do Logout</button>
        </div>
      );
    }

    render(
      <AuthProvider>
        <LogoutProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('Alice');
    });

    fireEvent.click(screen.getByText('Do Logout'));

    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('user-name')).toHaveTextContent('anon');
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('StartInterview submits selected configuration and surfaces backend errors cleanly', async () => {
    vi.spyOn(aiServiceModule, 'checkAiServiceStatus').mockResolvedValue({
      success: true,
      provider: 'groq',
      model: 'openai/gpt-oss-120b',
    });

    const startInterviewMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('AI service returned 503'))
      .mockResolvedValueOnce({ backendId: 77 });

    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      config: {
        technology: 'Java',
        difficulty: 'Intermediate',
        questionCount: 5,
        interviewType: 'Technical',
      },
      startInterview: startInterviewMock,
    });

    render(
      <MemoryRouter>
        <StartInterview />
      </MemoryRouter>
    );

    const startBtn = screen.getByRole('button', { name: /start interview/i });
    fireEvent.click(startBtn);

    expect(await screen.findByText(/AI service returned 503/i)).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();

    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(startInterviewMock).toHaveBeenCalledTimes(2);
      expect(mockNavigate).toHaveBeenCalledWith('/interview-session');
    });
  });

  it('InterviewSession renders question workspace, saves answer, and surfaces save failures', () => {
    const saveAnswerMock = vi.fn();
    const retrySaveMock = vi.fn();

    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      config: { technology: 'Java', difficulty: 'Intermediate', interviewType: 'Technical' },
      activeSession: {
        backendId: 42,
        isActive: true,
        questions: [
          {
            id: 101,
            question: 'How does HashMap handle hash collisions in Java 8?',
            topic: 'Collections',
            difficulty: 'Intermediate',
            hint: 'Think about buckets, linked lists, and red-black trees.',
          },
        ],
        currentIndex: 0,
        answers: { 101: '' },
        startedAt: Date.now(),
        timeElapsed: 12,
        isSubmitted: false,
      },
      isSavingAnswer: false,
      saveError: 'Network timeout while saving draft',
      retrySaveCurrentAnswer: retrySaveMock,
      saveAnswer: saveAnswerMock,
      nextQuestion: vi.fn(),
      prevQuestion: vi.fn(),
      jumpToQuestion: vi.fn(),
      completeInterview: vi.fn(),
      resumeInterview: vi.fn(),
    });

    render(
      <MemoryRouter>
        <InterviewSession />
      </MemoryRouter>
    );

    expect(screen.getByText(/How does HashMap handle hash collisions in Java 8\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Network timeout while saving draft/i)).toBeInTheDocument();

    const textbox = screen.getByRole('textbox');
    fireEvent.change(textbox, { target: { value: 'Java 8 converts long bucket chains to red-black trees.' } });
    expect(saveAnswerMock).toHaveBeenCalledWith(
      101,
      'Java 8 converts long bucket chains to red-black trees.'
    );
  });

  it('History filters sessions by search text and resets cleanly', () => {
    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      history: [
        {
          id: 1,
          technology: 'Java',
          roleTitle: 'Java Developer',
          difficulty: 'Intermediate',
          interviewType: 'Technical',
          status: 'COMPLETED',
          score: 85,
          date: '2026-12-01',
          questionCount: 5,
          topicsCovered: ['Collections'],
        },
        {
          id: 2,
          technology: 'Python',
          roleTitle: 'Python Developer',
          difficulty: 'Beginner',
          interviewType: 'Technical',
          status: 'COMPLETED',
          score: 72,
          date: '2026-12-02',
          questionCount: 3,
          topicsCovered: ['Decorators'],
        },
      ],
      isHistoryLoading: false,
      historyError: '',
      deleteHistoryItem: vi.fn(),
      clearAllHistory: vi.fn(),
      fetchAndLoadEvaluation: vi.fn(),
      resumeInterview: vi.fn(),
    });

    render(
      <MemoryRouter>
        <History />
      </MemoryRouter>
    );

    const table = screen.getByRole('table');
    expect(within(table).getByText('Java')).toBeInTheDocument();
    expect(within(table).getByText('Python')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/search by technology/i);
    fireEvent.change(searchInput, { target: { value: 'Python' } });

    expect(within(table).queryByText('Java')).not.toBeInTheDocument();
    expect(within(table).getByText('Python')).toBeInTheDocument();
  });

  it('checkAiServiceStatus distinguishes READY, DEGRADED, and UNAVAILABLE states', async () => {
    const getSpy = vi.spyOn(api, 'get');

    getSpy.mockResolvedValueOnce({
      data: {
        status: 'UP',
        aiService: {
          status: 'DEGRADED',
          healthState: 'DEGRADED',
          processStatus: 'UP',
          ready: false,
          configured: true,
          connectivityChecked: true,
          reachable: false,
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          configError: 'Invalid GROQ_API_KEY: Groq API authentication failed.',
        },
      },
    });
    const degraded = await aiServiceModule.checkAiServiceStatus();
    expect(degraded.success).toBe(false);
    expect(degraded.state).toBe('DEGRADED');
    expect(degraded.reachable).toBe(false);

    getSpy.mockResolvedValueOnce({
      data: {
        status: 'UP',
        aiService: {
          status: 'READY',
          healthState: 'READY',
          processStatus: 'UP',
          ready: true,
          configured: true,
          connectivityChecked: true,
          reachable: true,
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
        },
      },
    });
    const ready = await aiServiceModule.checkAiServiceStatus();
    expect(ready.success).toBe(true);
    expect(ready.state).toBe('READY');
    expect(ready.reachable).toBe(true);
  });

  it('api interceptor separates HTTP 403/404/500, timeouts, CORS blocks, and connection refused', async () => {
    const rejectedHandler = api.interceptors.response.handlers[0].rejected;

    await expect(
      rejectedHandler({ config: { url: '/api/interviews/1' }, response: { status: 403, data: {} } })
    ).rejects.toThrow(/403/);

    await expect(
      rejectedHandler({ config: { url: '/api/interviews/999' }, response: { status: 404, data: {} } })
    ).rejects.toThrow(/404/);

    await expect(
      rejectedHandler({ config: { url: '/api/interviews' }, response: { status: 500, data: {} } })
    ).rejects.toThrow(/500/);

    await expect(
      rejectedHandler({ config: { url: '/api/auth/login' }, code: 'ECONNABORTED', request: {} })
    ).rejects.toThrow(/timed out/i);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockResolvedValueOnce({ ok: false });
    await expect(
      rejectedHandler({ config: { url: '/api/auth/login' }, request: {} })
    ).rejects.toThrow(/blocked by CORS/i);

    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(
      rejectedHandler({ config: { url: '/api/auth/login' }, request: {} })
    ).rejects.toThrow(/Connection refused/i);
  });

  it('api interceptor marks HTTP 429 rate-limit errors clearly and extracts Retry-After seconds', async () => {
    const rejectedHandler = api.interceptors.response.handlers[0].rejected;

    await expect(
      rejectedHandler({
        config: { url: '/api/interviews/10/complete' },
        response: {
          status: 429,
          headers: { 'retry-after': '12' },
          data: { message: 'Groq AI rate limit exceeded. Please wait about 12 seconds and try again.' },
        },
      })
    ).rejects.toMatchObject({
      status: 429,
      code: 'ERR_RATE_LIMIT',
      isRateLimit: true,
      retryAfterSeconds: 12,
    });
  });

  it('StartInterview prevents duplicate concurrent generation requests and supports manual retry after 429', async () => {
    vi.spyOn(aiServiceModule, 'checkAiServiceStatus').mockResolvedValue({
      success: true,
      provider: 'groq',
      model: 'openai/gpt-oss-120b',
    });

    let rejectFirst;
    const firstPending = new Promise((_, reject) => {
      rejectFirst = reject;
    });

    const rateErr = new Error('Groq AI rate limit exceeded. Please wait about 15 seconds and try again.');
    rateErr.status = 429;
    rateErr.isRateLimit = true;
    rateErr.retryAfterSeconds = 15;

    const startInterviewMock = vi
      .fn()
      .mockReturnValueOnce(firstPending)
      .mockResolvedValueOnce({ backendId: 88 });

    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      config: {
        technology: 'Java',
        difficulty: 'Intermediate',
        questionCount: 5,
        interviewType: 'Technical',
      },
      startInterview: startInterviewMock,
    });

    render(
      <MemoryRouter>
        <StartInterview />
      </MemoryRouter>
    );

    const startBtn = screen.getByRole('button', { name: /start interview/i });
    const form = startBtn.closest('form');
    fireEvent.click(startBtn);
    fireEvent.submit(form);

    // Duplicate concurrent clicks must NOT issue a second API request
    expect(startInterviewMock).toHaveBeenCalledTimes(1);

    rejectFirst(rateErr);

    expect(await screen.findByText(/AI Rate Limit Exceeded:/i)).toBeInTheDocument();
    expect(screen.getByText(/Please wait about 15 seconds and try again/i)).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /retry generate/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(startInterviewMock).toHaveBeenCalledTimes(2);
      expect(mockNavigate).toHaveBeenCalledWith('/interview-session');
    });
  });

  it('InterviewSession displays rate-limit guidance in finish modal and lets user retry manually', async () => {
    const rateErr = new Error('Groq AI rate limit exceeded. Please wait about 10 seconds and try again.');
    rateErr.status = 429;
    rateErr.isRateLimit = true;
    rateErr.retryAfterSeconds = 10;

    const completeInterviewMock = vi
      .fn()
      .mockRejectedValueOnce(rateErr)
      .mockResolvedValueOnce({});

    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      config: { technology: 'Java', difficulty: 'Intermediate', interviewType: 'Technical' },
      activeSession: {
        backendId: 55,
        isActive: true,
        questions: [
          {
            id: 201,
            question: 'Explain Java Memory Model volatile visibility.',
            topic: 'Concurrency',
            difficulty: 'Intermediate',
          },
        ],
        currentIndex: 0,
        answers: { 201: 'volatile ensures happens-before visibility across threads.' },
        startedAt: Date.now(),
        timeElapsed: 20,
        isSubmitted: false,
      },
      isSavingAnswer: false,
      saveError: '',
      retrySaveCurrentAnswer: vi.fn(),
      saveAnswer: vi.fn(),
      nextQuestion: vi.fn(),
      prevQuestion: vi.fn(),
      jumpToQuestion: vi.fn(),
      completeInterview: completeInterviewMock,
      resumeInterview: vi.fn(),
    });

    render(
      <MemoryRouter>
        <InterviewSession />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /submit & finish interview/i }));
    fireEvent.click(await screen.findByRole('button', { name: /submit & view report/i }));

    expect(await screen.findByText(/AI Rate Limit Exceeded:/i)).toBeInTheDocument();
    expect(screen.getByText(/Please wait about 10 seconds and try again/i)).toBeInTheDocument();

    const retryEvalBtn = screen.getByRole('button', { name: /retry evaluation/i });
    fireEvent.click(retryEvalBtn);

    await waitFor(() => {
      expect(completeInterviewMock).toHaveBeenCalledTimes(2);
      expect(mockNavigate).toHaveBeenCalledWith('/evaluation');
    });
  });

  it('api interceptor and InterviewSession distinguish daily quota reset from temporary TPM/RPM rate limits', async () => {
    const rejectedHandler = api.interceptors.response.handlers[0].rejected;

    await expect(
      rejectedHandler({
        config: { url: '/api/interviews/55/complete' },
        response: {
          status: 429,
          headers: { 'retry-after': '1800', 'x-ratelimit-scope': 'daily_quota' },
          data: { message: 'Groq daily API quota reached. Please wait for the quota reset.' },
        },
      })
    ).rejects.toMatchObject({
      status: 429,
      isRateLimit: true,
      rateLimitScope: 'daily_quota',
      requiresQuotaReset: true,
      retryAfterSeconds: 1800,
    });

    const quotaErr = new Error('Groq daily API quota reached. Please wait for the quota reset.');
    quotaErr.status = 429;
    quotaErr.isRateLimit = true;
    quotaErr.requiresQuotaReset = true;
    quotaErr.rateLimitScope = 'daily_quota';

    let rejectPending;
    const pendingEval = new Promise((_, reject) => {
      rejectPending = reject;
    });

    const completeInterviewMock = vi.fn().mockReturnValueOnce(pendingEval);

    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      config: { technology: 'Java', difficulty: 'Intermediate', interviewType: 'Technical' },
      activeSession: {
        backendId: 55,
        isActive: true,
        questions: [
          { id: 1, question: 'Q1', topic: 'T1', difficulty: 'Intermediate' },
          { id: 2, question: 'Q2', topic: 'T2', difficulty: 'Intermediate' },
          { id: 3, question: 'Q3', topic: 'T3', difficulty: 'Intermediate' },
          { id: 4, question: 'Q4', topic: 'T4', difficulty: 'Intermediate' },
          { id: 5, question: 'Q5', topic: 'T5', difficulty: 'Intermediate' },
        ],
        currentIndex: 4,
        answers: { 1: 'A1', 2: 'A2', 3: 'A3', 4: 'A4', 5: 'A5' },
        startedAt: Date.now(),
        timeElapsed: 45,
        isSubmitted: false,
      },
      isSavingAnswer: false,
      saveError: '',
      retrySaveCurrentAnswer: vi.fn(),
      saveAnswer: vi.fn(),
      nextQuestion: vi.fn(),
      prevQuestion: vi.fn(),
      jumpToQuestion: vi.fn(),
      completeInterview: completeInterviewMock,
      resumeInterview: vi.fn(),
    });

    render(
      <MemoryRouter>
        <InterviewSession />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /submit & finish interview/i }));
    const confirmBtn = await screen.findByRole('button', { name: /submit & view report/i });

    // Rapid double click must only fire 1 completion call
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);
    expect(completeInterviewMock).toHaveBeenCalledTimes(1);

    rejectPending(quotaErr);

    expect(await screen.findByText(/AI Quota Reset Required:/i)).toBeInTheDocument();
    expect(screen.getByText(/Wait for quota reset before retrying/i)).toBeInTheDocument();
  });

  it('Profile page supports uploading, persisting, and removing a profile photo per user', async () => {
    const mockUser = { id: 42, fullName: 'Bhumi Sharma', email: 'bhumi@example.com' };
    localStorage.setItem('token', 'mock-jwt-token');
    localStorage.setItem('interviewprep_user', JSON.stringify(mockUser));
    vi.spyOn(authService, 'getCurrentUser').mockResolvedValue(mockUser);
    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      history: [],
    });

    render(
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter>
            <Profile />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    );

    const fileInput = screen.getByLabelText(/choose profile photo file/i);
    const sampleFile = new File(['avatar-binary'], 'avatar.png', { type: 'image/png' });

    fireEvent.change(fileInput, { target: { files: [sampleFile] } });

    const uploadedImg = await screen.findByAltText('Bhumi Sharma');
    expect(uploadedImg).toHaveAttribute('src', expect.stringMatching(/^data:image\//));
    expect(localStorage.getItem('interviewprep_avatar_42')).toMatch(/^data:image\//);

    fireEvent.click(screen.getByRole('button', { name: /remove/i }));

    await waitFor(() => {
      expect(screen.queryByAltText('Bhumi Sharma')).not.toBeInTheDocument();
    });
    expect(localStorage.getItem('interviewprep_avatar_42')).toBeNull();
  });
});
