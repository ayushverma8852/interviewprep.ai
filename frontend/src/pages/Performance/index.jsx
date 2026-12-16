import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  TrendingUp,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  Play,
  FileQuestion,
  Target,
  ListChecks,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useInterview } from '../../context/InterviewContext';
import { useTheme } from '../../context/ThemeContext';
import { historyService } from '../../services/historyService';
import mcqService from '../../services/mcqService';
import PageHeader from '../../components/common/PageHeader';
import MetricCard from '../../components/common/MetricCard';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import AlertBanner from '../../components/common/AlertBanner';
import { SkeletonCard } from '../../components/common/Skeleton';

export default function Performance() {
  const { history } = useInterview();
  const { isDark } = useTheme();
  const [analytics, setAnalytics] = useState(null);
  const [mcqPerformance, setMcqPerformance] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState('');

  useEffect(() => {
    let mounted = true;
    async function loadAnalytics() {
      setIsLoading(true);
      setAnalyticsError('');
      try {
        const [res, mcqRes] = await Promise.all([
          historyService.getPerformanceAnalytics(),
          mcqService.getPerformance().catch(() => null),
        ]);
        if (mounted) {
          setAnalytics(res);
          setMcqPerformance(mcqRes);
        }
      } catch (err) {
        if (mounted) {
          setAnalyticsError(err.message || 'Failed to load performance analytics from backend.');
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    loadAnalytics();
    return () => {
      mounted = false;
    };
  }, [history.length]);

  const completedHistory = history.filter((h) => h.status === 'COMPLETED');
  const totalCompleted = completedHistory.length;
  const inProgressCount = history.filter((h) => h.status === 'IN_PROGRESS').length;
  const scores = completedHistory.map((h) => h.score ?? h.overallScore ?? 0);

  const avgScore =
    analytics?.overallAverageScore !== undefined && totalCompleted > 0
      ? Math.round(analytics.overallAverageScore)
      : totalCompleted > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / totalCompleted)
      : 0;

  const bestScore =
    analytics?.bestScore !== undefined && totalCompleted > 0
      ? analytics.bestScore
      : totalCompleted > 0
      ? Math.max(...scores)
      : 0;

  const totalQuestionsPracticed = completedHistory.reduce(
    (sum, item) => sum + (item.questionCount || 0),
    0
  );

  const trendData =
    analytics?.scoreTrend && analytics.scoreTrend.length > 0
      ? analytics.scoreTrend.map((pt, idx) => ({
          label: pt.date || `#${idx + 1}`,
          technology: pt.technology,
          score: pt.score ?? 0,
        }))
      : [...completedHistory].reverse().map((item, idx) => ({
          label: item.date || `#${idx + 1}`,
          technology: item.technology,
          score: item.score ?? item.overallScore ?? 0,
        }));

  const techPerformance =
    analytics?.technologyPerformance && analytics.technologyPerformance.length > 0
      ? analytics.technologyPerformance.map((t) => ({
          technology: t.technology,
          averageScore: Math.round(t.averageScore || 0),
          interviewsCount: t.interviewsCount || 0,
        }))
      : Object.values(
          completedHistory.reduce((acc, item) => {
            const tech = item.technology || 'Other';
            if (!acc[tech]) {
              acc[tech] = { technology: tech, total: 0, count: 0 };
            }
            acc[tech].total += item.score ?? item.overallScore ?? 0;
            acc[tech].count += 1;
            return acc;
          }, {})
        ).map((entry) => ({
          technology: entry.technology,
          averageScore: Math.round(entry.total / entry.count),
          interviewsCount: entry.count,
        }));

  const strongTopics = analytics?.strongTopics || [];
  const weakTopics = analytics?.weakTopics || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Performance Analytics"
        description="Track score progression, stack-level averages, and topic mastery from evaluated backend sessions."
        actions={
          <Link to="/start-interview">
            <Button variant="primary" size="sm" icon={Play}>
              Start Practice Session
            </Button>
          </Link>
        }
      />

      {analyticsError && <AlertBanner variant="error" message={analyticsError} />}

      {isLoading && !analytics && history.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Average Score"
            value={totalCompleted > 0 ? `${avgScore}%` : '—'}
            subtitle={
              totalCompleted > 0
                ? avgScore >= 75
                  ? 'Above 75% readiness target'
                  : 'Target benchmark: 75%+'
                : 'No completed interviews yet'
            }
            icon={TrendingUp}
            color="indigo"
          />
          <MetricCard
            title="Best Performance"
            value={totalCompleted > 0 ? `${bestScore}%` : '—'}
            subtitle={
              totalCompleted > 0 ? 'Highest completed session score' : 'Complete a session to record'
            }
            icon={Trophy}
            color="amber"
          />
          <MetricCard
            title="Completed Interviews"
            value={totalCompleted}
            subtitle={
              inProgressCount > 0 ? `${inProgressCount} in progress` : 'Evaluated mock rounds'
            }
            icon={CheckCircle2}
            color="emerald"
          />
          <MetricCard
            title="Questions Evaluated"
            value={totalQuestionsPracticed}
            subtitle="Across all completed sessions"
            icon={FileQuestion}
            color="navy"
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card
          className="lg:col-span-7"
          title="Score Progression"
          subtitle="Chronological evaluation scores across completed interviews"
        >
          {trendData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/50 p-6">
              <TrendingUp className="w-6 h-6 text-[#FF9900] mb-2" />
              <p className="text-base font-bold text-[#0F1111] dark:text-white">
                No score history available
              </p>
              <p className="text-xs text-[#565959] dark:text-slate-400 mt-1 max-w-xs">
                Complete your first interview to populate your score trend chart.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 16, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="perfTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={isDark ? '#FF9900' : '#007185'} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={isDark ? '#FF9900' : '#007185'} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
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
                      item?.payload?.technology || 'Score',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke={isDark ? '#FF9900' : '#007185'}
                    strokeWidth={2.5}
                    fill="url(#perfTrendFill)"
                    dot={{ r: 4, fill: isDark ? '#FF9900' : '#007185', stroke: '#fff', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: '#FF9900' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card
          className="lg:col-span-5"
          title="Performance by Technology"
          subtitle="Average score per evaluated stack"
        >
          {techPerformance.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/50 p-6">
              <BarChart3 className="w-6 h-6 text-[#FF9900] mb-2" />
              <p className="text-base font-bold text-[#0F1111] dark:text-white">
                No technology breakdown yet
              </p>
              <p className="text-xs text-[#565959] dark:text-slate-400 mt-1 max-w-xs">
                Scores grouped by technology will appear after completing sessions.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={techPerformance}
                    margin={{ top: 10, right: 12, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#E2E8F0'} vertical={false} />
                    <XAxis dataKey="technology" stroke={isDark ? '#94A3B8' : '#565959'} fontSize={11} tickLine={false} />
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
                        `${val}% (${item?.payload?.interviewsCount || 0} sessions)`,
                        'Average',
                      ]}
                    />
                    <Bar dataKey="averageScore" fill={isDark ? '#FFD814' : '#232F3E'} radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-1.5 text-xs">
                {techPerformance.map((item) => (
                  <div
                    key={item.technology}
                    className="flex items-center justify-between py-1"
                  >
                    <span className="font-semibold text-[#0F1111] dark:text-white">
                      {item.technology}
                    </span>
                    <span className="text-[#565959] dark:text-slate-400 tabular-nums">
                      {item.interviewsCount} session{item.interviewsCount === 1 ? '' : 's'} •{' '}
                      <strong className="text-[#007185] dark:text-[#FFD814]">{item.averageScore}%</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card
          title="Strong Topics"
          subtitle="Topics averaging 75% or higher across evaluated answers"
        >
          {strongTopics.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#565959] dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/40">
              No topics have reached the 75% mastery threshold yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {strongTopics.map((topic, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-[#067D62] dark:text-emerald-400 shrink-0" />
                    <span className="text-xs sm:text-sm font-medium text-[#0F1111] dark:text-white truncate">
                      {topic}
                    </span>
                  </div>
                  <Badge variant="emerald" size="sm">
                    75%+ Avg
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Focus Areas & Recommendations"
          subtitle="Topics averaging below 70% that benefit from targeted review"
        >
          {weakTopics.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#565959] dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/40">
              {totalCompleted === 0
                ? 'Complete mock interviews to identify topics needing additional review.'
                : 'No topics currently below the 70% threshold.'}
            </div>
          ) : (
            <div className="space-y-3">
              {weakTopics.map((topic, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg border border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[#0F1111] dark:text-white flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#FF9900] dark:text-[#FEBD69] shrink-0" />
                      {topic}
                    </span>
                    <Badge variant="amber" size="sm">
                      Below 70%
                    </Badge>
                  </div>
                  <p className="text-xs text-[#565959] dark:text-slate-300 flex items-start gap-1.5 leading-relaxed">
                    <Target className="w-3.5 h-3.5 text-[#007185] dark:text-[#FEBD69] shrink-0 mt-0.5" />
                    <span>
                      Revisit past evaluation model answers for {topic} and schedule a focused practice round.
                    </span>
                  </p>
                </div>
              ))}

              <div className="pt-1 flex justify-end">
                <Link to="/resources">
                  <Button variant="secondary" size="sm">
                    Browse Study Resources
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* MCQ Practice Analytics Section */}
      <Card
        title="MCQ Practice Performance"
        subtitle="Objective quiz scores, accuracy across 12 CS subjects, and concept mastery"
        action={
          <Link to="/mcq-practice">
            <Button variant="primary" size="sm" icon={ListChecks}>
              Practice MCQs
            </Button>
          </Link>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <MetricCard
              title="Quizzes Attempted"
              value={mcqPerformance?.totalQuizzesAttempted ?? 0}
              subtitle={`${mcqPerformance?.completedQuizzes ?? 0} completed`}
              icon={ListChecks}
              color="navy"
            />
            <MetricCard
              title="Average MCQ Score"
              value={
                (mcqPerformance?.completedQuizzes ?? 0) > 0
                  ? `${Math.round(mcqPerformance.averageScore ?? 0)}%`
                  : '—'
              }
              subtitle="Mean percentage score"
              icon={TrendingUp}
              color="blue"
            />
            <MetricCard
              title="Overall Accuracy"
              value={
                (mcqPerformance?.totalQuestionsAnswered ?? 0) > 0
                  ? `${Math.round(mcqPerformance.overallAccuracy ?? 0)}%`
                  : '—'
              }
              subtitle={`${mcqPerformance?.totalCorrectAnswers ?? 0}/${mcqPerformance?.totalQuestionsAnswered ?? 0} correct`}
              icon={CheckCircle2}
              color="emerald"
            />
            <MetricCard
              title="Best MCQ Score"
              value={
                (mcqPerformance?.completedQuizzes ?? 0) > 0
                  ? `${Math.round(mcqPerformance.bestScore ?? 0)}%`
                  : '—'
              }
              subtitle="Top quiz accuracy"
              icon={Trophy}
              color="amber"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                Subject-Wise MCQ Breakdown
              </h4>
              {!mcqPerformance?.subjectPerformance?.length ? (
                <p className="text-xs text-[#565959] dark:text-slate-400 py-4 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                  Complete MCQ quizzes to inspect subject-wise accuracy.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {mcqPerformance.subjectPerformance.map((sp) => {
                    const acc = Math.round(sp.accuracy ?? 0);
                    return (
                      <div key={sp.subject} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-[#0F1111] dark:text-white">{sp.subject}</span>
                          <span className="text-[#565959] dark:text-slate-300 tabular-nums">
                            {acc}% ({sp.attemptsCount} {sp.attemptsCount === 1 ? 'quiz' : 'quizzes'})
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#007185] dark:bg-[#FFD814] rounded-full"
                            style={{ width: `${acc}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                Topic-Wise MCQ Accuracy
              </h4>
              {!mcqPerformance?.topicPerformance?.length ? (
                <p className="text-xs text-[#565959] dark:text-slate-400 py-4 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                  Complete MCQ quizzes to view concept-level accuracy.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {mcqPerformance.topicPerformance.slice(0, 6).map((tp) => {
                    const acc = Math.round(tp.accuracy ?? 0);
                    return (
                      <div key={tp.topic} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-[#0F1111] dark:text-white truncate mr-2">
                            {tp.topic}
                          </span>
                          <span className="text-[#565959] dark:text-slate-300 tabular-nums shrink-0">
                            {tp.correctCount}/{tp.totalQuestions} ({acc}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              acc >= 75
                                ? 'bg-[#067D62]'
                                : acc >= 50
                                ? 'bg-[#007185]'
                                : 'bg-[#CC0C39]'
                            }`}
                            style={{ width: `${acc}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
