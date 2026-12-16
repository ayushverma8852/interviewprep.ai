import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Evaluation from '../pages/Evaluation';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import * as InterviewContextModule from '../context/InterviewContext';
import analysisService from '../services/analysisService';

describe('Integrated Interview Answer Authenticity & Plagiarism Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderEvaluationWithReviews = (questionReviews, overallScore = 88) => {
    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      latestEvaluation: {
        id: 50,
        backendInterviewId: 50,
        technology: 'Java',
        difficulty: 'Intermediate',
        interviewType: 'Technical',
        overallScore,
        grade: 'Strong Hire',
        detailedMetrics: [],
        questionReviews,
      },
      fetchAndLoadEvaluation: vi.fn(),
    });

    return render(
      <MemoryRouter>
        <ThemeProvider>
          <ToastProvider>
            <Evaluation />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
  };

  it('displays Section 1 Technical Evaluation and auto-attached Section 2 AI & Originality Analysis for independent & AI-style answers without penalizing score', () => {
    renderEvaluationWithReviews(
      [
        {
          questionId: 101,
          questionNumber: 1,
          topic: 'Spring Boot',
          difficulty: 'Intermediate',
          questionText: 'How did you debug connection pool starvation?',
          candidateAnswer:
            "In my team's checkout service I raised HikariCP maximumPoolSize and enabled leakDetectionThreshold after profiling thread dumps.",
          score: 90,
          correctnessScore: 90,
          relevanceScore: 92,
          completenessScore: 88,
          feedback: 'Concrete production debugging example.',
          authenticityAnalysis: {
            aiContent: {
              insufficientEvidence: false,
              estimatedAiPatternScore: 18,
              estimatedAiLikelihood: 18,
              estimatedHumanWriting: 82,
              confidenceLevel: 'Low',
              repetitiveStructuresDetected: false,
              genericFormalExpressionsDetected: false,
              uniformSentenceStructureDetected: false,
              interpretation: 'Reflects personal technical phrasing.',
              methodologyNote: 'Computed via deterministic stylometry.',
              disclaimer: 'AI detection is probabilistic and never 100% certain.',
            },
            plagiarism: {
              available: false,
              statusMessage: 'Online plagiarism verification unavailable.',
            },
            originality: {
              verifiedOnlineCheck: false,
              estimatedOriginalityPercentage: null,
              potentiallyOriginalPassages: ["In my team's checkout service I raised HikariCP..."],
              assessmentSummary: 'Online plagiarism verification unavailable.',
              limitations: 'Never calculated as 100 minus AI likelihood.',
            },
            writingPatterns: {
              sentenceStructure: '1 sentence with personal context.',
              vocabularyPatterns: 'Specific runtime terminology.',
              repetition: 'Minimal repetition.',
              genericExplanations: 'Direct phrasing.',
              naturalLanguageVariation: 'Natural technical register.',
              personalExamplesAndReasoning: 'Includes 1 first-person cue.',
              patterns: [],
            },
          },
        },
        {
          questionId: 102,
          questionNumber: 2,
          topic: 'Concurrency',
          difficulty: 'Intermediate',
          questionText: 'Explain ConcurrentHashMap synchronization.',
          candidateAnswer:
            'In conclusion, ConcurrentHashMap plays a crucial role in scalable systems. Furthermore, it utilizes segment locking seamlessly.',
          score: 86,
          correctnessScore: 86,
          relevanceScore: 85,
          completenessScore: 86,
          feedback: 'Accurate overview.',
          authenticityAnalysis: {
            aiContent: {
              estimatedAiLikelihood: 78,
              estimatedHumanWriting: 22,
              confidenceLevel: 'Low',
              repetitiveStructuresDetected: false,
              genericFormalExpressionsDetected: true,
              uniformSentenceStructureDetected: true,
              interpretation:
                'The answer contains some patterns commonly associated with AI-generated writing. This does not prove that AI was used.',
              disclaimer: 'Human-written technical answers can be falsely flagged.',
            },
            plagiarism: {
              available: false,
              statusMessage: 'Online plagiarism verification unavailable.',
            },
            originality: {
              verifiedOnlineCheck: false,
              estimatedOriginalityPercentage: null,
              potentiallyOriginalPassages: [],
              assessmentSummary: 'Online plagiarism verification unavailable.',
              limitations: 'Not 100 - AI likelihood.',
            },
            writingPatterns: {
              sentenceStructure: 'Uniform length.',
              vocabularyPatterns: 'Formal transitions.',
              repetition: 'Moderate.',
              genericExplanations: 'Detected 3 formal connector phrases.',
              naturalLanguageVariation: 'Formal register.',
              personalExamplesAndReasoning: 'Limited personal cues.',
              patterns: [],
            },
          },
        },
      ],
      88
    );

    expect(screen.getByText(/Section 1: Technical Answer Evaluation/i)).toBeInTheDocument();
    // Question 1 starts expanded; click Expand All to inspect Question 2's AI & Originality Analysis too
    fireEvent.click(screen.getByRole('button', { name: /Expand All/i }));
    expect(screen.getAllByText(/AI & Originality Analysis/i).length).toBeGreaterThanOrEqual(2);
    // Technical interview score (88) must never be reduced by high AI estimate
    expect(screen.getByText('88')).toBeInTheDocument();
    expect(screen.getAllByText(/Estimated AI-Writing Pattern Score/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/AI-Writing Pattern: 78%/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Online plagiarism verification unavailable\./i).length).toBeGreaterThanOrEqual(1);
  });

  it('highlights mixed copied and unmatched passages with verified source URLs when plagiarism check succeeds', () => {
    renderEvaluationWithReviews([
      {
        questionId: 201,
        questionNumber: 1,
        topic: 'Spring Boot',
        difficulty: 'Intermediate',
        questionText: 'Explain Spring Boot auto-configuration.',
        candidateAnswer:
          'Spring Boot auto-configuration attempts to automatically configure your Spring application based on dependencies. In my service I exclude DataSourceAutoConfiguration for lightweight tests.',
        score: 84,
        correctnessScore: 85,
        relevanceScore: 85,
        completenessScore: 82,
        feedback: 'Good explanation.',
        authenticityAnalysis: {
          aiContent: {
            estimatedAiLikelihood: 35,
            estimatedHumanWriting: 65,
            confidenceLevel: 'Low',
            interpretation: 'Mixed personal and reference phrasing.',
            disclaimer: 'Estimate only.',
          },
          plagiarism: {
            available: true,
            statusMessage: 'Verified 2 passage(s) via serper. Found 1 exact and 0 approximate match(es).',
            similarityPercentage: 47.5,
            exactMatchCount: 1,
            approximateMatchCount: 0,
            matchedPassages: [
              {
                passage:
                  'Spring Boot auto-configuration attempts to automatically configure your Spring application based on dependencies.',
                matchType: 'EXACT',
                similarityScore: 95,
                sourceUrl: 'https://docs.spring.io/spring-boot/reference/',
                sourceTitle: 'Spring Boot Docs',
              },
            ],
            unmatchedPassages: [
              'In my service I exclude DataSourceAutoConfiguration for lightweight tests.',
            ],
            sources: [
              {
                title: 'Spring Boot Docs',
                url: 'https://docs.spring.io/spring-boot/reference/',
                similarityScore: 95,
                matchType: 'EXACT',
              },
            ],
          },
          originality: {
            verifiedOnlineCheck: true,
            estimatedOriginalityPercentage: 52.5,
            potentiallyOriginalPassages: [
              'In my service I exclude DataSourceAutoConfiguration for lightweight tests.',
            ],
            assessmentSummary: 'Found 1 unmatched passage and 1 matching web passage.',
            limitations: 'Covers indexed public web snippets only.',
          },
        },
      },
    ]);

    expect(screen.getByText(/Exact Matches: 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Unmatched Passages: 1/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Spring Boot Docs/i })).toHaveAttribute(
      'href',
      'https://docs.spring.io/spring-boot/reference/'
    );
    expect(screen.getByText(/Est\. Originality: 52\.5%/i)).toBeInTheDocument();
  });

  it('handles missing or failed authenticity analysis gracefully on submitted and empty answers', async () => {
    vi.spyOn(analysisService, 'analyzeFull').mockRejectedValue(
      new Error('AI authenticity provider unavailable')
    );

    renderEvaluationWithReviews([
      {
        questionId: 301,
        questionNumber: 1,
        topic: 'SQL',
        difficulty: 'Beginner',
        questionText: 'What is a B-Tree index?',
        candidateAnswer: 'It keeps sorted keys for O(log n) lookups.',
        score: 80,
        correctnessScore: 80,
        relevanceScore: 80,
        completenessScore: 80,
        feedback: 'Concise and accurate.',
        authenticityAnalysis: null,
      },
    ]);

    fireEvent.click(screen.getByRole('button', { name: /AI & Originality Analysis/i }));
    expect(
      await screen.findByText(/Authenticity analysis is unavailable for this response yet\./i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Run AI & Originality Check/i }));
    expect(
      await screen.findByText(/AI authenticity provider unavailable/i)
    ).toBeInTheDocument();
  });

  it('displays Insufficient Evidence instead of percentages for very short answers and filters unsafe URLs', () => {
    renderEvaluationWithReviews([
      {
        questionId: 401,
        questionNumber: 1,
        topic: 'Java',
        difficulty: 'Beginner',
        questionText: 'What is polymorphism?',
        candidateAnswer: 'One interface many forms.',
        score: 70,
        correctnessScore: 70,
        relevanceScore: 70,
        completenessScore: 70,
        feedback: 'Brief definition.',
        authenticityAnalysis: {
          aiContent: {
            insufficientEvidence: true,
            estimatedAiPatternScore: null,
            estimatedAiLikelihood: null,
            estimatedHumanWriting: null,
            confidenceLevel: 'Insufficient Evidence',
            interpretation: 'Submitted answer is too short (4 words) for reliable AI-writing pattern analysis.',
            methodologyNote: 'Stylometric heuristic methodology.',
            disclaimer: 'Never claims 100% accuracy.',
          },
          plagiarism: {
            available: true,
            statusMessage: 'Verified 1 snippet.',
            similarityPercentage: 50,
            similarityCalculationExplanation: 'Word-weighted overlap across verified passages.',
            snippetVerificationNote: 'Search snippets only.',
            exactMatchCount: 0,
            approximateMatchCount: 1,
            matchedPassages: [],
            unmatchedPassages: [],
            sources: [
              { title: 'Safe HTTPS Docs', url: 'https://dev.java/learn/', similarityScore: 50, matchType: 'APPROXIMATE' },
              { title: 'Unsafe Script URL', url: 'javascript:alert(1)', similarityScore: 99, matchType: 'EXACT' },
            ],
          },
        },
      },
    ]);

    expect(screen.getByText(/Pattern Score: Insufficient Evidence/i)).toBeInTheDocument();
    expect(screen.getByText(/Search Snippets Checked/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Safe HTTPS Docs/i })).toBeInTheDocument();
    expect(screen.queryByText(/Unsafe Script URL/i)).not.toBeInTheDocument();
  });
});
