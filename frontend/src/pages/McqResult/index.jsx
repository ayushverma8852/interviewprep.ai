import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  MinusCircle,
  Clock,
  Trophy,
  Target,
  BarChart3,
  RotateCcw,
  ArrowLeft,
  BookOpen,
} from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import MetricCard from '../../components/common/MetricCard';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import AlertBanner from '../../components/common/AlertBanner';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import mcqService from '../../services/mcqService';

const FILTER_TABS = [
  { id: 'ALL', label: 'All Questions' },
  { id: 'CORRECT', label: 'Correct' },
  { id: 'INCORRECT', label: 'Incorrect' },
  { id: 'UNATTEMPTED', label: 'Unattempted' },
];

export default function McqResult() {
  const { attemptId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const reviewSectionRef = useRef(null);

  const initialResult = location.state?.result || null;
  const [result, setResult] = useState(
    initialResult && String(initialResult.attemptId) === String(attemptId)
      ? initialResult
      : null
  );
  const [isLoading, setIsLoading] = useState(!result && Boolean(attemptId));
  const [error, setError] = useState('');
  const [answerFilter, setAnswerFilter] = useState('ALL');

  useEffect(() => {
    if (!attemptId) {
      setIsLoading(false);
      return;
    }
    let mounted = true;
    if (!result) setIsLoading(true);
    setError('');

    mcqService
      .getAttemptById(attemptId)
      .then((data) => {
        if (!mounted) return;
        if (data?.status === 'IN_PROGRESS') {
          navigate(`/mcq-session/${data.attemptId}`, {
            replace: true,
            state: { attempt: data },
          });
          return;
        }
        setResult(data);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err?.message || 'Unable to load MCQ quiz evaluation.');
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [attemptId, navigate]);

  if (isLoading) {
    return (
      <div className="py-16">
        <LoadingSpinner size="lg" label="Loading MCQ evaluation report..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto py-8 space-y-4">
        <AlertBanner variant="error" title="Report Unavailable" message={error} />
        <Link to="/mcq-practice">
          <Button variant="primary" size="sm">
            Back to MCQ Practice
          </Button>
        </Link>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="max-w-2xl mx-auto py-10">
        <EmptyState
          title="No MCQ result selected"
          description="Complete an MCQ practice quiz to inspect accuracy, topic mastery, and detailed explanations."
          action={
            <Link to="/mcq-practice">
              <Button variant="primary" size="sm">
                Start MCQ Practice
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const totalQuestions = result.totalQuestions || 0;
  const correctCount = result.correctCount ?? 0;
  const incorrectCount = result.incorrectCount ?? 0;
  const unattemptedCount = result.unattemptedCount ?? 0;
  const accuracyPct = Math.round(result.accuracy ?? result.score ?? 0);
  const timeTakenSeconds = result.timeTakenSeconds ?? 0;
  const mins = Math.floor(timeTakenSeconds / 60);
  const secs = timeTakenSeconds % 60;
  const formattedTime = `${mins}m ${secs}s`;

  const topicBreakdown = result.topicBreakdown || [];
  const reviewQuestions = result.reviewQuestions || [];

  const filteredReview = reviewQuestions.filter((item) => {
    if (answerFilter === 'CORRECT') return item.isCorrect;
    if (answerFilter === 'INCORRECT') return !item.isCorrect && Boolean(item.selectedOption);
    if (answerFilter === 'UNATTEMPTED') return !item.selectedOption;
    return true;
  });

  const scrollToReview = () => {
    reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${result.subject} MCQ Evaluation Report`}
        description={`${result.difficulty} • ${totalQuestions} Questions${
          result.topic ? ` • Topic: ${result.topic}` : ''
        }`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" icon={BookOpen} onClick={scrollToReview}>
              Review Answers
            </Button>
            <Link to={`/mcq-practice?subject=${encodeURIComponent(result.subject)}`}>
              <Button variant="primary" size="sm" icon={RotateCcw}>
                Practice Again
              </Button>
            </Link>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Accuracy & Score"
          value={`${accuracyPct}%`}
          subtitle={`${correctCount} / ${totalQuestions} marks earned`}
          icon={Trophy}
          color={accuracyPct >= 75 ? 'emerald' : accuracyPct >= 50 ? 'amber' : 'indigo'}
        />
        <MetricCard
          title="Correct Answers"
          value={correctCount}
          subtitle={`${totalQuestions} total questions`}
          icon={CheckCircle2}
          color="emerald"
        />
        <MetricCard
          title="Incorrect / Unattempted"
          value={`${incorrectCount} / ${unattemptedCount}`}
          subtitle={`${incorrectCount} wrong • ${unattemptedCount} skipped`}
          icon={Target}
          color="amber"
        />
        <MetricCard
          title="Time Taken"
          value={formattedTime}
          subtitle={
            result.timeLimitPerQuestionSeconds > 0
              ? `${result.timeLimitPerQuestionSeconds}s limit/question`
              : 'Untimed session'
          }
          icon={Clock}
          color="navy"
        />
      </div>

      {/* Performance Summary + Topic-wise Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card title="Performance Summary" className="lg:col-span-5">
          <div className="space-y-4">
            <p className="text-sm text-[#0F1111] dark:text-slate-200 leading-relaxed">
              {result.performanceSummary ||
                `You answered ${correctCount} out of ${totalQuestions} questions correctly (${accuracyPct}% accuracy).`}
            </p>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-center">
                <div className="text-base font-bold text-[#067D62] dark:text-emerald-300 tabular-nums">
                  {correctCount}
                </div>
                <div className="text-[11px] font-medium text-[#565959] dark:text-slate-400">
                  Correct
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-center">
                <div className="text-base font-bold text-[#CC0C39] dark:text-rose-300 tabular-nums">
                  {incorrectCount}
                </div>
                <div className="text-[11px] font-medium text-[#565959] dark:text-slate-400">
                  Incorrect
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-center">
                <div className="text-base font-bold text-[#0F1111] dark:text-slate-200 tabular-nums">
                  {unattemptedCount}
                </div>
                <div className="text-[11px] font-medium text-[#565959] dark:text-slate-400">
                  Skipped
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card
          title="Topic-Wise Performance"
          subtitle="Accuracy across evaluated quiz concepts"
          className="lg:col-span-7"
        >
          {topicBreakdown.length === 0 ? (
            <p className="text-xs text-[#565959] dark:text-slate-400">
              No topic breakdown recorded.
            </p>
          ) : (
            <div className="space-y-3">
              {topicBreakdown.map((tb) => {
                const pct = Math.round(tb.accuracy ?? 0);
                return (
                  <div key={tb.topic} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[#0F1111] dark:text-white flex items-center gap-1.5">
                        <BarChart3 className="w-3.5 h-3.5 text-[#007185] dark:text-sky-400" />
                        <span>{tb.topic}</span>
                      </span>
                      <span className="text-[#565959] dark:text-slate-300 tabular-nums">
                        {tb.correctCount}/{tb.totalQuestions} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 75
                            ? 'bg-[#067D62]'
                            : pct >= 50
                            ? 'bg-[#007185]'
                            : 'bg-[#CC0C39]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Detailed Answer Review */}
      <div ref={reviewSectionRef}>
        <Card
          title="Review Answers & Explanations"
          subtitle="Inspect your selected option, official answer key, and AI explanation"
          action={
            <div className="flex flex-wrap gap-1.5">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAnswerFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                    answerFilter === tab.id
                      ? 'bg-[#232F3E] text-[#FFD814] border-[#232F3E] dark:bg-[#FFD814] dark:text-[#0F1111]'
                      : 'bg-white dark:bg-[#0F141B] text-[#0F1111] dark:text-slate-300 border-[#D5D9D9] dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
        >
          {filteredReview.length === 0 ? (
            <p className="text-xs text-[#565959] dark:text-slate-400 py-4 text-center">
              No questions match the selected filter.
            </p>
          ) : (
            <div className="space-y-5">
              {filteredReview.map((q) => {
                const isSkipped = !q.selectedOption;
                const isCorrect = Boolean(q.isCorrect);
                const opts = [
                  { key: 'A', text: q.optionA },
                  { key: 'B', text: q.optionB },
                  { key: 'C', text: q.optionC },
                  { key: 'D', text: q.optionD },
                ];

                return (
                  <div
                    key={q.questionId}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#F7F8FA]/60 dark:bg-[#0F141B]/50 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#007185] dark:text-sky-400">
                          Question {q.questionOrder}
                        </span>
                        {q.topic && (
                          <Badge variant="slate" size="sm">
                            {q.topic}
                          </Badge>
                        )}
                      </div>

                      {isCorrect ? (
                        <Badge variant="emerald" size="sm">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Correct</span>
                        </Badge>
                      ) : isSkipped ? (
                        <Badge variant="amber" size="sm">
                          <MinusCircle className="w-3 h-3" />
                          <span>Unattempted</span>
                        </Badge>
                      ) : (
                        <Badge variant="rose" size="sm">
                          <XCircle className="w-3 h-3" />
                          <span>Incorrect</span>
                        </Badge>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-[#0F1111] dark:text-white leading-relaxed whitespace-pre-line">
                      {q.questionText}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {opts.map((opt) => {
                        const isOfficial = q.correctOption === opt.key;
                        const isPicked = q.selectedOption === opt.key;
                        let style =
                          'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202B] text-[#0F1111] dark:text-slate-200';
                        if (isOfficial) {
                          style =
                            'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 dark:border-emerald-700 text-emerald-950 dark:text-emerald-200 font-semibold';
                        } else if (isPicked && !isCorrect) {
                          style =
                            'border-rose-400 bg-rose-50 dark:bg-rose-950/50 dark:border-rose-700 text-rose-950 dark:text-rose-200 font-semibold';
                        }
                        return (
                          <div
                            key={opt.key}
                            className={`p-2.5 rounded-md border text-xs flex items-start justify-between gap-2 ${style}`}
                          >
                            <span>
                              <strong className="mr-1.5">{opt.key}.</strong>
                              {opt.text}
                            </span>
                            {isOfficial && (
                              <span className="text-[10px] font-bold uppercase shrink-0 text-[#067D62] dark:text-emerald-300">
                                Answer
                              </span>
                            )}
                            {isPicked && !isOfficial && (
                              <span className="text-[10px] font-bold uppercase shrink-0 text-[#CC0C39] dark:text-rose-300">
                                Your Pick
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {q.explanation && (
                      <div className="p-3 rounded-md bg-white dark:bg-[#18202B] border border-slate-200 dark:border-slate-700 text-xs text-[#565959] dark:text-slate-300 leading-relaxed">
                        <strong className="text-[#0F1111] dark:text-white mr-1">
                          Explanation:
                        </strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <div className="flex items-center justify-between pt-2">
        <Link to="/">
          <Button variant="secondary" size="sm" icon={ArrowLeft}>
            Back to Dashboard
          </Button>
        </Link>
        <Link to="/history?mode=mcq">
          <Button variant="outline" size="sm">
            View MCQ History
          </Button>
        </Link>
      </div>
    </div>
  );
}
