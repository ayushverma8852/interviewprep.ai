import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Play,
  CheckCircle2,
  Trophy,
  Layers,
  TrendingUp,
  ArrowRight,
  FileText,
  ExternalLink,
  AlertTriangle,
  Plus,
  Check,
  SlidersHorizontal,
  Sparkles,
  ListChecks,
  Target,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useInterview } from '../../context/InterviewContext';
import { useTheme } from '../../context/ThemeContext';
import { checkAiServiceStatus } from '../../services/aiService';
import { historyService } from '../../services/historyService';
import mcqService from '../../services/mcqService';
import MetricCard from '../../components/common/MetricCard';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import AlertBanner from '../../components/common/AlertBanner';
import EmptyState from '../../components/common/EmptyState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import HorizontalSlider from '../../components/common/HorizontalSlider';
import { SkeletonCard } from '../../components/common/Skeleton';

const CATEGORY_SLIDE_TABS = [
  { id: 'All', label: 'All Practice Tracks' },
  { id: 'Java', label: 'Java & JVM' },
  { id: 'Python', label: 'Python & Async' },
  { id: 'JavaScript', label: 'JavaScript ES6+' },
  { id: 'React', label: 'React Architecture' },
  { id: 'Spring Boot', label: 'Spring Boot APIs' },
  { id: 'SQL', label: 'SQL & Indexing' },
  { id: 'Technical', label: 'Technical Round' },
  { id: 'HR', label: 'HR & Behavioral' },
  { id: 'Mixed', label: 'Mixed Simulation' },
];

const SLIDE_TRACK_CARDS = [
  {
    id: 'java-core',
    tech: 'Java',
    format: 'Technical',
    defaultDifficulty: 'Intermediate',
    badge: 'Top Track',
    tagText: 'Backend & JVM',
    title: 'Java Core, Concurrency & JVM Memory Internals',
    questions: 5,
    duration: '~15 min',
    image: '/images/track-systems.jpg',
    linkText: 'Configure Java round',
  },
  {
    id: 'python-async',
    tech: 'Python',
    format: 'Technical',
    defaultDifficulty: 'Intermediate',
    badge: 'AI Focus',
    tagText: 'Async & Core',
    title: 'Python GIL, Decorators, Generators & Data Structures',
    questions: 5,
    duration: '~15 min',
    image: '/images/track-python.jpg',
    linkText: 'Configure Python round',
  },
  {
    id: 'react-hooks',
    tech: 'React',
    format: 'Technical',
    defaultDifficulty: 'Intermediate',
    badge: 'Frontend',
    tagText: 'UI Architecture',
    title: 'React Virtual DOM, Hooks Lifecycle & State Patterns',
    questions: 5,
    duration: '~15 min',
    image: '/images/hero-studio.jpg',
    linkText: 'Configure React round',
  },
  {
    id: 'spring-security',
    tech: 'Spring Boot',
    format: 'Technical',
    defaultDifficulty: 'Advanced',
    badge: 'Enterprise',
    tagText: 'REST & JWT',
    title: 'Spring Boot REST APIs, Security Filters & JPA Tuning',
    questions: 5,
    duration: '~20 min',
    image: '/images/track-systems.jpg',
    linkText: 'Configure Spring Boot round',
  },
  {
    id: 'sql-tuning',
    tech: 'SQL',
    format: 'Technical',
    defaultDifficulty: 'Intermediate',
    badge: 'Data Track',
    tagText: 'ACID & Indexes',
    title: 'SQL Query Optimization, B-Tree Indexing & Joins',
    questions: 5,
    duration: '~15 min',
    image: '/images/track-database.jpg',
    linkText: 'Configure SQL round',
  },
  {
    id: 'js-runtime',
    tech: 'JavaScript',
    format: 'Technical',
    defaultDifficulty: 'Beginner',
    badge: 'Foundations',
    tagText: 'Event Loop',
    title: 'JavaScript Closures, Promises & Microtask Queue',
    questions: 5,
    duration: '~12 min',
    image: '/images/auth-showcase.jpg',
    linkText: 'Configure JS round',
  },
  {
    id: 'behavioral-hr',
    tech: 'Java',
    format: 'HR',
    defaultDifficulty: 'Intermediate',
    badge: 'STAR Method',
    tagText: 'HR & Leadership',
    title: 'Behavioral & Engineering Ownership STAR Simulation',
    questions: 5,
    duration: '~15 min',
    image: '/images/auth-showcase.jpg',
    linkText: 'Configure HR round',
  },
];

const RESOURCE_SLIDE_ITEMS = [
  {
    title: 'Dev.java & Oracle Collections Reference',
    subtitle: 'JVM, OOP, HashMap Internals & Concurrency',
    category: 'Java',
    badge: 'Official Docs',
    source: 'Oracle / Dev.java',
    image: '/images/track-systems.jpg',
  },
  {
    title: 'Python 3 Tutorial & Asyncio Runtime Guide',
    subtitle: 'Coroutines, GIL, Decorators & Type Hints',
    category: 'Python',
    badge: 'Core Guide',
    source: 'Python.org',
    image: '/images/track-python.jpg',
  },
  {
    title: 'React Docs & Hooks Synchronization Patterns',
    subtitle: 'Rendering, State Management & Effect Safety',
    category: 'React',
    badge: 'Official Docs',
    source: 'react.dev',
    image: '/images/hero-studio.jpg',
  },
  {
    title: 'Spring.io Security, REST & Data JPA Guides',
    subtitle: 'JWT Filters, Transactions & Boot Architecture',
    category: 'Spring Boot',
    badge: 'Backend Guide',
    source: 'Spring.io',
    image: '/images/track-systems.jpg',
  },
  {
    title: 'MDN JavaScript Concurrency & Event Loop',
    subtitle: 'Call Stack, Microtasks & Closures Deep Dive',
    category: 'JavaScript',
    badge: 'Web Docs',
    source: 'MDN Web Docs',
    image: '/images/auth-showcase.jpg',
  },
  {
    title: 'MySQL & Relational Query Optimization Docs',
    subtitle: 'B-Tree Indexes, EXPLAIN Plans & Transactions',
    category: 'SQL',
    badge: 'Database Docs',
    source: 'MySQL Docs',
    image: '/images/track-database.jpg',
  },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isDark } = useTheme();
  const { history, isHistoryLoading, startInterview, fetchAndLoadEvaluation, resumeInterview } =
    useInterview();

  const [summary, setSummary] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [mcqPerformance, setMcqPerformance] = useState(null);
  const [isMetricsLoading, setIsMetricsLoading] = useState(true);
  const [aiStatus, setAiStatus] = useState(null);
  const [actionError, setActionError] = useState('');

  // Amazon Facet & Category Slide Filter State
  const [activeDepartment, setActiveDepartment] = useState('All');
  const [difficultyFilter, setDifficultyFilter] = useState('All');
  const [formatFilter, setFormatFilter] = useState('All');

  // Quick Launch Strip state
  const [tech, setTech] = useState('Java');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [questionCount, setQuestionCount] = useState(5);
  const [interviewType, setInterviewType] = useState('Technical');
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    let mounted = true;
    setIsMetricsLoading(true);
    checkAiServiceStatus().then((res) => {
      if (mounted) setAiStatus(res);
    });

    Promise.allSettled([
      historyService.getPerformanceSummary(),
      historyService.getPerformanceAnalytics(),
      mcqService.getPerformance(),
    ]).then(([sumRes, anaRes, mcqRes]) => {
      if (!mounted) return;
      if (sumRes.status === 'fulfilled' && sumRes.value) setSummary(sumRes.value);
      if (anaRes.status === 'fulfilled' && anaRes.value) setAnalytics(anaRes.value);
      if (mcqRes.status === 'fulfilled' && mcqRes.value) setMcqPerformance(mcqRes.value);
      setIsMetricsLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [history.length]);

  const completedHistory = history.filter((h) => h.status === 'COMPLETED');
  const inProgressSession = history.find((h) => h.status === 'IN_PROGRESS');

  const completedCount =
    summary?.completedInterviews !== undefined
      ? Number(summary.completedInterviews)
      : completedHistory.length;

  const totalSessions =
    summary?.totalInterviews !== undefined
      ? Number(summary.totalInterviews)
      : history.length;

  const avgScore =
    summary?.averageScore !== undefined && completedCount > 0
      ? Math.round(summary.averageScore)
      : completedHistory.length > 0
      ? Math.round(
          completedHistory.reduce((acc, h) => acc + (h.score ?? h.overallScore ?? 0), 0) /
            completedHistory.length
        )
      : 0;

  const bestScore =
    summary?.bestScore !== undefined && completedCount > 0
      ? summary.bestScore
      : completedHistory.length > 0
      ? Math.max(...completedHistory.map((h) => h.score ?? h.overallScore ?? 0))
      : 0;

  const technologiesCount = summary?.technologyAverageScores
    ? Object.keys(summary.technologyAverageScores).length
    : new Set(completedHistory.map((h) => h.technology).filter(Boolean)).size;

  const strongTopics = analytics?.strongTopics || [];
  const weakTopics = analytics?.weakTopics || [];

  const trendData = [...completedHistory]
    .reverse()
    .slice(-8)
    .map((item, idx) => ({
      session: `#${idx + 1}`,
      date: item.date,
      technology: item.technology,
      score: item.score ?? item.overallScore ?? 0,
    }));

  const recentRecords = history.slice(0, 5);

  const visibleTrackCards = useMemo(() => {
    const filtered = SLIDE_TRACK_CARDS.filter((card) => {
      const matchesDept =
        activeDepartment === 'All' ||
        card.tech === activeDepartment ||
        card.format === activeDepartment;
      const matchesDiff =
        difficultyFilter === 'All' || card.defaultDifficulty === difficultyFilter;
      const matchesFormat =
        formatFilter === 'All' || card.format === formatFilter;
      return matchesDept && matchesDiff && matchesFormat;
    });
    return filtered.length > 0 ? filtered : SLIDE_TRACK_CARDS;
  }, [activeDepartment, difficultyFilter, formatFilter]);

  const handleSelectSlideTab = (tabId) => {
    setActiveDepartment(tabId);
    if (['Java', 'Python', 'JavaScript', 'React', 'Spring Boot', 'SQL'].includes(tabId)) {
      setTech(tabId);
    } else if (['Technical', 'HR', 'Mixed'].includes(tabId)) {
      setInterviewType(tabId);
      setFormatFilter(tabId);
    } else if (tabId === 'All') {
      setDifficultyFilter('All');
      setFormatFilter('All');
    }
  };

  const handleQuickCardLaunch = async (card) => {
    if (isStarting) return;
    setIsStarting(true);
    setActionError('');
    try {
      await startInterview({
        technology: card.tech,
        difficulty: card.defaultDifficulty,
        questionCount: card.questions,
        interviewType: card.format,
      });
      navigate('/interview-session');
    } catch (err) {
      setActionError(err.message || 'Failed to launch interview session.');
    } finally {
      setIsStarting(false);
    }
  };

  const handleStartInterview = async (e) => {
    e.preventDefault();
    const count = Number(questionCount);
    if (!tech || !difficulty || !interviewType || count < 1 || count > 15) {
      setActionError('Please select valid interview configuration options.');
      return;
    }

    setIsStarting(true);
    setActionError('');
    try {
      await startInterview({
        technology: tech,
        difficulty,
        questionCount: count,
        interviewType,
      });
      navigate('/interview-session');
    } catch (err) {
      setActionError(err.message || 'Failed to start interview session.');
    } finally {
      setIsStarting(false);
    }
  };

  const handleOpenRecord = async (item) => {
    setActionError('');
    try {
      if (item.status === 'IN_PROGRESS') {
        await resumeInterview(item.id);
        navigate('/interview-session');
        return;
      }
      await fetchAndLoadEvaluation(item);
      navigate('/evaluation');
    } catch (err) {
      setActionError(err.message || 'Failed to open interview record.');
    }
  };

  const firstName = user?.name ? user.name.split(' ')[0] : 'Candidate';

  const getTechPracticeStats = (stack) => {
    const matches = completedHistory.filter((item) => item.technology === stack);
    if (matches.length === 0) return null;
    const avg = Math.round(
      matches.reduce((sum, item) => sum + (item.score ?? item.overallScore ?? 0), 0) /
        matches.length
    );
    return { count: matches.length, avg };
  };

  return (
    <div className="space-y-4">
      {/* Row 1: Amazon-Style Horizontal Sliding Category Pill Carousel */}
      <section
        aria-label="Practice track category carousel"
        className="bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700/80 p-2.5 shadow-card"
      >
        <HorizontalSlider
          scrollAmount={280}
          arrowSize="sm"
          ariaLabel="Category slide tabs"
          trackClassName="gap-2 py-0.5"
        >
          {CATEGORY_SLIDE_TABS.map((tab) => {
            const isActive = activeDepartment === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectSlideTab(tab.id)}
                className={`px-3.5 py-2 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#007185] bg-[#EDFDFF] text-[#0F1111] ring-1 ring-[#007185] dark:border-[#FFD814] dark:bg-[#232F3E] dark:text-[#FFD814] dark:ring-[#FFD814]'
                    : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] text-[#0F1111] dark:text-slate-200 hover:bg-[#F7FAFA] dark:hover:bg-[#232F3E]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </HorizontalSlider>
      </section>

      {/* Row 2: 2-Column Catalog Band (Left Facets + Hero, KPIs & Featured Tracks) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Amazon Department & Filter Rail */}
        <aside className="lg:col-span-3 xl:col-span-2 lg:sticky lg:top-[152px] bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700/80 p-4 space-y-4 shadow-card">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-700">
            <span className="text-xs font-bold text-[#0F1111] dark:text-white flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#007185] dark:text-[#FEBD69]" />
              <span>Filters &amp; Stacks</span>
            </span>
            {(activeDepartment !== 'All' || difficultyFilter !== 'All' || formatFilter !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setActiveDepartment('All');
                  setDifficultyFilter('All');
                  setFormatFilter('All');
                }}
                className="text-[11px] font-semibold text-[#007185] dark:text-sky-400 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {/* Department Radio Group */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-[#0F1111] dark:text-white mb-2">Department</h3>
            {['All', 'Java', 'Python', 'JavaScript', 'React', 'Spring Boot', 'SQL'].map((dept) => {
              const checked = activeDepartment === dept;
              return (
                <label
                  key={dept}
                  className="flex items-center gap-2 text-xs text-[#0F1111]/90 dark:text-slate-300 hover:text-[#C7511F] dark:hover:text-[#FFD814] cursor-pointer py-0.5"
                >
                  <input
                    type="radio"
                    name="dashDepartment"
                    checked={checked}
                    onChange={() => handleSelectSlideTab(dept)}
                    className="accent-[#007185] dark:accent-[#FF9900] cursor-pointer"
                  />
                  <span className={checked ? 'font-bold text-[#0F1111] dark:text-[#FFD814]' : ''}>
                    {dept === 'All' ? 'All Stacks' : dept}
                  </span>
                </label>
              );
            })}
          </div>

          {/* Difficulty Facet */}
          <div className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-700">
            <h3 className="text-xs font-bold text-[#0F1111] dark:text-white mb-2">
              Difficulty Level
            </h3>
            {['All', 'Beginner', 'Intermediate', 'Advanced'].map((level) => {
              const checked = difficultyFilter === level;
              return (
                <label
                  key={level}
                  className="flex items-center gap-2 text-xs text-[#0F1111]/90 dark:text-slate-300 hover:text-[#C7511F] dark:hover:text-[#FFD814] cursor-pointer py-0.5"
                >
                  <input
                    type="radio"
                    name="dashDifficulty"
                    checked={checked}
                    onChange={() => {
                      setDifficultyFilter(level);
                      if (level !== 'All') setDifficulty(level);
                    }}
                    className="accent-[#007185] dark:accent-[#FF9900] cursor-pointer"
                  />
                  <span className={checked ? 'font-bold text-[#0F1111] dark:text-[#FFD814]' : ''}>
                    {level === 'All' ? 'All Levels' : level}
                  </span>
                </label>
              );
            })}
          </div>

          {/* Interview Round Format */}
          <div className="space-y-1.5 pt-3 border-t border-slate-200 dark:border-slate-700">
            <h3 className="text-xs font-bold text-[#0F1111] dark:text-white mb-2">
              Interview Format
            </h3>
            {['All', 'Technical', 'HR', 'Mixed'].map((fmt) => {
              const checked = formatFilter === fmt;
              return (
                <label
                  key={fmt}
                  className="flex items-center gap-2 text-xs text-[#0F1111]/90 dark:text-slate-300 hover:text-[#C7511F] dark:hover:text-[#FFD814] cursor-pointer py-0.5"
                >
                  <input
                    type="radio"
                    name="dashFormat"
                    checked={checked}
                    onChange={() => {
                      setFormatFilter(fmt);
                      if (fmt !== 'All') setInterviewType(fmt);
                    }}
                    className="accent-[#007185] dark:accent-[#FF9900] cursor-pointer"
                  />
                  <span className={checked ? 'font-bold text-[#0F1111] dark:text-[#FFD814]' : ''}>
                    {fmt === 'All' ? 'All Formats' : `${fmt} Round`}
                  </span>
                </label>
              );
            })}
          </div>

          {/* Candidate Snapshot */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2 text-xs">
            <h3 className="text-xs font-bold text-[#0F1111] dark:text-white">Your Progress</h3>
            <div className="flex items-center justify-between text-[#565959] dark:text-slate-400">
              <span>Completed</span>
              <span className="font-bold text-[#0F1111] dark:text-white tabular-nums">
                {completedCount}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#565959] dark:text-slate-400">
              <span>Avg Score</span>
              <span className="font-bold text-[#067D62] dark:text-emerald-400 tabular-nums">
                {completedCount > 0 ? `${avgScore}%` : '—'}
              </span>
            </div>
            <Link
              to="/performance"
              className="block pt-1 text-[11px] font-semibold text-[#007185] dark:text-sky-400 hover:underline"
            >
              Inspect full analytics &rsaquo;
            </Link>
          </div>
        </aside>

        {/* Right Main Marketplace Workspace */}
        <div className="lg:col-span-9 xl:col-span-10 space-y-5 min-w-0">
          {/* Compact Amazon Hero Banner + Inline Quick-Launch Bar */}
          <section className="relative overflow-hidden rounded-lg bg-[#131921] text-white border border-slate-800 shadow-card p-5 sm:p-6">
            <img
              src="/images/hero-studio.jpg"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-40"
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(95deg, rgba(19, 25, 33, 0.96) 0%, rgba(19, 25, 33, 0.85) 55%, rgba(35, 47, 62, 0.72) 100%)',
              }}
            />

            <div className="relative z-10 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 rounded bg-[#CC0C39] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    <Sparkles className="w-3 h-3" />
                    <span>
                      {user?.experienceLevel || 'AI Technical Studio'} &bull; Live Evaluation
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                    Welcome back, <span className="text-[#FFD814]">{firstName}</span> — Launch
                    Your Next Interview
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {user?.targetRole
                      ? `Track: ${user.targetRole}. Slide through curated interview tracks below or quick-launch a custom round.`
                      : 'Select any stack below, configure your round, and receive real-time Groq criterion feedback.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <Link to="/start-interview">
                    <Button variant="primary" size="md" iconRight={ArrowRight}>
                      Start New Interview
                    </Button>
                  </Link>
                  <Link to="/mcq-practice">
                    <Button
                      variant="secondary"
                      size="md"
                      icon={ListChecks}
                      className="bg-white/10 hover:bg-white/20 text-white border-white/30"
                    >
                      MCQ Practice Mode
                    </Button>
                  </Link>
                  {inProgressSession && (
                    <button
                      type="button"
                      onClick={() => handleOpenRecord(inProgressSession)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20 transition-colors cursor-pointer"
                    >
                      Resume {inProgressSession.technology}
                    </button>
                  )}
                </div>
              </div>

              {/* Compact Quick Launch Strip */}
              <form
                onSubmit={handleStartInterview}
                className="rounded-md bg-white/95 dark:bg-[#18202B]/95 p-2.5 sm:p-3 border border-white/15 shadow-lg"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 lg:items-center">
                  <div className="rounded border border-[#D5D9D9] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B] px-3 py-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                      Technology
                    </label>
                    <select
                      value={tech}
                      onChange={(e) => setTech(e.target.value)}
                      className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#0F1111] dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value="Java">Java</option>
                      <option value="Python">Python</option>
                      <option value="JavaScript">JavaScript</option>
                      <option value="React">React</option>
                      <option value="Spring Boot">Spring Boot</option>
                      <option value="SQL">SQL</option>
                    </select>
                  </div>

                  <div className="rounded border border-[#D5D9D9] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B] px-3 py-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                      Difficulty
                    </label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value)}
                      className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#0F1111] dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value="Beginner">Beginner (Easy)</option>
                      <option value="Intermediate">Intermediate (Med)</option>
                      <option value="Advanced">Advanced (Hard)</option>
                    </select>
                  </div>

                  <div className="rounded border border-[#D5D9D9] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B] px-3 py-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                      Questions
                    </label>
                    <select
                      value={questionCount}
                      onChange={(e) => setQuestionCount(Number(e.target.value))}
                      className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#0F1111] dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value={3}>3 Questions (~10m)</option>
                      <option value={5}>5 Questions (~15m)</option>
                      <option value={10}>10 Questions (~30m)</option>
                      <option value={15}>15 Questions (~45m)</option>
                    </select>
                  </div>

                  <div className="rounded border border-[#D5D9D9] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B] px-3 py-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                      Format
                    </label>
                    <select
                      value={interviewType}
                      onChange={(e) => setInterviewType(e.target.value)}
                      className="w-full bg-transparent text-xs sm:text-sm font-bold text-[#0F1111] dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value="Technical">Technical Round</option>
                      <option value="HR">HR / Behavioral</option>
                      <option value="Mixed">Mixed Round</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={isStarting}
                    className="h-full min-h-[46px] flex items-center justify-center gap-1.5 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] px-4 py-2 text-xs sm:text-sm font-bold text-[#0F1111] shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{isStarting ? 'Starting...' : 'Quick Launch'}</span>
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* AI Configuration / Action Error Alerts */}
          {aiStatus && !aiStatus.success && (
            <AlertBanner
              variant="warning"
              title="AI Service Attention:"
              message={aiStatus.error}
              action={
                <Link
                  to="/settings"
                  className="text-xs font-semibold text-[#007185] dark:text-[#FFD814] underline whitespace-nowrap"
                >
                  Check Diagnostics
                </Link>
              }
            />
          )}

          {actionError && <AlertBanner variant="error" message={actionError} />}

          {/* 4 KPI Metric Cards */}
          {isMetricsLoading && history.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <MetricCard
                title="Interviews Completed"
                value={completedCount}
                subtitle={
                  totalSessions > completedCount
                    ? `${totalSessions} total (${totalSessions - completedCount} in progress)`
                    : 'Evaluated sessions'
                }
                icon={CheckCircle2}
                color="indigo"
              />
              <MetricCard
                title="Average Score"
                value={completedCount > 0 ? `${avgScore}%` : '—'}
                subtitle={
                  completedCount > 0
                    ? 'Mean score across completed rounds'
                    : 'Complete a session to calculate'
                }
                icon={TrendingUp}
                color="emerald"
              />
              <MetricCard
                title="Best Performance"
                value={completedCount > 0 ? `${bestScore}%` : '—'}
                subtitle={
                  completedCount > 0
                    ? 'Highest recorded session score'
                    : 'No completed sessions yet'
                }
                icon={Trophy}
                color="amber"
              />
              <MetricCard
                title="Technologies Practiced"
                value={technologiesCount}
                subtitle={
                  technologiesCount > 0
                    ? 'Distinct stacks evaluated'
                    : '6 technology tracks available'
                }
                icon={Layers}
                color="navy"
              />
            </div>
          )}

          {/* Dual Practice Modes Selector */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="rounded-lg border border-[#D5D9D9] dark:border-slate-700/80 bg-white dark:bg-[#18202B] p-4 shadow-card flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="brand" size="sm">Interview Mode</Badge>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-[#0F1111] dark:text-white">
                  AI Technical &amp; HR Interview
                </h2>
                <p className="text-xs text-[#565959] dark:text-slate-400">
                  Open-ended subjective prompts evaluated on correctness, relevance, and completeness.
                </p>
              </div>
              <Link to="/start-interview" className="shrink-0">
                <Button variant="navy" size="sm" iconRight={ArrowRight}>
                  Configure
                </Button>
              </Link>
            </div>

            <div className="rounded-lg border border-[#007185]/40 dark:border-sky-800/70 bg-white dark:bg-[#18202B] p-4 shadow-card flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="teal" size="sm">MCQ Practice Mode</Badge>
                  <Badge variant="emerald" size="sm">12 CS Subjects</Badge>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-[#0F1111] dark:text-white">
                  Timed Objective MCQ Quizzes
                </h2>
                <p className="text-xs text-[#565959] dark:text-slate-400">
                  Practice 5–30 AI MCQs across Java, Python, C/C++, DSA, DBMS, OS &amp; Networks with instant answer review.
                </p>
              </div>
              <Link to="/mcq-practice" className="shrink-0">
                <Button variant="primary" size="sm" iconRight={ArrowRight}>
                  Start MCQ
                </Button>
              </Link>
            </div>
          </div>

          {/* Amazon-Style Horizontal Slide Carousel: Featured Practice Tracks */}
          <Card
            title="Featured Practice Tracks & Mock Rounds"
            subtitle={
              activeDepartment === 'All'
                ? 'Slide horizontally or click + to launch a live AI interview session immediately'
                : `Filtered view: ${activeDepartment} • Showing ${visibleTrackCards.length} track(s)`
            }
            action={
              <Link
                to="/start-interview"
                className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:text-[#C7511F] hover:underline inline-flex items-center gap-1"
              >
                <span>See all configurations</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          >
            <HorizontalSlider
              scrollAmount={340}
              ariaLabel="Featured interview track cards slider"
              trackClassName="gap-3.5 py-1"
            >
              {visibleTrackCards.map((card) => {
                const stats = getTechPracticeStats(card.tech);
                return (
                  <div
                    key={card.id}
                    className="w-[225px] sm:w-[240px] shrink-0 rounded-lg border border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] p-3 flex flex-col justify-between hover:border-[#007185] dark:hover:border-[#FFD814] hover:shadow-card-hover transition-all"
                  >
                    <div>
                      {/* Image Box + Floating Yellow "+" Quick Launch Button (Amazon Card Pattern) */}
                      <div className="relative h-36 w-full rounded-md overflow-hidden bg-[#F7F8FA] dark:bg-[#18202B] mb-2.5">
                        <img
                          src={card.image}
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-cover object-center"
                        />
                        <button
                          type="button"
                          onClick={() => handleQuickCardLaunch(card)}
                          disabled={isStarting}
                          title={`Quick start ${card.tech} (${card.defaultDifficulty})`}
                          aria-label={`Quick start ${card.tech} interview`}
                          className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] border border-[#FCD200] shadow-md flex items-center justify-center transition-transform hover:scale-105 cursor-pointer disabled:opacity-60"
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>

                      {/* Crimson Tag Badge + Secondary Micro Label */}
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="inline-block rounded-sm bg-[#CC0C39] px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                          {card.badge}
                        </span>
                        <span className="text-[11px] font-bold text-[#CC0C39] dark:text-[#FEBD69] truncate">
                          {card.tagText}
                        </span>
                      </div>

                      {/* Big Metric Line (Questions & Est Duration) */}
                      <div className="flex items-baseline gap-1.5 text-[#0F1111] dark:text-white">
                        <span className="text-lg font-extrabold tabular-nums">
                          {card.questions} Qs
                        </span>
                        <span className="text-xs text-[#565959] dark:text-slate-400">
                          {card.duration} &bull; {card.defaultDifficulty}
                        </span>
                      </div>

                      {/* 2-Line Track Title */}
                      <Link
                        to={`/start-interview?tech=${encodeURIComponent(card.tech)}`}
                        className="mt-1 block text-xs sm:text-[13px] font-medium text-[#0F1111] dark:text-slate-100 hover:text-[#C7511F] dark:hover:text-[#FFD814] line-clamp-2 leading-snug"
                      >
                        {card.title}
                      </Link>

                      {/* Real Practiced Stats Row */}
                      <div className="mt-1.5 text-[11px]">
                        <span className="text-[#007185] dark:text-sky-400 font-medium tabular-nums">
                          {stats
                            ? `${stats.avg}% avg (${stats.count} done)`
                            : 'Ready to practice'}
                        </span>
                      </div>

                      {/* Verified Engine Line */}
                      <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#007185] dark:text-[#FEBD69]">
                        <Check className="w-3.5 h-3.5 text-[#FF9900] stroke-[3]" />
                        <span>AI Evaluated</span>
                        <span className="text-[#565959] dark:text-slate-400 font-normal">
                          &bull; {card.format}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <Link
                        to={`/start-interview?tech=${encodeURIComponent(card.tech)}`}
                        className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:text-[#C7511F] hover:underline"
                      >
                        {card.linkText} &rsaquo;
                      </Link>
                    </div>
                  </div>
                );
              })}
            </HorizontalSlider>
          </Card>
        </div>
      </div>

      {/* Full-Width Study Guides Slider */}
      <Card
            title="Study Guides & Official Reference Library"
            subtitle="Slide through official documentation paired with one-click practice rounds"
            action={
              <Link
                to="/resources"
                className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:text-[#C7511F] hover:underline inline-flex items-center gap-1"
              >
                <span>All resources</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          >
            <HorizontalSlider
              scrollAmount={340}
              ariaLabel="Study guides horizontal slider"
              trackClassName="gap-3.5 py-1"
            >
              {RESOURCE_SLIDE_ITEMS.map((res) => (
                <div
                  key={res.category}
                  className="w-[225px] sm:w-[240px] shrink-0 rounded-lg border border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] p-3 flex flex-col justify-between hover:border-[#007185] dark:hover:border-[#FFD814] transition-all"
                >
                  <div>
                    <div className="relative h-28 w-full rounded-md overflow-hidden bg-[#F7F8FA] dark:bg-[#18202B] mb-2.5">
                      <img
                        src={res.image}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-cover object-center"
                      />
                      <Link
                        to={`/start-interview?tech=${encodeURIComponent(res.category)}`}
                        title={`Practice ${res.category}`}
                        aria-label={`Practice ${res.category}`}
                        className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] border border-[#FCD200] shadow-md flex items-center justify-center transition-transform hover:scale-105"
                      >
                        <Play className="w-3 h-3 fill-current" />
                      </Link>
                    </div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="rounded-sm bg-[#232F3E] text-[#FFD814] px-1.5 py-0.5 text-[10px] font-bold">
                        {res.category}
                      </span>
                      <span className="text-[11px] font-semibold text-[#565959] dark:text-slate-400 truncate">
                        {res.source}
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-[13px] font-bold text-[#0F1111] dark:text-white line-clamp-2 leading-snug">
                      {res.title}
                    </h3>
                    <p className="mt-1 text-[11px] text-[#565959] dark:text-slate-400 line-clamp-2">
                      {res.subtitle}
                    </p>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <Link
                      to={`/resources?category=${encodeURIComponent(res.category)}`}
                      className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:text-[#C7511F] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Guide</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </HorizontalSlider>
          </Card>

          {/* Performance Trend & Topic Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <Card
              className="lg:col-span-7 flex flex-col"
              title="Performance Trend"
              subtitle="Score progression across your completed interviews"
              action={
                <Link
                  to="/performance"
                  className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                >
                  <span>Full analytics</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              }
            >
              {trendData.length === 0 ? (
                <div className="h-60 flex flex-col items-center justify-center text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B]/50 p-6">
                  <TrendingUp className="w-6 h-6 text-[#FF9900] mb-2" />
                  <p className="text-base font-bold text-[#0F1111] dark:text-white">
                    No completed interviews yet
                  </p>
                  <p className="text-xs text-[#565959] dark:text-slate-400 mt-1 max-w-xs">
                    Complete your first session to visualize your score trend over time.
                  </p>
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData} margin={{ top: 8, right: 16, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="dashScoreFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={isDark ? '#FF9900' : '#007185'} stopOpacity={0.25} />
                          <stop offset="95%" stopColor={isDark ? '#FF9900' : '#007185'} stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#E2E8F0'} vertical={false} />
                      <XAxis dataKey="date" stroke={isDark ? '#94A3B8' : '#565959'} fontSize={11} tickLine={false} />
                      <YAxis domain={[0, 100]} stroke={isDark ? '#94A3B8' : '#565959'} fontSize={11} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#131921',
                          border: '1px solid rgba(255, 216, 20, 0.35)',
                          borderRadius: '8px',
                          color: '#FFFFFF',
                          fontSize: '12px',
                        }}
                        formatter={(value, _name, props) => [
                          `${value}%`,
                          props?.payload?.technology || 'Score',
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke={isDark ? '#FF9900' : '#007185'}
                        strokeWidth={2.5}
                        fill="url(#dashScoreFill)"
                        dot={{ r: 4, fill: isDark ? '#FF9900' : '#007185', stroke: '#fff', strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: '#FF9900' }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Strongest & Weakest Topics Stacked */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              <Card
                title="Strongest Topics"
                subtitle="Evaluated topics averaging 75% or higher"
                action={
                  <Link
                    to="/performance"
                    className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:underline"
                  >
                    Details
                  </Link>
                }
              >
                {strongTopics.length === 0 ? (
                  <div className="py-4 px-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B]/40 text-center text-xs text-[#565959] dark:text-slate-400">
                    {completedCount === 0
                      ? 'Complete an interview to discover your strongest technical topics.'
                      : 'No topics have crossed the 75% mastery threshold yet.'}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {strongTopics.map((topic) => (
                      <Badge key={topic} variant="emerald" size="lg" dot>
                        {topic}
                      </Badge>
                    ))}
                  </div>
                )}
              </Card>

              <Card
                title="Weakest Topics to Reinforce"
                subtitle="Evaluated topics averaging below 70%"
                action={
                  <Link
                    to="/resources"
                    className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:underline"
                  >
                    Study guides
                  </Link>
                }
              >
                {weakTopics.length === 0 ? (
                  <div className="py-4 px-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B]/40 text-center text-xs text-[#565959] dark:text-slate-400">
                    {completedCount === 0
                      ? 'Weak areas will appear automatically once your responses are evaluated.'
                      : 'No evaluated topics are currently below 70%.'}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {weakTopics.map((topic) => (
                      <Link
                        key={topic}
                        to="/resources"
                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800/70 px-3 py-1 text-xs font-semibold text-[#92400E] dark:text-[#FEBD69] hover:bg-amber-100 dark:hover:bg-amber-950/70 transition-colors"
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>{topic}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>

          {/* Bottom Table: Recent Interview History */}
          <Card
            title="Recent Interview History"
            subtitle="Latest recorded sessions from your account"
            bodyClassName="p-0"
            action={
              <Link
                to="/history"
                className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:underline inline-flex items-center gap-1"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          >
            {isHistoryLoading && recentRecords.length === 0 ? (
              <div className="p-8">
                <LoadingSpinner label="Loading recent sessions..." />
              </div>
            ) : recentRecords.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={FileText}
                  title="No interview activity yet"
                  description="Your completed and in-progress sessions will appear here."
                  className="border-0 p-4"
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B]/60 text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                      <th className="py-3 px-5">Technology</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Score</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80 text-xs sm:text-sm">
                    {recentRecords.map((item) => {
                      const isCompleted = item.status === 'COMPLETED';
                      const scoreVal = item.score ?? item.overallScore ?? 0;
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-[#F7FAFA] dark:hover:bg-[#232F3E]/60 transition-colors"
                        >
                          <td className="py-3 px-5 font-semibold text-[#0F1111] dark:text-white">
                            <div>{item.technology}</div>
                            <div className="text-[11px] text-[#565959] dark:text-slate-400 font-normal">
                              {item.difficulty}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#565959] dark:text-slate-300 text-xs">
                            {item.interviewType}
                          </td>
                          <td className="py-3 px-4 text-[#565959] dark:text-slate-400 text-xs tabular-nums">
                            {item.date}
                          </td>
                          <td className="py-3 px-4">
                            {isCompleted ? (
                              <Badge
                                variant={
                                  scoreVal >= 75
                                    ? 'emerald'
                                    : scoreVal >= 50
                                    ? 'brand'
                                    : 'amber'
                                }
                                size="sm"
                                className="tabular-nums"
                              >
                                {scoreVal}%
                              </Badge>
                            ) : (
                              <Badge variant="amber" size="sm">
                                In Progress
                              </Badge>
                            )}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenRecord(item)}
                              className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:text-[#C7511F] hover:underline cursor-pointer"
                            >
                              {isCompleted ? 'View Report' : 'Resume'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* MCQ Practice Mode Section */}
          <Card
            title="MCQ Practice Mode & Analytics"
            subtitle="Objective assessment stats, recent quizzes, and subject-wise accuracy"
            action={
              <div className="flex items-center gap-2">
                {mcqPerformance?.recentAttempts?.find((a) => a.status === 'IN_PROGRESS') ? (
                  <Link
                    to={`/mcq-session/${mcqPerformance.recentAttempts.find((a) => a.status === 'IN_PROGRESS').attemptId}`}
                  >
                    <Button variant="primary" size="sm" iconRight={ArrowRight}>
                      Continue Practicing
                    </Button>
                  </Link>
                ) : (
                  <Link to="/mcq-practice">
                    <Button variant="primary" size="sm" iconRight={ArrowRight}>
                      Continue Practicing
                    </Button>
                  </Link>
                )}
              </div>
            }
          >
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#F7F8FA] dark:bg-[#0F141B]/60">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                    Total Quizzes Attempted
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#0F1111] dark:text-white tabular-nums">
                    {mcqPerformance?.totalQuizzesAttempted ?? 0}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#F7F8FA] dark:bg-[#0F141B]/60">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                    Average MCQ Score
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#007185] dark:text-sky-400 tabular-nums">
                    {(mcqPerformance?.completedQuizzes ?? 0) > 0
                      ? `${Math.round(mcqPerformance.averageScore ?? 0)}%`
                      : '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#F7F8FA] dark:bg-[#0F141B]/60">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                    Overall Accuracy
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#067D62] dark:text-emerald-400 tabular-nums">
                    {(mcqPerformance?.totalQuestionsAnswered ?? 0) > 0
                      ? `${Math.round(mcqPerformance.overallAccuracy ?? 0)}%`
                      : '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#F7F8FA] dark:bg-[#0F141B]/60">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                    Best MCQ Score
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#B45309] dark:text-[#FFD814] tabular-nums">
                    {(mcqPerformance?.completedQuizzes ?? 0) > 0
                      ? `${Math.round(mcqPerformance.bestScore ?? 0)}%`
                      : '—'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                      Recent Quiz Attempts
                    </h4>
                    <Link
                      to="/history?mode=mcq"
                      className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:underline"
                    >
                      All MCQ history
                    </Link>
                  </div>
                  {!mcqPerformance?.recentAttempts?.length ? (
                    <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-[#565959] dark:text-slate-400 text-center">
                      No MCQ quizzes attempted yet. Launch your first objective practice quiz to track progress.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {mcqPerformance.recentAttempts.slice(0, 4).map((qa) => (
                        <div
                          key={qa.attemptId}
                          className="p-3 rounded-lg border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#0F1111] dark:text-white truncate">
                              {qa.subject} • {qa.difficulty}
                            </div>
                            <div className="text-[11px] text-[#565959] dark:text-slate-400">
                              {qa.totalQuestions} questions {qa.topic ? `• ${qa.topic}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {qa.status === 'COMPLETED' ? (
                              <Badge
                                variant={
                                  qa.accuracy >= 75
                                    ? 'emerald'
                                    : qa.accuracy >= 50
                                    ? 'brand'
                                    : 'amber'
                                }
                                size="sm"
                              >
                                {Math.round(qa.accuracy ?? 0)}%
                              </Badge>
                            ) : (
                              <Badge variant="amber" size="sm">
                                In Progress
                              </Badge>
                            )}
                            <Link
                              to={
                                qa.status === 'COMPLETED'
                                  ? `/mcq-result/${qa.attemptId}`
                                  : `/mcq-session/${qa.attemptId}`
                              }
                              className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:underline"
                            >
                              {qa.status === 'COMPLETED' ? 'Review' : 'Resume'}
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                      Subject-Wise MCQ Performance
                    </h4>
                    <Link
                      to="/performance"
                      className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:underline"
                    >
                      Detailed analytics
                    </Link>
                  </div>
                  {!mcqPerformance?.subjectPerformance?.length ? (
                    <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-[#565959] dark:text-slate-400 text-center">
                      Complete MCQ quizzes across Java, Python, DSA, DBMS, OS, or SQL to see subject accuracy bars.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {mcqPerformance.subjectPerformance.slice(0, 5).map((sp) => {
                        const pct = Math.round(sp.accuracy ?? 0);
                        return (
                          <div key={sp.subject} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#0F1111] dark:text-white flex items-center gap-1.5">
                                <BarChart3 className="w-3.5 h-3.5 text-[#007185] dark:text-sky-400" />
                                <span>{sp.subject}</span>
                              </span>
                              <span className="text-[#565959] dark:text-slate-400 tabular-nums">
                                {pct}% accuracy ({sp.attemptsCount} {sp.attemptsCount === 1 ? 'quiz' : 'quizzes'})
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#007185] dark:bg-[#FFD814] rounded-full"
                                style={{ width: `${pct}%` }}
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
