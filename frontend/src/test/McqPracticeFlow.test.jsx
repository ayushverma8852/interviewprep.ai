import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import McqPractice from '../pages/McqPractice';
import McqSession from '../pages/McqSession';
import McqResult from '../pages/McqResult';
import Resources from '../pages/Resources';
import mcqService from '../services/mcqService';
import * as InterviewContextModule from '../context/InterviewContext';
import { historyService } from '../services/historyService';
import * as aiServiceModule from '../services/aiService';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('MCQ Practice Mode Frontend Tests', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    vi.spyOn(aiServiceModule, 'checkAiServiceStatus').mockResolvedValue({
      success: true,
      provider: 'Groq',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('McqPractice configures subject/difficulty/count/timer and starts quiz attempt', async () => {
    vi.spyOn(mcqService, 'getAttempts').mockResolvedValue([]);
    const genSpy = vi.spyOn(mcqService, 'generateQuiz').mockResolvedValue({
      quizId: 42,
      subject: 'DSA',
      difficulty: 'Advanced',
      totalQuestions: 15,
    });
    const attemptSpy = vi.spyOn(mcqService, 'createAttempt').mockResolvedValue({
      attemptId: 101,
      quizId: 42,
      subject: 'DSA',
      difficulty: 'Advanced',
      status: 'IN_PROGRESS',
      questions: [],
    });

    render(
      <MemoryRouter>
        <McqPractice />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /DSA/i }));
    fireEvent.click(screen.getByRole('button', { name: /Advanced/i }));
    fireEvent.click(screen.getByRole('button', { name: '15' }));
    fireEvent.click(screen.getByRole('button', { name: /60s \/ question/i }));
    fireEvent.change(screen.getByLabelText(/Focused Topic/i), {
      target: { value: 'Dijkstra Algorithm' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Generate & Start MCQ Quiz/i }));

    await waitFor(() => {
      expect(genSpy).toHaveBeenCalledWith({
        subject: 'DSA',
        difficulty: 'Advanced',
        numberOfQuestions: 15,
        topic: 'Dijkstra Algorithm',
        timeLimitPerQuestionSeconds: 60,
      });
      expect(attemptSpy).toHaveBeenCalledWith(42);
      expect(mockNavigate).toHaveBeenCalledWith('/mcq-session/101', expect.any(Object));
    });
  });

  it('McqPractice shows explicit AI error banner on generation failure without fake questions', async () => {
    vi.spyOn(mcqService, 'getAttempts').mockResolvedValue([]);
    vi.spyOn(mcqService, 'generateQuiz').mockRejectedValue(
      new Error('Groq API rate limit exceeded. Wait 20s and retry.')
    );

    render(
      <MemoryRouter>
        <McqPractice />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Generate & Start MCQ Quiz/i }));

    expect(
      await screen.findByText(/Groq API rate limit exceeded\. Wait 20s and retry\./i)
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('McqSession renders single question, palette navigation, option selection, and submits cleanly', async () => {
    const attemptData = {
      attemptId: 205,
      quizId: 55,
      subject: 'Operating Systems',
      topic: 'Virtual Memory',
      difficulty: 'Intermediate',
      status: 'IN_PROGRESS',
      totalQuestions: 2,
      timeLimitPerQuestionSeconds: 0,
      questions: [
        {
          id: 501,
          questionOrder: 1,
          questionText: 'Which page replacement algorithm can suffer from Belady anomaly?',
          optionA: 'FIFO',
          optionB: 'LRU',
          optionC: 'Optimal',
          optionD: 'LFU with aging',
          topic: 'Virtual Memory',
          difficulty: 'Intermediate',
        },
        {
          id: 502,
          questionOrder: 2,
          questionText: 'What is thrashing in operating systems?',
          optionA: 'High CPU cache hit rate',
          optionB: 'Excessive paging reducing CPU utilization',
          optionC: 'Interrupt coalescing',
          optionD: 'Static linking overhead',
          topic: 'Virtual Memory',
          difficulty: 'Intermediate',
        },
      ],
    };

    vi.spyOn(mcqService, 'getAttemptById').mockResolvedValue(attemptData);
    const submitSpy = vi.spyOn(mcqService, 'submitAttempt').mockResolvedValue({
      attemptId: 205,
      status: 'COMPLETED',
    });

    render(
      <MemoryRouter initialEntries={['/mcq-session/205']}>
        <Routes>
          <Route path="/mcq-session/:attemptId" element={<McqSession />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/Which page replacement algorithm can suffer from Belady anomaly\?/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Explanation:/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /FIFO/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));

    expect(
      await screen.findByText(/What is thrashing in operating systems\?/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Review & Submit Quiz/i }));
    expect(screen.getByText(/Submit MCQ Quiz\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm & Submit/i }));

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith(205, {
        answers: [
          { questionId: 501, selectedOption: 'A' },
          { questionId: 502, selectedOption: null },
        ],
        timeTakenSeconds: expect.any(Number),
      });
      expect(mockNavigate).toHaveBeenCalledWith('/mcq-result/205', expect.any(Object));
    });
  });

  it('McqSession auto-submits when per-question timer expires on final question', async () => {
    vi.useFakeTimers();

    const timedAttempt = {
      attemptId: 301,
      quizId: 77,
      subject: 'Computer Networks',
      difficulty: 'Beginner',
      status: 'IN_PROGRESS',
      totalQuestions: 1,
      timeLimitPerQuestionSeconds: 2,
      questions: [
        {
          id: 701,
          questionOrder: 1,
          questionText: 'Which transport protocol guarantees ordered delivery?',
          optionA: 'UDP',
          optionB: 'TCP',
          optionC: 'ICMP',
          optionD: 'ARP',
          topic: 'TCP',
          difficulty: 'Beginner',
        },
      ],
    };

    vi.spyOn(mcqService, 'getAttemptById').mockResolvedValue(timedAttempt);
    const submitSpy = vi.spyOn(mcqService, 'submitAttempt').mockResolvedValue({
      attemptId: 301,
      status: 'COMPLETED',
    });

    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/mcq-session/301']}>
          <Routes>
            <Route path="/mcq-session/:attemptId" element={<McqSession />} />
          </Routes>
        </MemoryRouter>
      );
      await vi.advanceTimersByTimeAsync(0);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(submitSpy).toHaveBeenCalledTimes(1);
  });

  it('McqResult displays KPIs, topic breakdown, filters, and answer explanations', async () => {
    vi.spyOn(mcqService, 'getAttemptById').mockResolvedValue({
      attemptId: 404,
      quizId: 88,
      subject: 'DBMS',
      topic: 'Normalization',
      difficulty: 'Intermediate',
      status: 'COMPLETED',
      totalQuestions: 2,
      correctCount: 1,
      incorrectCount: 1,
      unattemptedCount: 0,
      score: 50,
      accuracy: 50,
      timeTakenSeconds: 45,
      timeLimitPerQuestionSeconds: 30,
      performanceSummary: 'Review BCNF decomposition rules.',
      topicBreakdown: [
        { topic: 'BCNF', totalQuestions: 1, correctCount: 1, accuracy: 100 },
        { topic: '3NF', totalQuestions: 1, correctCount: 0, accuracy: 0 },
      ],
      reviewQuestions: [
        {
          questionId: 1,
          questionOrder: 1,
          questionText: 'Every determinant in BCNF is a?',
          optionA: 'Candidate Key',
          optionB: 'Foreign Key',
          optionC: 'Superkey',
          optionD: 'Partial Key',
          correctOption: 'C',
          selectedOption: 'C',
          isCorrect: true,
          explanation: 'In BCNF, every non-trivial FD X->Y requires X to be a superkey.',
          topic: 'BCNF',
        },
        {
          questionId: 2,
          questionOrder: 2,
          questionText: '3NF eliminates which type of dependency?',
          optionA: 'Multivalued dependency',
          optionB: 'Transitive dependency',
          optionC: 'Join dependency',
          optionD: 'Functional dependency',
          correctOption: 'B',
          selectedOption: 'A',
          isCorrect: false,
          explanation: '3NF removes transitive dependencies on non-prime attributes.',
          topic: '3NF',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mcq-result/404']}>
        <Routes>
          <Route path="/mcq-result/:attemptId" element={<McqResult />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/DBMS MCQ Evaluation Report/i)).toBeInTheDocument();
    expect(screen.getByText(/Review BCNF decomposition rules\./i)).toBeInTheDocument();
    expect(screen.getByText(/3NF removes transitive dependencies on non-prime attributes\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Incorrect' }));
    expect(screen.queryByText(/Every determinant in BCNF is a\?/i)).not.toBeInTheDocument();
    expect(screen.getByText(/3NF eliminates which type of dependency\?/i)).toBeInTheDocument();
  });

  it('Resources page includes official Exception Handling guides and filters by search', async () => {
    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({ history: [] });
    vi.spyOn(historyService, 'getPerformanceAnalytics').mockResolvedValue({ weakTopics: [] });

    render(
      <MemoryRouter>
        <Resources />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Java Exception Handling, Checked Exceptions & Try-With-Resources/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Spring REST Exception Handling/i)
    ).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search study resources/i);
    fireEvent.change(searchInput, { target: { value: 'Exception Handling' } });

    expect(
      screen.getByText(/Python Errors & Exception Handling Tutorial/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/MySQL Optimization & Indexing Reference/i)
    ).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'JVM Memory & Garbage Collection' } });
    expect(
      screen.getByText(/JVM Memory & Garbage Collection Tuning Guide \(HotSpot\)/i)
    ).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'Multithreading & Concurrency' } });
    expect(
      screen.getByText(/Java Multithreading & Concurrency Tutorial/i)
    ).toBeInTheDocument();
  });
});
