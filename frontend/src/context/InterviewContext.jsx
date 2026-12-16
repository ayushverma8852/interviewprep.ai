import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { interviewService } from '../services/interviewService';
import { evaluationService } from '../services/evaluationService';
import { historyService } from '../services/historyService';
import { useAuth } from './AuthContext';

const InterviewContext = createContext(null);

const DEFAULT_CONFIG = {
  technology: 'Java',
  difficulty: 'Intermediate',
  questionCount: 5,
  interviewType: 'Technical',
  roleTitle: 'Java Developer'
};

export function InterviewProvider({ children }) {
  const { user } = useAuth();
  const [config, setConfig] = useState(DEFAULT_CONFIG);

  const [activeSession, setActiveSession] = useState({
    backendId: null,
    isActive: false,
    questions: [],
    currentIndex: 0,
    answers: {},
    startedAt: null,
    timeElapsed: 0,
    isSubmitted: false
  });

  const [isSavingAnswer, setIsSavingAnswer] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const savedAnswersRef = useRef({});
  const isStartingRef = useRef(false);
  const isCompletingRef = useRef(false);

  const getUserHistoryKey = (u) => {
    if (!u) return 'interviewprep_history_guest';
    return `interviewprep_history_${u.email || u.id || 'user'}`;
  };

  const getUserEvalKey = (u) => {
    if (!u) return 'interviewprep_latest_eval_guest';
    return `interviewprep_latest_eval_${u.email || u.id || 'user'}`;
  };

  const [history, setHistory] = useState([]);
  const [latestEvaluation, setLatestEvaluation] = useState(null);

  const formatBackendHistoryItems = (items) =>
    items.map((item) => ({
      id: item.id,
      interviewId: `int-${item.id}`,
      technology: item.technology,
      roleTitle: `${item.technology} Developer`,
      status: item.status || 'COMPLETED',
      date: item.createdAt ? new Date(item.createdAt).toISOString().split('T')[0] : 'Today',
      timeAgo: 'Recent',
      difficulty: item.difficulty,
      interviewType: item.interviewType,
      questionCount: item.totalQuestions || 5,
      durationMinutes: Math.max(5, (item.totalQuestions || 5) * 3),
      score: item.totalScore ?? 0,
      overallScore: item.totalScore ?? 0,
      grade: (item.totalScore || 0) >= 85 ? 'Strong Hire' : (item.totalScore || 0) >= 70 ? 'Hire' : (item.totalScore || 0) >= 50 ? 'Borderline' : 'Needs Practice',
      gradeColor: (item.totalScore || 0) >= 85 ? 'emerald' : (item.totalScore || 0) >= 70 ? 'brand' : 'amber',
      strengths: item.strengths || [],
      areasForImprovement: item.areasForImprovement || [],
      topicsCovered: item.topicsCovered || [item.technology]
    }));

  const refreshHistory = async () => {
    const token = localStorage.getItem('token') || localStorage.getItem('interviewprep_jwt');
    if (!token || !user) return [];
    setIsHistoryLoading(true);
    setHistoryError('');
    try {
      const res = await historyService.getUserHistory();
      if (res && res.data && Array.isArray(res.data)) {
        const formatted = formatBackendHistoryItems(res.data);
        setHistory(formatted);
        localStorage.setItem(getUserHistoryKey(user), JSON.stringify(formatted));
        return formatted;
      }
      return [];
    } catch (err) {
      setHistoryError(err.message || 'Failed to load interview history from backend.');
      return [];
    } finally {
      setIsHistoryLoading(false);
    }
  };

  // Load user-specific history whenever active user changes
  useEffect(() => {
    if (!user) {
      setHistory([]);
      setLatestEvaluation(null);
      sessionStorage.removeItem('interviewprep_active_interview_id');
      sessionStorage.removeItem('interviewprep_active_question_index');
      setActiveSession({
        backendId: null,
        isActive: false,
        questions: [],
        currentIndex: 0,
        answers: {},
        startedAt: null,
        timeElapsed: 0,
        isSubmitted: false
      });
      savedAnswersRef.current = {};
      return;
    }

    const key = getUserHistoryKey(user);
    const evalKey = getUserEvalKey(user);

    let initialItems = [];
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          initialItems = parsed;
        }
      }
    } catch (e) {
      console.warn('Failed parsing user history:', e);
    }

    setHistory(initialItems);

    try {
      const rawEval = localStorage.getItem(evalKey);
      if (rawEval) {
        setLatestEvaluation(JSON.parse(rawEval));
      } else {
        setLatestEvaluation(null);
      }
    } catch (e) {
      setLatestEvaluation(null);
    }

    refreshHistory();
  }, [user?.email, user?.id]);

  // Persist history to user-specific storage whenever it updates
  useEffect(() => {
    if (user) {
      const key = getUserHistoryKey(user);
      try {
        localStorage.setItem(key, JSON.stringify(history));
      } catch (e) {
        console.error(e);
      }
    }
  }, [history, user]);

  // Persist latest evaluation to user-specific storage
  useEffect(() => {
    if (user && latestEvaluation) {
      const evalKey = getUserEvalKey(user);
      try {
        localStorage.setItem(evalKey, JSON.stringify(latestEvaluation));
      } catch (e) {
        console.error(e);
      }
    }
  }, [latestEvaluation, user]);

  // Start interview with selected configuration via Spring Boot
  const startInterview = async (newConfig) => {
    if (isStartingRef.current) {
      throw new Error('Interview question generation is already in progress. Please wait.');
    }
    isStartingRef.current = true;
    try {
      const updatedConfig = { ...config, ...newConfig };
      setConfig(updatedConfig);

      const res = await interviewService.createInterview({
        technology: updatedConfig.technology,
        difficulty: updatedConfig.difficulty,
        interviewType: updatedConfig.interviewType || 'Technical',
        numberOfQuestions: Number(updatedConfig.questionCount) || 5
      });

      if (!res || !res.id) {
        throw new Error('Failed to create interview session on backend.');
      }

      if (!res.questions || res.questions.length === 0) {
        throw new Error('AI microservice generated 0 questions for this configuration.');
      }

      const backendId = res.id;
      const questions = res.questions.map((q, idx) => ({
        id: q.id || idx + 1,
        question: q.questionText,
        topic: q.topic || updatedConfig.technology,
        difficulty: q.difficulty || updatedConfig.difficulty,
        expectedConcepts: q.expectedConcepts
          ? Array.isArray(q.expectedConcepts)
            ? q.expectedConcepts
            : q.expectedConcepts.split(',')
          : [],
        sampleIdealAnswer: q.sampleIdealAnswer || '',
        hint: q.expectedConcepts
          ? `Focus on: ${Array.isArray(q.expectedConcepts) ? q.expectedConcepts.join(', ') : q.expectedConcepts}`
          : 'Explain principles and real-world application'
      }));

      savedAnswersRef.current = {};
      setSaveError('');
      sessionStorage.setItem('interviewprep_active_interview_id', String(backendId));
      sessionStorage.setItem('interviewprep_active_question_index', '0');
      setActiveSession({
        backendId,
        isActive: true,
        questions,
        currentIndex: 0,
        answers: {},
        startedAt: new Date(),
        timeElapsed: 0,
        isSubmitted: false
      });

      return backendId;
    } finally {
      isStartingRef.current = false;
    }
  };

  const resumeInterview = async (interviewId) => {
    const res = await interviewService.getInterviewById(interviewId);
    if (!res || !res.id) {
      throw new Error('Interview session not found.');
    }

    if (res.status === 'COMPLETED') {
      sessionStorage.removeItem('interviewprep_active_interview_id');
      sessionStorage.removeItem('interviewprep_active_question_index');
      await fetchAndLoadEvaluation({
        id: res.id,
        backendInterviewId: res.id,
        technology: res.technology,
        difficulty: res.difficulty,
        interviewType: res.interviewType
      });
      return { status: 'COMPLETED', id: res.id };
    }

    const updatedConfig = {
      technology: res.technology,
      difficulty: res.difficulty,
      questionCount: res.totalQuestions || (res.questions ? res.questions.length : 5),
      interviewType: res.interviewType || 'Technical',
      roleTitle: `${res.technology} Developer`
    };
    setConfig(updatedConfig);

    const questions = (res.questions || []).map((q, idx) => ({
      id: q.id || idx + 1,
      question: q.questionText,
      topic: q.topic || res.technology,
      difficulty: q.difficulty || res.difficulty,
      expectedConcepts: q.expectedConcepts
        ? Array.isArray(q.expectedConcepts)
          ? q.expectedConcepts
          : q.expectedConcepts.split(',')
        : [],
      sampleIdealAnswer: q.sampleIdealAnswer || '',
      hint: q.expectedConcepts
        ? `Focus on: ${Array.isArray(q.expectedConcepts) ? q.expectedConcepts.join(', ') : q.expectedConcepts}`
        : 'Explain principles and real-world application'
    }));

    const hydratedAnswers = {};
    if (res.savedAnswers && typeof res.savedAnswers === 'object') {
      Object.entries(res.savedAnswers).forEach(([qId, ans]) => {
        hydratedAnswers[Number(qId)] = ans;
      });
    }

    savedAnswersRef.current = { ...hydratedAnswers };
    const storedIdx = Number(sessionStorage.getItem('interviewprep_active_question_index') || 0);
    const safeIdx = Math.max(0, Math.min(storedIdx, Math.max(0, questions.length - 1)));
    sessionStorage.setItem('interviewprep_active_interview_id', String(res.id));
    setSaveError('');

    const startedAt = res.createdAt ? new Date(res.createdAt) : new Date();
    const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAt.getTime()) / 1000));

    setActiveSession({
      backendId: res.id,
      isActive: true,
      questions,
      currentIndex: safeIdx,
      answers: hydratedAnswers,
      startedAt,
      timeElapsed: elapsedSec,
      isSubmitted: false
    });

    return { status: res.status || 'IN_PROGRESS', id: res.id };
  };

  const saveAnswer = (questionId, answerText) => {
    setSaveError('');
    setActiveSession((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [questionId]: answerText
      }
    }));
  };

  const clearSaveError = () => setSaveError('');

  const persistAnswerWithRetry = async (interviewId, questionId, text) => {
    const payloadText = text ?? '';
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await interviewService.submitAnswer(interviewId, Number(questionId), payloadText);
        savedAnswersRef.current[questionId] = payloadText;
        return;
      } catch (err) {
        lastError = err;
        // Retry once on transient network/5xx failure; do not retry validation/auth errors
        if (attempt === 0 && /unreachable|network|timeout|50[0-4]/i.test(err.message || '')) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        break;
      }
    }
    throw lastError;
  };

  const persistCurrentAnswer = async () => {
    if (!activeSession.backendId || !activeSession.questions?.length) return true;
    const currentQ = activeSession.questions[activeSession.currentIndex || 0];
    if (!currentQ) return true;

    const currentText = activeSession.answers?.[currentQ.id];
    if (currentText === undefined && savedAnswersRef.current[currentQ.id] === undefined) {
      return true;
    }
    const normalizedText = currentText ?? '';
    if (savedAnswersRef.current[currentQ.id] === normalizedText) {
      return true;
    }

    setIsSavingAnswer(true);
    setSaveError('');
    try {
      await persistAnswerWithRetry(activeSession.backendId, currentQ.id, normalizedText);
      return true;
    } catch (err) {
      setSaveError(err.message || 'Failed to save your answer to the server. Please retry.');
      return false;
    } finally {
      setIsSavingAnswer(false);
    }
  };

  const retrySaveCurrentAnswer = async () => {
    return persistCurrentAnswer();
  };

  const nextQuestion = async () => {
    if (isSavingAnswer) return false;
    const saved = await persistCurrentAnswer();
    if (!saved) return false;
    setActiveSession(prev => {
      const nextIdx = Math.min(prev.currentIndex + 1, prev.questions.length - 1);
      sessionStorage.setItem('interviewprep_active_question_index', String(nextIdx));
      return { ...prev, currentIndex: nextIdx };
    });
    return true;
  };

  const prevQuestion = async () => {
    if (isSavingAnswer) return false;
    const saved = await persistCurrentAnswer();
    if (!saved) return false;
    setActiveSession(prev => {
      const nextIdx = Math.max(prev.currentIndex - 1, 0);
      sessionStorage.setItem('interviewprep_active_question_index', String(nextIdx));
      return { ...prev, currentIndex: nextIdx };
    });
    return true;
  };

  const jumpToQuestion = async (index) => {
    if (isSavingAnswer) return false;
    const saved = await persistCurrentAnswer();
    if (!saved) return false;
    sessionStorage.setItem('interviewprep_active_question_index', String(index));
    setActiveSession(prev => ({
      ...prev,
      currentIndex: index
    }));
    return true;
  };

  const mapBackendResultsToEvaluation = (evalRes, fallbackMeta = {}) => {
    const overallScore = evalRes.overallScore ?? 0;
    const tech = evalRes.technology || fallbackMeta.technology || config.technology;
    const diff = evalRes.difficulty || fallbackMeta.difficulty || config.difficulty;
    const iType = evalRes.interviewType || fallbackMeta.interviewType || config.interviewType;
    const dateStr = evalRes.completedAt
      ? new Date(evalRes.completedAt).toISOString().split('T')[0]
      : (fallbackMeta.date || new Date().toISOString().split('T')[0]);

    const detailedReviews = (evalRes.questions || []).map((q, idx) => ({
      questionNumber: idx + 1,
      questionId: q.questionId,
      topic: q.topic || tech,
      technology: tech,
      difficulty: q.difficulty || diff,
      questionText: q.questionText,
      candidateAnswer: q.studentAnswer || '[No response provided]',
      score: q.score ?? 0,
      correctnessScore: q.correctness ?? 0,
      relevanceScore: q.relevance ?? 0,
      completenessScore: q.completeness ?? 0,
      matchedKeywords: q.matchedConcepts || [],
      missedKeywords: q.missedConcepts || q.missingConcepts || [],
      strengths: q.strengths || [],
      weaknesses: q.weaknesses || [],
      improvements: q.improvementSuggestions || q.improvements || [],
      sampleIdealAnswer: q.modelAnswer || '',
      feedback: q.explanation || 'Evaluated by AI Microservice',
      aiProvider: q.aiProvider || 'groq',
      authenticityAnalysis: q.authenticityAnalysis || null
    }));

    const qLen = Math.max(1, detailedReviews.length);
    const providerLabel = detailedReviews[0]?.aiProvider === 'mock'
      ? 'Deterministic Mock Engine'
      : 'Groq AI (openai/gpt-oss-120b)';

    return {
      id: evalRes.interviewId,
      interviewId: `int-${evalRes.interviewId}`,
      backendInterviewId: evalRes.interviewId,
      date: dateStr,
      technology: tech,
      difficulty: diff,
      interviewType: iType,
      questionCount: detailedReviews.length,
      durationMinutes: fallbackMeta.durationMinutes || Math.max(1, Math.round((activeSession.timeElapsed || 300) / 60)),
      overallScore,
      score: overallScore,
      grade: overallScore >= 85 ? 'Strong Hire' : overallScore >= 70 ? 'Hire' : overallScore >= 50 ? 'Borderline' : 'Needs Practice',
      gradeColor: overallScore >= 85 ? 'emerald' : overallScore >= 70 ? 'brand' : overallScore >= 50 ? 'amber' : 'rose',
      isLiveAI: detailedReviews[0]?.aiProvider !== 'mock',
      aiModelUsed: providerLabel,
      detailedMetrics: [
        { name: 'Answer Relevance', score: Math.round(detailedReviews.reduce((a, b) => a + (b.relevanceScore || 0), 0) / qLen), maxScore: 100, label: 'Direct alignment with question topic' },
        { name: 'Technical Correctness', score: Math.round(detailedReviews.reduce((a, b) => a + (b.correctnessScore || 0), 0) / qLen), maxScore: 100, label: 'Technical precision and mechanics' },
        { name: 'Completeness & Depth', score: Math.round(detailedReviews.reduce((a, b) => a + (b.completenessScore || 0), 0) / qLen), maxScore: 100, label: 'Elaboration and coverage' },
        { name: 'Overall Score', score: overallScore, maxScore: 100, label: 'Combined evaluation rating' }
      ],
      strengths: evalRes.overallStrengths && evalRes.overallStrengths.length > 0 ? evalRes.overallStrengths : ['Evaluated against technical criteria.'],
      areasForImprovement: evalRes.overallWeaknesses && evalRes.overallWeaknesses.length > 0 ? evalRes.overallWeaknesses : ['Review missed concepts and model answers below.'],
      questionReviews: detailedReviews
    };
  };

  // Complete interview: Run Spring Boot -> FastAPI AI Microservice evaluation
  const completeInterview = async () => {
    if (!activeSession.backendId) {
      throw new Error('No active interview session found to complete.');
    }
    if (isCompletingRef.current) {
      throw new Error('Interview evaluation is already in progress.');
    }

    isCompletingRef.current = true;
    setSaveError('');
    try {
      // Explicitly persist all unsaved/edited candidate answers to backend prior to completion
      const answerEntries = Object.entries(activeSession.answers || {});
      for (const [qId, text] of answerEntries) {
        if (text !== undefined && text !== null && savedAnswersRef.current[qId] !== text) {
          await persistAnswerWithRetry(activeSession.backendId, qId, text);
        }
      }

      // Trigger backend evaluation and completion transaction
      await interviewService.completeInterview(activeSession.backendId);
      const evalRes = await evaluationService.getInterviewResults(activeSession.backendId);

      if (!evalRes || !evalRes.questions || evalRes.questions.length === 0) {
        throw new Error('Evaluation returned no questions from backend.');
      }

      const evaluation = mapBackendResultsToEvaluation(evalRes, {
        technology: config.technology,
        difficulty: config.difficulty,
        interviewType: config.interviewType,
        durationMinutes: Math.max(1, Math.round((activeSession.timeElapsed || 300) / 60))
      });

      setLatestEvaluation(evaluation);

      const historyItem = {
        id: activeSession.backendId,
        interviewId: `int-${activeSession.backendId}`,
        technology: config.technology,
        roleTitle: `${config.technology} Developer`,
        status: 'COMPLETED',
        date: evaluation.date,
        timeAgo: 'Just now',
        difficulty: config.difficulty,
        interviewType: config.interviewType,
        questionCount: activeSession.questions.length,
        durationMinutes: evaluation.durationMinutes,
        score: evaluation.overallScore,
        overallScore: evaluation.overallScore,
        grade: evaluation.grade,
        isLiveAI: evaluation.isLiveAI,
        aiModelUsed: evaluation.aiModelUsed,
        topicsCovered: activeSession.questions.map(q => q.topic || config.technology),
        gradeColor: evaluation.gradeColor,
        detailedMetrics: evaluation.detailedMetrics,
        strengths: evaluation.strengths,
        areasForImprovement: evaluation.areasForImprovement,
        questionReviews: evaluation.questionReviews
      };

      setHistory(prev => [historyItem, ...prev.filter(h => h.id !== activeSession.backendId)]);

      sessionStorage.removeItem('interviewprep_active_interview_id');
      sessionStorage.removeItem('interviewprep_active_question_index');
      setActiveSession(prev => ({
        ...prev,
        isActive: false,
        isSubmitted: true
      }));

      return evaluation;
    } finally {
      isCompletingRef.current = false;
    }
  };

  const loadEvaluation = (evalData) => {
    setLatestEvaluation(evalData);
  };

  const fetchAndLoadEvaluation = async (interviewIdOrItem) => {
    const isObj = typeof interviewIdOrItem === 'object' && interviewIdOrItem !== null;
    const item = isObj ? interviewIdOrItem : { id: interviewIdOrItem };
    if (item.questionReviews && item.questionReviews.length > 0) {
      setLatestEvaluation(item);
      return item;
    }

    const backendId = item.backendInterviewId || item.id;
    const evalRes = await evaluationService.getInterviewResults(backendId);
    if (!evalRes || !evalRes.questions || evalRes.questions.length === 0) {
      setLatestEvaluation(item);
      return item;
    }
    const mapped = mapBackendResultsToEvaluation(evalRes, item);
    setLatestEvaluation(mapped);
    return mapped;
  };

  const deleteHistoryItem = async (id) => {
    await historyService.deleteHistoryItem(id);
    setHistory(prev => {
      const updated = prev.filter(item => item.id !== id);
      if (user) {
        try {
          localStorage.setItem(getUserHistoryKey(user), JSON.stringify(updated));
        } catch (e) {
          // cache write failure non-blocking
        }
      }
      return updated;
    });
    if (latestEvaluation && (latestEvaluation.id === id || latestEvaluation.backendInterviewId === id)) {
      setLatestEvaluation(null);
      if (user) {
        try {
          localStorage.removeItem(getUserEvalKey(user));
        } catch (e) {
          // ignore
        }
      }
    }
  };

  const clearAllHistory = async () => {
    for (const item of history) {
      await historyService.deleteHistoryItem(item.id);
    }
    setHistory([]);
    setLatestEvaluation(null);
    if (user) {
      try {
        localStorage.removeItem(getUserHistoryKey(user));
        localStorage.removeItem(getUserEvalKey(user));
      } catch (e) {
        // ignore
      }
    }
  };

  const resetSession = () => {
    savedAnswersRef.current = {};
    sessionStorage.removeItem('interviewprep_active_interview_id');
    sessionStorage.removeItem('interviewprep_active_question_index');
    setSaveError('');
    setActiveSession({
      backendId: null,
      isActive: false,
      questions: [],
      currentIndex: 0,
      answers: {},
      startedAt: null,
      timeElapsed: 0,
      isSubmitted: false
    });
  };

  return (
    <InterviewContext.Provider
      value={{
        config,
        setConfig,
        activeSession,
        setActiveSession,
        latestEvaluation,
        history,
        isHistoryLoading,
        historyError,
        isSavingAnswer,
        saveError,
        clearSaveError,
        retrySaveCurrentAnswer,
        refreshHistory,
        startInterview,
        resumeInterview,
        saveAnswer,
        nextQuestion,
        prevQuestion,
        jumpToQuestion,
        completeInterview,
        loadEvaluation,
        fetchAndLoadEvaluation,
        deleteHistoryItem,
        clearAllHistory,
        resetSession
      }}
    >
      {children}
    </InterviewContext.Provider>
  );
}

export function useInterview() {
  const context = useContext(InterviewContext);
  if (!context) {
    throw new Error('useInterview must be used within an InterviewProvider');
  }
  return context;
}

export default InterviewContext;
