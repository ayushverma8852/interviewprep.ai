import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Clock,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Send,
  Check,
  FileCheck2,
  Play,
  Save,
} from 'lucide-react';
import { useInterview } from '../../context/InterviewContext';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/common/Button';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import ProgressBar from '../../components/common/ProgressBar';
import Modal from '../../components/common/Modal';
import AlertBanner from '../../components/common/AlertBanner';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export default function InterviewSession() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    config,
    activeSession,
    isSavingAnswer,
    saveError,
    retrySaveCurrentAnswer,
    saveAnswer,
    nextQuestion,
    prevQuestion,
    jumpToQuestion,
    completeInterview,
    resumeInterview,
  } = useInterview();

  const [sessionError, setSessionError] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (!activeSession.isActive && (!activeSession.questions || activeSession.questions.length === 0)) {
      const savedInterviewId = sessionStorage.getItem('interviewprep_active_interview_id');
      if (savedInterviewId) {
        setIsRestoring(true);
        resumeInterview(savedInterviewId)
          .then((result) => {
            if (result?.status === 'COMPLETED') {
              navigate('/evaluation', { replace: true });
            }
          })
          .catch((err) => {
            sessionStorage.removeItem('interviewprep_active_interview_id');
            setSessionError(err.message || 'Failed to restore interview session.');
          })
          .finally(() => {
            setIsRestoring(false);
          });
      }
    }
  }, []);

  const questions = activeSession.questions || [];
  const currentIndex = activeSession.currentIndex || 0;
  const currentQuestion = questions[currentIndex] || questions[0];
  const currentAnswer = currentQuestion ? activeSession.answers[currentQuestion.id] || '' : '';

  const [seconds, setSeconds] = useState(() => activeSession.timeElapsed || 0);
  useEffect(() => {
    if (activeSession.timeElapsed && activeSession.timeElapsed > seconds) {
      setSeconds(activeSession.timeElapsed);
    }
  }, [activeSession.timeElapsed]);

  const [showHint, setShowHint] = useState(false);
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [finishError, setFinishError] = useState('');
  const [isFinishRateLimit, setIsFinishRateLimit] = useState(false);
  const [finishRequiresQuotaReset, setFinishRequiresQuotaReset] = useState(false);
  const [finishRetryCooldown, setFinishRetryCooldown] = useState(0);
  const isEvaluatingRef = useRef(false);

  useEffect(() => {
    if (finishRetryCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setFinishRetryCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [finishRetryCooldown > 0]);

  const [uiPrefs] = useState(() => {
    try {
      const raw = localStorage.getItem('interviewprep_ui_prefs');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore invalid JSON
    }
    return {
      showTimerByDefault: true,
      showHintsToggle: true,
      confirmBeforeSubmit: true,
    };
  });

  useEffect(() => {
    setShowHint(false);
  }, [currentIndex]);

  useEffect(() => {
    if (!currentQuestion) return;
    const timer = setInterval(() => {
      setSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [Boolean(currentQuestion)]);

  const formatTimer = (totalSec) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleAnswerChange = (e) => {
    if (currentQuestion) {
      saveAnswer(currentQuestion.id, e.target.value);
    }
  };

  const handleManualSave = async () => {
    const ok = await retrySaveCurrentAnswer();
    if (ok) {
      toast.success('Answer draft saved.');
    }
  };

  const handleFinish = async () => {
    if (isEvaluatingRef.current || isEvaluating) return;
    isEvaluatingRef.current = true;
    setIsEvaluating(true);
    setFinishError('');
    setIsFinishRateLimit(false);
    setFinishRequiresQuotaReset(false);

    try {
      await completeInterview();
      setIsEvaluating(false);
      setFinishRetryCooldown(0);
      setShowFinishModal(false);
      navigate('/evaluation');
    } catch (err) {
      const msg = err?.message || 'Evaluation failed. Please try again.';
      const rateLimited =
        err?.status === 429 ||
        err?.isRateLimit ||
        err?.code === 'ERR_RATE_LIMIT' ||
        /rate limit/i.test(msg);
      setIsEvaluating(false);
      setIsFinishRateLimit(rateLimited);
      setFinishError(msg);
      const needsReset = Boolean(
        err?.requiresQuotaReset ||
        err?.rateLimitScope === 'daily_quota' ||
        /daily|quota reset/i.test(msg)
      );
      setFinishRequiresQuotaReset(rateLimited && needsReset);
      if (rateLimited && !needsReset) {
        setFinishRetryCooldown(err?.retryAfterSeconds || 10);
      } else {
        setFinishRetryCooldown(0);
      }
    } finally {
      isEvaluatingRef.current = false;
    }
  };

  if (isRestoring) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <LoadingSpinner label="Restoring interview session..." />
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="max-w-lg mx-auto py-10 space-y-4">
        <AlertBanner variant="error" title="Session Error:" message={sessionError} />
        <div className="text-center">
          <Link to="/start-interview">
            <Button variant="primary" size="md">
              Go to Interview Setup
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="max-w-lg mx-auto py-10">
        <EmptyState
          icon={Play}
          title="No active interview session"
          description="Configure a new interview session or resume an in-progress round from your interview history."
          action={
            <div className="flex items-center gap-3">
              <Link to="/history">
                <Button variant="secondary" size="sm">
                  View History
                </Button>
              </Link>
              <Link to="/start-interview">
                <Button variant="primary" size="sm" icon={Play}>
                  Start Interview
                </Button>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const answeredCount = Object.keys(activeSession.answers || {}).filter(
    (k) => (activeSession.answers[k] || '').trim().length > 0
  ).length;

  const totalQuestions = questions.length;
  const progressPercent = Math.round(((currentIndex + 1) / totalQuestions) * 100);
  const words = currentAnswer.trim() ? currentAnswer.trim().split(/\s+/).filter(Boolean).length : 0;
  const chars = currentAnswer.length;
  const isLastQuestion = currentIndex === totalQuestions - 1;

  const handleFinishTrigger = () => {
    if (uiPrefs.confirmBeforeSubmit === false && answeredCount === totalQuestions) {
      setShowFinishModal(true);
      handleFinish();
      return;
    }
    setShowFinishModal(true);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Focused Session Header */}
      <div className="bg-[#131921] dark:bg-[#18202B] text-white rounded-lg border border-slate-700 px-4 py-3 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-sm bg-[#FF9900] px-2.5 py-0.5 text-xs font-bold text-[#0F1111]">
            {config.technology}
          </span>
          <span className="rounded-sm bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-[#FFD814]">
            {config.difficulty}
          </span>
          <span className="rounded-sm bg-white/10 px-2.5 py-0.5 text-xs font-medium text-slate-200">
            {config.interviewType}
          </span>
          <span className="text-xs text-slate-300 ml-1 tabular-nums">
            {answeredCount} / {totalQuestions} answered
          </span>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-3">
          {uiPrefs.showTimerByDefault !== false && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#FFD814] text-xs font-mono font-semibold tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              <span>{formatTimer(seconds)}</span>
            </div>
          )}

          <Button
            variant="primary"
            size="sm"
            disabled={isSavingAnswer || isEvaluating}
            onClick={handleFinishTrigger}
          >
            Finish Interview
          </Button>
        </div>
      </div>

      {/* Progress & Question Rail */}
      <Card bodyClassName="p-4 sm:px-5 space-y-3">
        <div className="flex items-center justify-between text-xs font-medium text-[#0F1111] dark:text-white">
          <span>
            Question <strong>{currentIndex + 1}</strong> of {totalQuestions}
          </span>
          <span className="text-[#565959] dark:text-slate-400 tabular-nums">
            {progressPercent}% completed
          </span>
        </div>

        <ProgressBar value={progressPercent} max={100} color="brand" size="sm" showLabel={false} />

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {questions.map((q, idx) => {
            const isAnswered = (activeSession.answers[q.id] || '').trim().length > 0;
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={q.id}
                type="button"
                disabled={isSavingAnswer || isEvaluating}
                onClick={() => jumpToQuestion(idx)}
                title={`Question ${idx + 1}${q.topic ? `: ${q.topic}` : ''}`}
                className={`w-8 h-8 rounded-md text-xs font-bold flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 tabular-nums ${
                  isCurrent
                    ? 'bg-[#232F3E] text-[#FFD814] dark:bg-[#FFD814] dark:text-[#0F1111] shadow-sm ring-2 ring-[#FF9900]/40'
                    : isAnswered
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#067D62] dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                    : 'bg-[#F0F2F2] dark:bg-[#0F141B] text-[#0F1111] dark:text-slate-300 hover:bg-[#E3E6E6] dark:hover:bg-[#232F3E]'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Main Distraction-Free Writing Studio */}
      <Card bodyClassName="p-5 sm:p-7 space-y-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="brand" size="sm">
                Topic: {currentQuestion.topic}
              </Badge>
              {currentQuestion.difficulty && (
                <Badge variant="slate" size="sm">
                  {currentQuestion.difficulty}
                </Badge>
              )}
            </div>

            {uiPrefs.showHintsToggle !== false && currentQuestion.hint && (
              <button
                type="button"
                onClick={() => setShowHint((prev) => !prev)}
                className="text-xs font-semibold text-[#007185] dark:text-[#FFD814] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
              </button>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-bold text-[#0F1111] dark:text-white leading-snug tracking-tight">
            {currentQuestion.question}
          </h2>

          {showHint && currentQuestion.hint && (
            <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#007185]/30 text-xs text-[#0F1111] dark:text-[#FEBD69]">
              <span className="font-bold uppercase tracking-wider text-[10px] text-[#007185] dark:text-[#FFD814] block mb-0.5">
                Preparation Hint
              </span>
              <p className="leading-relaxed">{currentQuestion.hint}</p>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="candidate-answer" className="font-bold text-[#0F1111] dark:text-white">
              Your Answer
            </label>
            <div className="flex items-center gap-2.5 text-[#565959] dark:text-slate-400 tabular-nums font-mono text-[11px]">
              <span>{words} words</span>
              <span>•</span>
              <span>{chars} chars</span>
            </div>
          </div>

          <textarea
            id="candidate-answer"
            value={currentAnswer}
            onChange={handleAnswerChange}
            rows={10}
            placeholder="Structure your answer clearly: define core mechanics, mention edge cases or trade-offs, and include a concise example..."
            className="w-full p-4 rounded-md border border-[#888C8C] dark:border-slate-700 bg-white dark:bg-[#0F141B] text-sm text-[#0F1111] dark:text-[#F3F4F6] placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#007185] focus:ring-2 focus:ring-[#FF9900]/30 transition-all resize-y leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#565959] dark:text-slate-400 pt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#067D62] dark:text-emerald-400" />
              <span>
                {isSavingAnswer
                  ? 'Saving answer to backend...'
                  : 'Auto-saved when navigating or submitting.'}
              </span>
            </span>

            <button
              type="button"
              onClick={handleManualSave}
              disabled={isSavingAnswer || isEvaluating}
              className="inline-flex items-center gap-1 text-[#007185] dark:text-[#FFD814] hover:underline font-semibold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3 h-3" />
              <span>Save Draft</span>
            </button>
          </div>

          {saveError && (
            <AlertBanner
              variant="error"
              message={saveError}
              action={
                <Button
                  variant="danger"
                  size="sm"
                  disabled={isSavingAnswer}
                  onClick={retrySaveCurrentAnswer}
                >
                  {isSavingAnswer ? 'Retrying...' : 'Retry Save'}
                </Button>
              }
            />
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
          <Button
            variant="secondary"
            size="md"
            icon={ChevronLeft}
            onClick={prevQuestion}
            disabled={currentIndex === 0 || isSavingAnswer || isEvaluating}
            className="w-full sm:w-auto"
          >
            {isSavingAnswer ? 'Saving...' : 'Previous'}
          </Button>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {isLastQuestion ? (
              <Button
                variant="primary"
                size="md"
                iconRight={Send}
                disabled={isSavingAnswer || isEvaluating}
                onClick={handleFinishTrigger}
                className="w-full sm:w-auto"
              >
                Submit &amp; Finish Interview
              </Button>
            ) : (
              <Button
                variant="navy"
                size="md"
                iconRight={ChevronRight}
                disabled={isSavingAnswer || isEvaluating}
                onClick={nextQuestion}
                className="w-full sm:w-auto"
              >
                {isSavingAnswer ? 'Saving...' : 'Save & Next'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Modal
        isOpen={showFinishModal}
        onClose={() => !isEvaluating && setShowFinishModal(false)}
        title="Submit Interview for Evaluation"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#0F1111]/85 dark:text-slate-200">
            You have answered{' '}
            <strong className="text-[#0F1111] dark:text-white tabular-nums">{answeredCount}</strong> of{' '}
            <strong className="text-[#0F1111] dark:text-white tabular-nums">{totalQuestions}</strong>{' '}
            questions.
          </p>

          {answeredCount < totalQuestions && (
            <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-950 dark:text-[#FEBD69]">
              <AlertCircle className="w-4 h-4 text-[#FF9900] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block">Unanswered questions detected</span>
                <p className="mt-0.5 opacity-80">
                  Questions left blank will receive a score of 0. You can return to answer them or submit now.
                </p>
              </div>
            </div>
          )}

          {isEvaluating && (
            <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700 flex items-center gap-3 text-xs text-[#0F1111] dark:text-white">
              <div className="w-4 h-4 border-2 border-[#FF9900] border-t-transparent rounded-full animate-spin shrink-0" />
              <span>
                Saving responses, evaluating technical answers, and running AI &amp; originality analysis. This may take a few seconds...
              </span>
            </div>
          )}

          {finishError && (
            <AlertBanner
              variant={isFinishRateLimit ? 'warning' : 'error'}
              title={
                isFinishRateLimit
                  ? finishRequiresQuotaReset
                    ? 'AI Quota Reset Required:'
                    : 'AI Rate Limit Exceeded:'
                  : undefined
              }
              message={
                isFinishRateLimit
                  ? finishRequiresQuotaReset
                    ? `${finishError} (Wait for quota reset before retrying; your answers remain saved.)`
                    : finishRetryCooldown > 0
                    ? `${finishError} (Retry shortly — suggested wait: ${finishRetryCooldown}s; your answers remain saved.)`
                    : `${finishError} (You can retry evaluation now; your answers remain saved.)`
                  : finishError
              }
            />
          )}

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-slate-700">
            <Button
              variant="secondary"
              size="sm"
              disabled={isEvaluating}
              onClick={() => setShowFinishModal(false)}
            >
              Continue Answering
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={isEvaluating}
              loading={isEvaluating}
              iconRight={!isEvaluating ? FileCheck2 : undefined}
              onClick={handleFinish}
            >
              {isEvaluating
                ? 'Evaluating...'
                : finishError
                ? 'Retry Evaluation'
                : 'Submit & View Report'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
