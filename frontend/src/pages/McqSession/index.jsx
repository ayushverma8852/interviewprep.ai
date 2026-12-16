import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Send,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import AlertBanner from '../../components/common/AlertBanner';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import mcqService from '../../services/mcqService';

const OPTION_KEYS = [
  { key: 'A', field: 'optionA' },
  { key: 'B', field: 'optionB' },
  { key: 'C', field: 'optionC' },
  { key: 'D', field: 'optionD' },
];

export default function McqSession() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const initialAttempt = location.state?.attempt || null;
  const [attempt, setAttempt] = useState(
    initialAttempt && String(initialAttempt.attemptId) === String(attemptId || initialAttempt.attemptId)
      ? initialAttempt
      : null
  );
  const [isLoading, setIsLoading] = useState(!attempt && Boolean(attemptId));
  const [loadError, setLoadError] = useState('');

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [questionSecondsLeft, setQuestionSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const selectedAnswersRef = useRef(selectedAnswers);
  selectedAnswersRef.current = selectedAnswers;
  const elapsedSecondsRef = useRef(elapsedSeconds);
  elapsedSecondsRef.current = elapsedSeconds;
  const submittingLockRef = useRef(false);
  const timerArmedRef = useRef(false);

  // Load attempt from backend if not passed via router state or on refresh
  useEffect(() => {
    if (!attemptId) {
      setIsLoading(false);
      return;
    }
    let mounted = true;
    setIsLoading(true);
    setLoadError('');

    mcqService
      .getAttemptById(attemptId)
      .then((data) => {
        if (!mounted) return;
        if (data?.status === 'COMPLETED') {
          navigate(`/mcq-result/${data.attemptId}`, {
            replace: true,
            state: { result: data },
          });
          return;
        }
        setAttempt(data);
        const perQ = Number(data?.timeLimitPerQuestionSeconds) || 0;
        if (perQ > 0) setQuestionSecondsLeft(perQ);
      })
      .catch((err) => {
        if (!mounted) return;
        setLoadError(err?.message || 'Unable to load this quiz attempt.');
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [attemptId, navigate]);

  // Initialize question timer cleanly per attempt & question
  useEffect(() => {
    if (!attempt) return;
    const perQ = Number(attempt.timeLimitPerQuestionSeconds) || 0;
    if (perQ > 0) {
      setQuestionSecondsLeft(perQ);
      timerArmedRef.current = true;
    } else {
      timerArmedRef.current = false;
      setQuestionSecondsLeft(0);
    }
  }, [attempt?.attemptId, currentIndex]);

  // Overall elapsed timer
  useEffect(() => {
    if (!attempt || isSubmitted) return undefined;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [attempt?.attemptId, isSubmitted]);

  const executeSubmit = async () => {
    if (!attempt || submittingLockRef.current || isSubmitted) return;
    submittingLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError('');

    const questionsList = attempt.questions || [];
    const answersPayload = questionsList.map((q) => ({
      questionId: q.id,
      selectedOption: selectedAnswersRef.current[q.id] || null,
    }));

    try {
      const result = await mcqService.submitAttempt(attempt.attemptId, {
        answers: answersPayload,
        timeTakenSeconds: elapsedSecondsRef.current,
      });
      setIsSubmitted(true);
      setShowSubmitModal(false);
      navigate(`/mcq-result/${attempt.attemptId}`, {
        replace: true,
        state: { result },
      });
    } catch (err) {
      setSubmitError(err?.message || 'Failed to submit quiz answers. Please try again.');
      setShowSubmitModal(false);
    } finally {
      submittingLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Per-question countdown timer when enabled
  useEffect(() => {
    if (!attempt || isSubmitted) return undefined;
    const perQ = Number(attempt.timeLimitPerQuestionSeconds) || 0;
    if (perQ <= 0) return undefined;

    const timer = setInterval(() => {
      setQuestionSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [attempt?.attemptId, attempt?.timeLimitPerQuestionSeconds, currentIndex, isSubmitted]);

  // Handle per-question timer expiry outside state updater
  useEffect(() => {
    if (!attempt || isSubmitted || !timerArmedRef.current) return;
    const perQ = Number(attempt.timeLimitPerQuestionSeconds) || 0;
    if (perQ <= 0 || questionSecondsLeft > 0) return;

    timerArmedRef.current = false;
    const total = attempt.questions?.length || 0;
    if (currentIndex < total - 1) {
      setCurrentIndex((idx) => idx + 1);
    } else {
      executeSubmit();
    }
  }, [attempt?.attemptId, attempt?.timeLimitPerQuestionSeconds, currentIndex, isSubmitted, questionSecondsLeft]);

  if (isLoading) {
    return (
      <div className="py-16">
        <LoadingSpinner size="lg" label="Loading your MCQ quiz session..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-2xl mx-auto space-y-4 py-8">
        <AlertBanner variant="error" title="Quiz Unavailable" message={loadError} />
        <Link to="/mcq-practice">
          <Button variant="primary" size="sm">
            Back to MCQ Practice Setup
          </Button>
        </Link>
      </div>
    );
  }

  if (!attempt || !attempt.questions || attempt.questions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-10">
        <EmptyState
          title="No active MCQ quiz selected"
          description="Choose a subject, difficulty, and question count to start a timed or untimed MCQ quiz."
          action={
            <Link to="/mcq-practice">
              <Button variant="primary" size="sm">
                Configure New Quiz
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const questions = attempt.questions;
  const totalQuestions = questions.length;
  const currentQuestion = questions[currentIndex];
  const selectedOptionForCurrent = selectedAnswers[currentQuestion.id] || null;
  const answeredCount = questions.filter((q) => Boolean(selectedAnswers[q.id])).length;
  const unattemptedCount = totalQuestions - answeredCount;
  const perQuestionLimit = Number(attempt.timeLimitPerQuestionSeconds) || 0;
  const progressPct = Math.round(((currentIndex + 1) / totalQuestions) * 100);

  const handleSelectOption = (optionKey) => {
    if (isSubmitted || isSubmitting) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: optionKey,
    }));
  };

  const formatElapsed = (sec) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-5">
      {/* Top Session Header */}
      <div className="bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700/80 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-card">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="navy" size="sm">
              MCQ Practice
            </Badge>
            <Badge variant="teal" size="sm">
              {attempt.subject}
            </Badge>
            <Badge variant="brand" size="sm">
              {attempt.difficulty}
            </Badge>
            {attempt.topic && (
              <Badge variant="slate" size="sm">
                {attempt.topic}
              </Badge>
            )}
          </div>
          <h1 className="text-base sm:text-lg font-bold text-[#0F1111] dark:text-white">
            Question {currentIndex + 1} of {totalQuestions}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {perQuestionLimit > 0 && (
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold tabular-nums ${
                questionSecondsLeft <= 5
                  ? 'bg-rose-50 text-[#CC0C39] border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800 animate-pulse'
                  : 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-[#FEBD69] dark:border-amber-800'
              }`}
              data-testid="mcq-question-timer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{questionSecondsLeft}s left</span>
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F7F8FA] dark:bg-slate-800 border border-[#D5D9D9] dark:border-slate-700 text-xs font-semibold text-[#0F1111] dark:text-slate-200 tabular-nums">
            <span>Elapsed: {formatElapsed(elapsedSeconds)}</span>
          </div>

          <Button
            variant="primary"
            size="sm"
            icon={Send}
            disabled={isSubmitted || isSubmitting}
            onClick={() => setShowSubmitModal(true)}
          >
            Submit Quiz
          </Button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-[#007185] dark:bg-[#FFD814] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {submitError && <AlertBanner variant="error" message={submitError} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Question Card */}
        <div className="lg:col-span-8 space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-[#007185] dark:text-sky-400">
                Q{currentQuestion.questionOrder || currentIndex + 1} • {currentQuestion.topic || attempt.subject}
              </span>
              <span className="text-xs text-[#565959] dark:text-slate-400">
                {selectedOptionForCurrent
                  ? `Selected: Option ${selectedOptionForCurrent}`
                  : 'Not answered yet'}
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-semibold text-[#0F1111] dark:text-white leading-relaxed mb-5 whitespace-pre-line">
              {currentQuestion.questionText}
            </h2>

            <div className="space-y-3" role="radiogroup" aria-label="Answer options">
              {OPTION_KEYS.map(({ key, field }) => {
                const optionText = currentQuestion[field];
                const isSelected = selectedOptionForCurrent === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isSubmitted || isSubmitting}
                    onClick={() => handleSelectOption(key)}
                    className={`w-full text-left p-3.5 sm:p-4 rounded-lg border transition-all flex items-start gap-3 cursor-pointer disabled:cursor-not-allowed ${
                      isSelected
                        ? 'border-[#007185] bg-[#007185]/10 dark:bg-sky-950/50 dark:border-sky-400 ring-1 ring-[#007185]/40'
                        : 'border-[#D5D9D9] dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 bg-white dark:bg-[#0F141B]/60'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border ${
                        isSelected
                          ? 'bg-[#007185] text-white border-[#007185] dark:bg-sky-500 dark:border-sky-500'
                          : 'bg-[#F0F2F2] text-[#0F1111] border-[#D5D9D9] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600'
                      }`}
                    >
                      {key}
                    </span>
                    <span className="text-sm text-[#0F1111] dark:text-slate-100 leading-relaxed flex-1 pt-0.5">
                      {optionText}
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 text-[#007185] dark:text-sky-400 shrink-0 mt-1" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="secondary"
                size="sm"
                icon={ArrowLeft}
                disabled={currentIndex === 0 || isSubmitting}
                onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
              >
                Previous
              </Button>

              <div className="flex items-center gap-2">
                {currentIndex < totalQuestions - 1 ? (
                  <Button
                    variant="navy"
                    size="sm"
                    iconRight={ArrowRight}
                    disabled={isSubmitting}
                    onClick={() => setCurrentIndex((idx) => Math.min(totalQuestions - 1, idx + 1))}
                  >
                    Next Question
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Send}
                    disabled={isSubmitted || isSubmitting}
                    onClick={() => setShowSubmitModal(true)}
                  >
                    Review &amp; Submit Quiz
                  </Button>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Question Palette Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <Card
            title="Question Palette"
            subtitle={`${answeredCount} of ${totalQuestions} answered`}
          >
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = Boolean(selectedAnswers[q.id]);
                let cls =
                  'bg-[#F7F8FA] text-[#0F1111] border-[#D5D9D9] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 hover:border-slate-400';
                if (isCurrent) {
                  cls =
                    'bg-[#232F3E] text-[#FFD814] border-[#232F3E] dark:bg-[#FFD814] dark:text-[#0F1111] dark:border-[#FFD814] ring-2 ring-[#FF9900]/40';
                } else if (isAnswered) {
                  cls =
                    'bg-emerald-50 text-[#067D62] border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700';
                }
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Question ${idx + 1}${isAnswered ? ' answered' : ' unanswered'}`}
                    className={`h-9 rounded-md border text-xs font-bold transition-all cursor-pointer ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700/80 flex flex-wrap gap-3 text-[11px] text-[#565959] dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#232F3E] dark:bg-[#FFD814]" />
                Current
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-emerald-200 border border-emerald-400 dark:bg-emerald-900" />
                Answered ({answeredCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-slate-200 border border-slate-300 dark:bg-slate-700" />
                Unattempted ({unattemptedCount})
              </span>
            </div>
          </Card>

          <Card>
            <div className="flex items-start gap-2.5 text-xs text-[#565959] dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#067D62] dark:text-emerald-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Final scoring and explanations are computed server-side once you submit. You cannot change answers after submitting.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showSubmitModal}
        onClose={() => setShowSubmitModal(false)}
        onConfirm={executeSubmit}
        title="Submit MCQ Quiz?"
        message={`You have answered ${answeredCount} out of ${totalQuestions} questions (${unattemptedCount} unattempted). Once submitted, answers are locked and your server-side evaluation report will be generated.`}
        confirmLabel="Confirm & Submit"
        cancelLabel="Continue Quiz"
        variant="primary"
        loading={isSubmitting}
      >
        {unattemptedCount > 0 && (
          <div className="flex items-center gap-2 p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-[#FEBD69]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {unattemptedCount} {unattemptedCount === 1 ? 'question has' : 'questions have'} not been answered yet.
            </span>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
