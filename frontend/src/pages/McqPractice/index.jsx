import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BookCheck,
  Clock,
  Code2,
  Cpu,
  Database,
  FileCode,
  GitBranch,
  HardDrive,
  Layers,
  Network,
  Play,
  RotateCcw,
  Server,
  Sparkles,
  Terminal,
  Atom,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import FormInput from '../../components/common/FormInput';
import AlertBanner from '../../components/common/AlertBanner';
import AIModelModal from '../../components/common/AIModelModal';
import { checkAiServiceStatus } from '../../services/aiService';
import mcqService from '../../services/mcqService';

const MCQ_SUBJECTS = [
  {
    id: 'Java',
    name: 'Java',
    badge: 'Backend',
    desc: 'OOP, Collections, JVM internals, Streams & Multithreading',
    icon: Terminal,
    suggestedTopics: ['JVM Memory & Garbage Collection', 'Multithreading & Concurrency', 'Collections Framework', 'Exception Handling', 'Streams & Lambdas'],
  },
  {
    id: 'Python',
    name: 'Python',
    badge: 'Core & AI',
    desc: 'Data model, GIL, decorators, generators & async runtime',
    icon: Code2,
    suggestedTopics: ['Decorators & Closures', 'Exception Handling', 'Generators & Iterators', 'Asyncio & GIL', 'OOP & MRO'],
  },
  {
    id: 'C',
    name: 'C',
    badge: 'Systems',
    desc: 'Pointers, memory allocation, structs, bitwise & UB',
    icon: Cpu,
    suggestedTopics: ['Pointers & Arrays', 'Dynamic Memory', 'Storage Classes', 'Bitwise Operations'],
  },
  {
    id: 'C++',
    name: 'C++',
    badge: 'OOP & STL',
    desc: 'RAII, smart pointers, vtables, templates & STL containers',
    icon: Layers,
    suggestedTopics: ['Smart Pointers & RAII', 'Exception Handling', 'STL Containers', 'Virtual Functions & vtable', 'Move Semantics'],
  },
  {
    id: 'SQL',
    name: 'SQL',
    badge: 'Queries',
    desc: 'Joins, B-Tree indexes, window functions & query plans',
    icon: Database,
    suggestedTopics: ['Joins & Subqueries', 'Indexing & EXPLAIN', 'Window Functions', 'ACID & Isolation'],
  },
  {
    id: 'JavaScript',
    name: 'JavaScript',
    badge: 'Runtime',
    desc: 'Event loop, microtasks, closures, prototypes & ES6+',
    icon: FileCode,
    suggestedTopics: ['Event Loop & Promises', 'Exception Handling', 'Closures & Scope', 'Prototypes & this', 'ES6 Modules'],
  },
  {
    id: 'React',
    name: 'React',
    badge: 'Frontend',
    desc: 'Hooks, reconciliation, rendering & state management',
    icon: Atom,
    suggestedTopics: ['Hooks Lifecycle', 'Reconciliation & Keys', 'Context vs Memoization', 'Custom Hooks'],
  },
  {
    id: 'Spring Boot',
    name: 'Spring Boot',
    badge: 'Enterprise',
    desc: 'IoC, REST controllers, Spring Security, JPA & transactions',
    icon: Server,
    suggestedTopics: ['Spring Security & JWT', 'Exception Handling', 'Spring Data JPA', 'Bean Lifecycle & IoC', 'Transactions'],
  },
  {
    id: 'DSA',
    name: 'DSA',
    badge: 'Algorithms',
    desc: 'Time/space complexity, trees, graphs, DP & heaps',
    icon: GitBranch,
    suggestedTopics: ['Trees & BST', 'Graphs & Shortest Path', 'Dynamic Programming', 'Hashing & Heaps'],
  },
  {
    id: 'DBMS',
    name: 'DBMS',
    badge: 'Theory',
    desc: 'Normalization, B+ trees, concurrency control & deadlocks',
    icon: Database,
    suggestedTopics: ['Normalization & BCNF', 'B+ Tree Indexing', 'Concurrency & Locking', 'Transactions & Recovery'],
  },
  {
    id: 'Operating Systems',
    name: 'Operating Systems',
    badge: 'OS Core',
    desc: 'Scheduling, virtual memory, paging, locks & deadlocks',
    icon: HardDrive,
    suggestedTopics: ['CPU Scheduling', 'Paging & Virtual Memory', 'Semaphores & Mutex', 'Deadlock Handling'],
  },
  {
    id: 'Computer Networks',
    name: 'Computer Networks',
    badge: 'Networking',
    desc: 'TCP/UDP, HTTP/TLS, DNS, routing, subnetting & congestion',
    icon: Network,
    suggestedTopics: ['TCP Handshake & Congestion', 'HTTP/HTTPS & TLS', 'DNS & Subnetting', 'OSI & Routing'],
  },
];

const DIFFICULTIES = [
  { id: 'Beginner', label: 'Beginner', desc: 'Foundational syntax, definitions, and core rules.' },
  { id: 'Intermediate', label: 'Intermediate', desc: 'Applied problem-solving, trade-offs, and debugging.' },
  { id: 'Advanced', label: 'Advanced', desc: 'Edge cases, internals, concurrency, and optimization.' },
];

const QUESTION_COUNTS = [5, 10, 15, 20, 30];

const TIME_LIMITS = [
  { seconds: 0, label: 'No Timer', desc: 'Untimed practice' },
  { seconds: 15, label: '15s / question', desc: 'Speed drill' },
  { seconds: 30, label: '30s / question', desc: 'Standard assessment' },
  { seconds: 60, label: '60s / question', desc: 'Deep analysis' },
];

export default function McqPractice() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialSubjectParam = searchParams.get('subject');
  const validInitialSubject = MCQ_SUBJECTS.some((s) => s.id === initialSubjectParam)
    ? initialSubjectParam
    : 'Java';

  const [selectedSubject, setSelectedSubject] = useState(validInitialSubject);
  const [selectedDifficulty, setSelectedDifficulty] = useState('Intermediate');
  const [selectedCount, setSelectedCount] = useState(10);
  const [topicInput, setTopicInput] = useState('');
  const [timeLimitSeconds, setTimeLimitSeconds] = useState(30);

  const [aiStatus, setAiStatus] = useState(null);
  const [showAIModal, setShowAIModal] = useState(false);
  const [recentAttempts, setRecentAttempts] = useState([]);
  const [isLoadingRecent, setIsLoadingRecent] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [launchError, setLaunchError] = useState('');
  const [isRateLimitError, setIsRateLimitError] = useState(false);
  const [retryCooldown, setRetryCooldown] = useState(0);
  const isSubmittingRef = useRef(false);

  const loadAiStatus = () => {
    checkAiServiceStatus().then((res) => setAiStatus(res));
  };

  useEffect(() => {
    loadAiStatus();
    let mounted = true;
    mcqService
      .getAttempts()
      .then((list) => {
        if (mounted && Array.isArray(list)) {
          setRecentAttempts(list.slice(0, 4));
        }
      })
      .catch(() => {
        if (mounted) setRecentAttempts([]);
      })
      .finally(() => {
        if (mounted) setIsLoadingRecent(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (retryCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setRetryCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [retryCooldown > 0]);

  const currentSubjectObj =
    MCQ_SUBJECTS.find((s) => s.id === selectedSubject) || MCQ_SUBJECTS[0];

  const handleGenerateAndStart = async (e) => {
    if (e) e.preventDefault();
    if (isSubmittingRef.current || isGenerating) return;

    setValidationError('');
    setLaunchError('');
    setIsRateLimitError(false);

    if (!selectedSubject) {
      setValidationError('Please select a programming language or CS subject.');
      return;
    }
    if (!DIFFICULTIES.some((d) => d.id === selectedDifficulty)) {
      setValidationError('Please select a valid difficulty level.');
      return;
    }
    if (!QUESTION_COUNTS.includes(Number(selectedCount))) {
      setValidationError('Please choose 5, 10, 15, 20, or 30 questions.');
      return;
    }

    isSubmittingRef.current = true;
    setIsGenerating(true);

    try {
      const quiz = await mcqService.generateQuiz({
        subject: selectedSubject,
        difficulty: selectedDifficulty,
        numberOfQuestions: Number(selectedCount),
        topic: topicInput,
        timeLimitPerQuestionSeconds: Number(timeLimitSeconds) || 0,
      });

      const attempt = await mcqService.createAttempt(quiz.quizId);
      setRetryCooldown(0);
      navigate(`/mcq-session/${attempt.attemptId}`, {
        state: { attempt },
      });
    } catch (err) {
      const msg =
        err?.message ||
        'Unable to generate AI MCQs right now. Verify FastAPI AI service and API keys are healthy.';
      const rateLimited =
        err?.status === 429 ||
        err?.isRateLimit ||
        err?.code === 'ERR_RATE_LIMIT' ||
        /rate limit|quota/i.test(msg);
      setIsRateLimitError(rateLimited);
      setLaunchError(msg);
      if (rateLimited) {
        const parsedSec = Number(err?.retryAfterSeconds) || 0;
        setRetryCooldown(Math.min(Math.max(parsedSec, 15), 120));
      } else {
        setRetryCooldown(0);
      }
    } finally {
      isSubmittingRef.current = false;
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="MCQ Practice Mode"
        description="Configure objective technical assessments across core CS subjects and programming stacks powered by real AI question generation."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={Cpu}
              onClick={() => setShowAIModal(true)}
            >
              AI Engine: {aiStatus?.provider || 'Checking...'}
            </Button>
          </div>
        }
      />

      {validationError && <AlertBanner variant="warning" message={validationError} />}

      {launchError && (
        <AlertBanner
          variant={isRateLimitError ? 'warning' : 'error'}
          title={isRateLimitError ? 'AI Provider Rate Limit' : 'MCQ Generation Failed'}
          message={launchError}
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={RotateCcw}
              disabled={retryCooldown > 0 || isGenerating}
              onClick={handleGenerateAndStart}
            >
              {retryCooldown > 0 ? `Retry (${retryCooldown}s)` : 'Retry Generation'}
            </Button>
          }
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleGenerateAndStart} className="xl:col-span-8 space-y-5">
          {/* Step 1: Subject Grid */}
          <Card
            title="1. Select Subject or Language"
            subtitle="Pick from 12 technical programming languages and computer science domains"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {MCQ_SUBJECTS.map((subj) => {
                const Icon = subj.icon;
                const active = selectedSubject === subj.id;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => {
                      setSelectedSubject(subj.id);
                      setTopicInput('');
                    }}
                    className={`text-left p-3.5 rounded-lg border transition-all cursor-pointer ${
                      active
                        ? 'border-[#007185] bg-[#007185]/5 dark:bg-sky-950/40 dark:border-sky-400 ring-1 ring-[#007185]/30'
                        : 'border-[#D5D9D9] dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 bg-white dark:bg-[#0F141B]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-7 h-7 rounded-md flex items-center justify-center ${
                            active
                              ? 'bg-[#007185] text-white'
                              : 'bg-[#F0F2F2] dark:bg-slate-800 text-[#0F1111] dark:text-slate-200'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="font-bold text-sm text-[#0F1111] dark:text-white">
                          {subj.name}
                        </span>
                      </div>
                      <Badge variant={active ? 'teal' : 'slate'} size="sm">
                        {subj.badge}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[#565959] dark:text-slate-400 leading-relaxed">
                      {subj.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Step 2: Difficulty & Question Count */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card title="2. Difficulty Level" subtitle="Target conceptual depth">
              <div className="space-y-2.5">
                {DIFFICULTIES.map((diff) => {
                  const active = selectedDifficulty === diff.id;
                  return (
                    <button
                      key={diff.id}
                      type="button"
                      onClick={() => setSelectedDifficulty(diff.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        active
                          ? 'border-[#007185] bg-[#007185]/5 dark:bg-sky-950/40 dark:border-sky-400'
                          : 'border-[#D5D9D9] dark:border-slate-700 hover:border-slate-400 bg-white dark:bg-[#0F141B]/50'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold text-[#0F1111] dark:text-white">
                          {diff.label}
                        </div>
                        <div className="text-[11px] text-[#565959] dark:text-slate-400">
                          {diff.desc}
                        </div>
                      </div>
                      {active && (
                        <CheckCircle2 className="w-4 h-4 text-[#007185] dark:text-sky-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card title="3. Question Count & Timer" subtitle="Choose quiz length and pacing">
              <div className="space-y-4">
                <div>
                  <span className="block text-xs font-bold text-[#0F1111] dark:text-slate-200 mb-2">
                    Number of Questions
                  </span>
                  <div className="grid grid-cols-5 gap-2">
                    {QUESTION_COUNTS.map((cnt) => {
                      const active = Number(selectedCount) === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setSelectedCount(cnt)}
                          className={`py-2 px-1 rounded-md border text-center text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#232F3E] text-[#FFD814] border-[#232F3E] dark:bg-[#FFD814] dark:text-[#0F1111] dark:border-[#FFD814]'
                              : 'bg-white dark:bg-[#0F141B] text-[#0F1111] dark:text-slate-200 border-[#D5D9D9] dark:border-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {cnt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-[#0F1111] dark:text-slate-200 mb-2">
                    Per-Question Time Limit
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {TIME_LIMITS.map((tl) => {
                      const active = Number(timeLimitSeconds) === tl.seconds;
                      return (
                        <button
                          key={tl.seconds}
                          type="button"
                          onClick={() => setTimeLimitSeconds(tl.seconds)}
                          className={`text-left p-2.5 rounded-md border transition-all cursor-pointer ${
                            active
                              ? 'border-[#007185] bg-[#007185]/5 dark:bg-sky-950/40 dark:border-sky-400'
                              : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B]/50 hover:border-slate-400'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F1111] dark:text-white">
                            <Clock className="w-3.5 h-3.5 text-[#007185] dark:text-sky-400" />
                            <span>{tl.label}</span>
                          </div>
                          <div className="text-[11px] text-[#565959] dark:text-slate-400 mt-0.5">
                            {tl.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* Step 4: Optional Topic */}
          <Card
            title="4. Specific Topic Focus (Optional)"
            subtitle={`Leave blank for a balanced mix across ${selectedSubject}, or narrow down to a single concept`}
          >
            <FormInput
              id="mcq-topic-input"
              name="topic"
              label="Focused Topic"
              placeholder={`e.g., ${currentSubjectObj.suggestedTopics[0]}`}
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-[#565959] dark:text-slate-400">
                Quick suggestions:
              </span>
              {currentSubjectObj.suggestedTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setTopicInput(topic)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                    topicInput === topic
                      ? 'bg-[#232F3E] text-white border-[#232F3E] dark:bg-sky-600 dark:border-sky-500'
                      : 'bg-[#F7F8FA] dark:bg-[#0F141B] text-[#0F1111] dark:text-slate-300 border-[#D5D9D9] dark:border-slate-700 hover:border-[#007185]'
                  }`}
                >
                  {topic}
                </button>
              ))}
              {topicInput && (
                <button
                  type="button"
                  onClick={() => setTopicInput('')}
                  className="text-[11px] font-semibold text-[#007185] dark:text-sky-400 hover:underline ml-1 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </Card>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#565959] dark:text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#C7511F] dark:text-[#FFD814]" />
              <span>
                Answer keys &amp; explanations stay secured on Spring Boot until you submit.
              </span>
            </p>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              icon={Play}
              loading={isGenerating}
              disabled={isGenerating || retryCooldown > 0}
            >
              {isGenerating ? 'Generating AI Questions...' : 'Generate & Start MCQ Quiz'}
            </Button>
          </div>
        </form>

        {/* Right Summary & Recent Attempts */}
        <div className="xl:col-span-4 space-y-5">
          <Card title="Quiz Summary" subtitle="Current configuration overview">
            <div className="space-y-3 text-xs sm:text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-[#565959] dark:text-slate-400">Subject</span>
                <span className="font-bold text-[#0F1111] dark:text-white">{selectedSubject}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-[#565959] dark:text-slate-400">Difficulty</span>
                <Badge variant="brand" size="sm">
                  {selectedDifficulty}
                </Badge>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-[#565959] dark:text-slate-400">Questions</span>
                <span className="font-bold text-[#0F1111] dark:text-white">
                  {selectedCount} MCQs
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-[#565959] dark:text-slate-400">Time Limit</span>
                <span className="font-semibold text-[#0F1111] dark:text-white">
                  {timeLimitSeconds === 0 ? 'No Timer' : `${timeLimitSeconds}s / question`}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#565959] dark:text-slate-400">Topic Filter</span>
                <span className="font-medium text-[#0F1111] dark:text-slate-200 truncate max-w-[170px]">
                  {topicInput.trim() || 'Balanced Mix'}
                </span>
              </div>
            </div>
          </Card>

          <Card
            title="Recent MCQ Quizzes"
            subtitle="Resume active quizzes or inspect results"
            action={
              <button
                type="button"
                onClick={() => navigate('/history?mode=mcq')}
                className="text-xs font-semibold text-[#007185] dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>All</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            }
          >
            {isLoadingRecent ? (
              <p className="text-xs text-[#565959] dark:text-slate-400">Loading quiz history...</p>
            ) : recentAttempts.length === 0 ? (
              <div className="text-center py-4 space-y-1.5">
                <BookCheck className="w-7 h-7 mx-auto text-slate-400" />
                <p className="text-xs text-[#565959] dark:text-slate-400">
                  No MCQ attempts recorded yet. Launch your first quiz on the left.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentAttempts.map((item) => {
                  const completed = item.status === 'COMPLETED';
                  return (
                    <button
                      key={item.attemptId}
                      type="button"
                      onClick={() =>
                        navigate(
                          completed
                            ? `/mcq-result/${item.attemptId}`
                            : `/mcq-session/${item.attemptId}`
                        )
                      }
                      className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#007185] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0F1111] dark:text-white truncate">
                          {item.subject} • {item.difficulty}
                        </div>
                        <div className="text-[11px] text-[#565959] dark:text-slate-400">
                          {item.totalQuestions} Qs {item.topic ? `• ${item.topic}` : ''}
                        </div>
                      </div>
                      {completed ? (
                        <Badge
                          variant={
                            item.accuracy >= 75
                              ? 'emerald'
                              : item.accuracy >= 50
                              ? 'brand'
                              : 'amber'
                          }
                          size="sm"
                        >
                          {Math.round(item.accuracy ?? 0)}%
                        </Badge>
                      ) : (
                        <Badge variant="teal" size="sm">
                          Resume
                        </Badge>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      <AIModelModal
        isOpen={showAIModal}
        onClose={() => setShowAIModal(false)}
        onConfigSaved={loadAiStatus}
      />
    </div>
  );
}
