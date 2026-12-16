import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  ArrowRight,
  RotateCcw,
  Download,
  ChevronDown,
  ChevronUp,
  Target,
  Check,
  RefreshCw,
  FileText,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useInterview } from '../../context/InterviewContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import analysisService from '../../services/analysisService';
import PageHeader from '../../components/common/PageHeader';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import ProgressBar from '../../components/common/ProgressBar';
import EmptyState from '../../components/common/EmptyState';
import AlertBanner from '../../components/common/AlertBanner';
import AuthenticityAnalysisCard from '../../components/evaluation/AuthenticityAnalysisCard';

export default function Evaluation() {
  const { latestEvaluation, fetchAndLoadEvaluation } = useInterview();
  const { isDark } = useTheme();
  const { toast } = useToast();
  const evaluation = latestEvaluation;

  const [expandedQuestions, setExpandedQuestions] = useState({ 0: true });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [authenticityByIndex, setAuthenticityByIndex] = useState({});
  const [analyzingIndex, setAnalyzingIndex] = useState(null);

  const handleAnalyzeAnswerAuthenticity = async (idx, rev) => {
    const text = (rev?.candidateAnswer || '').trim();
    if (!text) {
      toast.info('No submitted answer text available for this question.');
      return;
    }
    setAnalyzingIndex(idx);
    try {
      const result = await analysisService.analyzeFull({
        text,
        questionText: rev.questionText,
        technology: evaluation.technology,
        interviewId: evaluation?.backendInterviewId || evaluation?.id || null,
        questionId: rev.questionId || null,
        saveToHistory: true,
      });
      setAuthenticityByIndex((prev) => ({ ...prev, [idx]: { data: result } }));
    } catch (err) {
      setAuthenticityByIndex((prev) => ({
        ...prev,
        [idx]: { error: err?.message || 'Unable to run authenticity analysis right now.' },
      }));
    } finally {
      setAnalyzingIndex(null);
    }
  };

  const toggleAccordion = (idx) => {
    setExpandedQuestions((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }));
  };

  const setAllExpanded = (expanded) => {
    const next = {};
    (evaluation?.questionReviews || []).forEach((_, idx) => {
      next[idx] = expanded;
    });
    setExpandedQuestions(next);
  };

  const handleRefreshEvaluation = async () => {
    const interviewId = evaluation?.backendInterviewId || evaluation?.id;
    if (!interviewId) {
      setRefreshError('No interview ID found to refresh evaluation.');
      return;
    }

    setIsRefreshing(true);
    setRefreshError('');
    try {
      await fetchAndLoadEvaluation({ id: interviewId, backendInterviewId: interviewId });
      toast.success('Evaluation report refreshed from backend.');
    } catch (err) {
      setRefreshError(err.message || 'Failed to refresh evaluation from backend.');
    } finally {
      setIsRefreshing(false);
    }
  };

  if (!evaluation) {
    return (
      <div className="max-w-lg mx-auto py-10">
        <EmptyState
          icon={FileText}
          title="No evaluation report selected"
          description="Complete a mock interview session or select a completed session from Interview History to view its evaluation report."
          action={
            <div className="flex items-center gap-3">
              <Link to="/history">
                <Button variant="secondary" size="sm">
                  Interview History
                </Button>
              </Link>
              <Link to="/start-interview">
                <Button variant="primary" size="sm">
                  Start Interview
                </Button>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const score = evaluation.overallScore || 0;
  const reviews = evaluation.questionReviews || [];
  const scoreColor =
    score >= 75 ? '#1A3C30' : score >= 50 ? '#C86D3B' : '#D9822B';

  const topicAgg = reviews.reduce((acc, rev) => {
    const topic = rev.topic || evaluation.technology || 'General';
    if (!acc[topic]) acc[topic] = { total: 0, count: 0 };
    acc[topic].total += rev.score ?? 0;
    acc[topic].count += 1;
    return acc;
  }, {});

  const strongTopics = [];
  const weakTopics = [];
  Object.entries(topicAgg).forEach(([topic, data]) => {
    const avg = data.total / data.count;
    if (avg >= 75) strongTopics.push(topic);
    else if (avg < 70) weakTopics.push(topic);
  });

  const chartData = reviews.map((rev, idx) => ({
    label: `Q${rev.questionNumber || idx + 1}`,
    topic: rev.topic,
    score: rev.score ?? 0,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interview Evaluation Report"
        description={`${evaluation.technology || 'Technical'} • ${
          evaluation.difficulty || 'Intermediate'
        } • ${evaluation.interviewType || 'Technical'} • ${evaluation.date || ''}`}
        badge={
          <Badge variant="emerald" dot>
            Completed Evaluation
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              loading={isRefreshing}
              onClick={handleRefreshEvaluation}
            >
              Refresh
            </Button>
            <Link to="/start-interview">
              <Button variant="secondary" size="sm" icon={RotateCcw}>
                Practice Again
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              icon={Download}
              onClick={() => window.print()}
            >
              Export / Print
            </Button>
          </div>
        }
      />

      {refreshError && <AlertBanner variant="error" message={refreshError} />}

      {/* Overall Scorecard & Criteria */}
      <div className="bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700 p-6 shadow-card">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-4 flex flex-col items-center justify-center md:border-r border-slate-200 dark:border-slate-700 pb-6 md:pb-0 md:pr-6 border-b md:border-b-0">
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="#E5E7EB"
                  className="dark:stroke-[#0F141B]"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke={isDark ? '#FFD814' : scoreColor}
                  strokeWidth="8"
                  strokeDasharray={`${(score / 100) * 251.2} 251.2`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute flex flex-col items-center justify-center">
                <span className="text-4xl font-extrabold text-[#0F1111] dark:text-white tabular-nums">
                  {score}
                </span>
                <span className="text-[10px] font-semibold text-[#565959] dark:text-slate-400 uppercase tracking-wider">
                  / 100
                </span>
              </div>
            </div>

            <div className="mt-3">
              <Badge
                variant={
                  score >= 85
                    ? 'emerald'
                    : score >= 70
                    ? 'brand'
                    : score >= 50
                    ? 'amber'
                    : 'rose'
                }
              >
                {evaluation.grade || 'Evaluated'}
              </Badge>
            </div>
            <p className="text-xs text-[#565959] dark:text-slate-400 mt-1.5 text-center">
              Evaluated by {evaluation.aiModelUsed || 'AI Service'}
            </p>
          </div>

          <div className="md:col-span-8 space-y-4">
            <div>
              <h2 className="text-xl font-bold text-[#0F1111] dark:text-white">
                Evaluation Criteria Breakdown
              </h2>
              <p className="text-xs text-[#565959] dark:text-slate-400 mt-0.5">
                Averaged across {reviews.length} evaluated question{reviews.length === 1 ? '' : 's'}.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {(evaluation.detailedMetrics || []).map((metric, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg border border-[#D5D9D9] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B]/60 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F1111] dark:text-white">
                      {metric.name}
                    </span>
                    <span className="font-bold text-[#007185] dark:text-[#FFD814] tabular-nums">
                      {metric.score}%
                    </span>
                  </div>
                  <ProgressBar
                    value={metric.score}
                    max={100}
                    color={metric.score >= 75 ? 'emerald' : metric.score >= 50 ? 'brand' : 'amber'}
                    size="sm"
                    showLabel={false}
                  />
                  <p className="text-[11px] text-[#565959] dark:text-slate-400">
                    {metric.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {chartData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <Card
            className="lg:col-span-7"
            title="Question Score Distribution"
            subtitle="Scores achieved across individual interview prompts"
          >
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#E2E8F0'} vertical={false} />
                  <XAxis dataKey="label" stroke={isDark ? '#94A3B8' : '#565959'} fontSize={11} tickLine={false} />
                  <YAxis domain={[0, 100]} stroke={isDark ? '#94A3B8' : '#565959'} fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#131921',
                      border: '1px solid rgba(255, 216, 20, 0.35)',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                    formatter={(val, _name, item) => [
                      `${val}%`,
                      item?.payload?.topic || 'Score',
                    ]}
                  />
                  <Bar dataKey="score" fill={isDark ? '#FF9900' : '#007185'} radius={[6, 6, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card
            className="lg:col-span-5"
            title="Topic & Study Recommendations"
            subtitle="Derived from this session's AI topic scores"
          >
            <div className="space-y-4 text-xs">
              <div>
                <span className="font-semibold text-[#0F1111] dark:text-white block mb-1.5">
                  Strong Topics (75%+)
                </span>
                {strongTopics.length === 0 ? (
                  <p className="text-[#565959] dark:text-slate-400">
                    No topics exceeded 75% in this round.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {strongTopics.map((t) => (
                      <Badge key={t} variant="emerald" size="sm">
                        {t}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <span className="font-semibold text-[#0F1111] dark:text-white block mb-1.5">
                  Weak Topics &amp; Recommended Study
                </span>
                {weakTopics.length === 0 ? (
                  <p className="text-[#565959] dark:text-slate-400">
                    All topics in this session scored 70% or above.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {weakTopics.map((t) => (
                        <Badge key={t} variant="amber" size="sm">
                          {t}
                        </Badge>
                      ))}
                    </div>
                    <Link
                      to={`/resources?category=${encodeURIComponent(
                        evaluation.technology || 'Java'
                      )}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#007185] dark:text-sky-400 hover:underline pt-1"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Review {evaluation.technology} Study Guides</span>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card title="Key Strengths" subtitle="Concepts and explanations demonstrated well">
          <ul className="space-y-2.5">
            {(evaluation.strengths || []).map((strength, idx) => (
              <li
                key={idx}
                className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 flex items-start gap-2.5 text-xs text-[#0F1111] dark:text-slate-100 leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 text-[#067D62] dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{strength}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Areas for Improvement" subtitle="Missing concepts or depth to reinforce">
          <ul className="space-y-2.5">
            {(evaluation.areasForImprovement || []).map((area, idx) => (
              <li
                key={idx}
                className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 flex items-start gap-2.5 text-xs text-[#0F1111] dark:text-slate-100 leading-relaxed"
              >
                <AlertTriangle className="w-4 h-4 text-[#FF9900] dark:text-[#FEBD69] shrink-0 mt-0.5" />
                <span>{area}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#0F1111] dark:text-white">
              Section 1: Technical Answer Evaluation ({reviews.length})
            </h2>
            <p className="text-xs text-[#565959] dark:text-slate-400 mt-0.5">
              Compare your submitted answer against AI rubric scores and benchmark model answers.
            </p>
          </div>
          <div className="flex items-center gap-2 no-print">
            <Button variant="secondary" size="sm" onClick={() => setAllExpanded(true)}>
              Expand All
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setAllExpanded(false)}>
              Collapse All
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          {reviews.map((rev, idx) => {
            const isExpanded = Boolean(expandedQuestions[idx]);
            return (
              <div
                key={idx}
                className="bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700 shadow-card overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleAccordion(idx)}
                  aria-expanded={isExpanded}
                  className="w-full p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:bg-[#F7FAFA] dark:hover:bg-[#232F3E]/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-md bg-[#232F3E] dark:bg-[#FF9900] text-[#FFD814] dark:text-[#0F1111] font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                      Q{rev.questionNumber || idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-[#565959] dark:text-slate-400">
                        <span className="text-[#007185] dark:text-[#FEBD69] font-semibold">
                          {rev.topic}
                        </span>
                        <span>•</span>
                        <span>{rev.difficulty || evaluation.difficulty}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#0F1111] dark:text-white mt-0.5 line-clamp-1">
                        {rev.questionText}
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <Badge
                      variant={
                        rev.score >= 75 ? 'emerald' : rev.score >= 50 ? 'brand' : 'amber'
                      }
                      className="tabular-nums"
                    >
                      {rev.score} / 100
                    </Badge>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 opacity-55" />
                    ) : (
                      <ChevronDown className="w-4 h-4 opacity-55" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-5 pb-5 pt-4 border-t border-slate-200 dark:border-slate-700 space-y-4">
                    <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/60 border border-[#D5D9D9] dark:border-slate-700 text-xs">
                      <span className="font-bold uppercase tracking-wider text-[10px] text-[#007185] dark:text-[#FFD814] block mb-1">
                        Question Prompt
                      </span>
                      <p className="text-[#0F1111] dark:text-slate-100 leading-relaxed">
                        {rev.questionText}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <span className="text-xs font-semibold text-[#0F1111] dark:text-white block">
                          Your Submitted Answer
                        </span>
                        <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700 text-xs text-[#0F1111] dark:text-slate-100 leading-relaxed whitespace-pre-wrap h-full">
                          {rev.candidateAnswer || 'No answer submitted.'}
                        </div>
                      </div>

                      {rev.sampleIdealAnswer && (
                        <div className="space-y-1.5">
                          <span className="text-xs font-semibold text-[#007185] dark:text-[#FFD814] flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            Ideal Benchmark Answer
                          </span>
                          <div className="p-3.5 rounded-lg bg-[#131921] text-slate-100 border border-slate-700 text-xs leading-relaxed h-full">
                            {rev.sampleIdealAnswer}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
                      {[
                        { label: 'Correctness', val: rev.correctnessScore ?? 0 },
                        { label: 'Relevance', val: rev.relevanceScore ?? 0 },
                        { label: 'Completeness', val: rev.completenessScore ?? 0 },
                        { label: 'Overall', val: rev.score ?? 0 },
                      ].map((m) => (
                        <div
                          key={m.label}
                          className="p-2.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/60 border border-[#D5D9D9] dark:border-slate-700"
                        >
                          <span className="text-[#565959] dark:text-slate-400 block text-[11px]">
                            {m.label}
                          </span>
                          <span className="font-bold text-[#0F1111] dark:text-[#FFD814] tabular-nums">
                            {m.val} / 100
                          </span>
                        </div>
                      ))}
                    </div>

                    {((rev.strengths && rev.strengths.length > 0) ||
                      (rev.weaknesses && rev.weaknesses.length > 0)) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {rev.strengths && rev.strengths.length > 0 && (
                          <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 space-y-1">
                            <span className="font-semibold text-emerald-900 dark:text-emerald-300 block">
                              Strengths
                            </span>
                            <ul className="list-disc pl-4 space-y-0.5 text-emerald-900 dark:text-emerald-200">
                              {rev.strengths.map((s, sIdx) => (
                                <li key={sIdx}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {rev.weaknesses && rev.weaknesses.length > 0 && (
                          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/70 space-y-1">
                            <span className="font-semibold text-[#92400E] dark:text-[#FEBD69] block">
                              Weaknesses
                            </span>
                            <ul className="list-disc pl-4 space-y-0.5 text-[#0F1111] dark:text-slate-200">
                              {rev.weaknesses.map((w, wIdx) => (
                                <li key={wIdx}>{w}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {rev.improvements && rev.improvements.length > 0 && (
                      <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/60 border border-[#D5D9D9] dark:border-slate-700 text-xs text-[#0F1111] dark:text-slate-100 space-y-1">
                        <span className="font-semibold flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5 text-[#007185] dark:text-[#FFD814]" />
                          Suggested Improvements
                        </span>
                        <ul className="list-disc pl-5 space-y-0.5 opacity-85">
                          {rev.improvements.map((imp, iIdx) => (
                            <li key={iIdx}>{imp}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {((rev.matchedKeywords && rev.matchedKeywords.length > 0) ||
                      (rev.missedKeywords && rev.missedKeywords.length > 0)) && (
                      <div className="space-y-1.5">
                        <span className="text-xs font-semibold text-[#0F1111] dark:text-white block">
                          Concept Coverage
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(rev.matchedKeywords || []).map((kw, kIdx) => (
                            <span
                              key={`m-${kIdx}`}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-emerald-50 dark:bg-emerald-950/50 text-[#067D62] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                            >
                              <Check className="w-3 h-3 text-[#067D62]" />
                              {kw}
                            </span>
                          ))}
                          {(rev.missedKeywords || []).map((kw, kIdx) => (
                            <span
                              key={`x-${kIdx}`}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-rose-50 dark:bg-rose-950/50 text-[#CC0C39] dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                            >
                              <span>×</span>
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/60 border border-[#007185]/25 text-xs text-[#0F1111] dark:text-slate-100">
                      <span className="font-semibold text-[#007185] dark:text-[#FFD814] block mb-1">
                        AI Evaluator Feedback
                      </span>
                      <p className="leading-relaxed">{rev.feedback}</p>
                    </div>

                    {/* Section 2: Answer Authenticity Analysis */}
                    <AuthenticityAnalysisCard
                      candidateAnswer={rev.candidateAnswer}
                      analysisData={authenticityByIndex[idx]?.data || rev.authenticityAnalysis || null}
                      analysisError={authenticityByIndex[idx]?.error || ''}
                      isAnalyzing={analyzingIndex === idx}
                      onRunAnalysis={() => handleAnalyzeAnswerAuthenticity(idx, rev)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-card no-print">
        <div>
          <h3 className="text-base font-bold text-[#0F1111] dark:text-white">
            Next Steps
          </h3>
          <p className="text-xs text-[#565959] dark:text-slate-400 mt-0.5">
            Review longitudinal score trends in Performance or revisit past sessions in History.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/history">
            <Button variant="secondary" size="sm">
              Interview History
            </Button>
          </Link>
          <Link to="/performance">
            <Button variant="primary" size="sm" iconRight={ArrowRight}>
              View Performance
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
