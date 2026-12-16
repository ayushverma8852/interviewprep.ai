import React, { useState, useEffect, useRef, useContext } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Code2,
  Terminal,
  FileCode,
  Atom,
  Database,
  Server,
  Users,
  Layers,
  Clock,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Plus,
} from 'lucide-react';
import AuthContext from '../../context/AuthContext';
import { useInterview } from '../../context/InterviewContext';
import PageHeader from '../../components/common/PageHeader';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import AlertBanner from '../../components/common/AlertBanner';
import AIModelModal from '../../components/common/AIModelModal';
import HorizontalSlider from '../../components/common/HorizontalSlider';
import { checkAiServiceStatus } from '../../services/aiService';

const TECHNOLOGIES = [
  { id: 'Java', name: 'Java', subtitle: 'OOP, Collections, JVM & Concurrency', badge: 'Core Backend', icon: Terminal, image: '/images/track-systems.jpg' },
  { id: 'Python', name: 'Python', subtitle: 'GIL, Decorators, Generators & Async', badge: 'AI & Core', icon: Code2, image: '/images/track-python.jpg' },
  { id: 'JavaScript', name: 'JavaScript', subtitle: 'Event Loop, Closures & ES6+', badge: 'Runtime', icon: FileCode, image: '/images/auth-showcase.jpg' },
  { id: 'React', name: 'React', subtitle: 'Virtual DOM, Hooks & State Architecture', badge: 'Frontend UI', icon: Atom, image: '/images/hero-studio.jpg' },
  { id: 'Spring Boot', name: 'Spring Boot', subtitle: 'REST APIs, Security, JPA & Transactions', badge: 'Enterprise', icon: Server, image: '/images/track-systems.jpg' },
  { id: 'SQL', name: 'SQL', subtitle: 'Joins, Indexing, ACID & Query Tuning', badge: 'Database', icon: Database, image: '/images/track-database.jpg' },
];

const DIFFICULTIES = [
  { id: 'Beginner', label: 'Beginner', tag: 'Easy', desc: 'Core syntax, definitions, and fundamental concepts.' },
  { id: 'Intermediate', label: 'Intermediate', tag: 'Medium', desc: 'Internal mechanisms, trade-offs, and practical debugging.' },
  { id: 'Advanced', label: 'Advanced', tag: 'Hard', desc: 'Concurrency, performance optimization, and architecture.' },
];

const QUESTION_COUNTS = [
  { count: 3, label: '3 Questions', duration: '~10 min' },
  { count: 5, label: '5 Questions', duration: '~15 min' },
  { count: 10, label: '10 Questions', duration: '~30 min' },
  { count: 15, label: '15 Questions', duration: '~45 min' },
];

const INTERVIEW_TYPES = [
  { id: 'Technical', title: 'Technical Round', desc: 'Concepts, code mechanics, and problem-solving.', icon: Code2 },
  { id: 'HR', title: 'HR & Behavioral', desc: 'Situational judgment, teamwork, and STAR responses.', icon: Users },
  { id: 'Mixed', title: 'Mixed Round', desc: 'Balanced technical depth and behavioral prompts.', icon: Layers },
];

export default function StartInterview() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const authCtx = useContext(AuthContext);
  const user = authCtx?.user || null;
  const { config, startInterview } = useInterview();

  const initialTechParam = searchParams.get('tech');
  const validInitialTech = TECHNOLOGIES.some((t) => t.id === initialTechParam)
    ? initialTechParam
    : config.technology || 'Java';

  const [selectedTech, setSelectedTech] = useState(validInitialTech);
  const [selectedDifficulty, setSelectedDifficulty] = useState(config.difficulty || 'Intermediate');
  const [selectedCount, setSelectedCount] = useState(config.questionCount || 5);
  const [selectedType, setSelectedType] = useState(config.interviewType || 'Technical');

  const [showAIModal, setShowAIModal] = useState(false);
  const [aiStatus, setAiStatus] = useState(null);
  const [isStarting, setIsStarting] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [launchError, setLaunchError] = useState('');
  const [isRateLimitError, setIsRateLimitError] = useState(false);
  const [requiresQuotaReset, setRequiresQuotaReset] = useState(false);
  const [retryCooldown, setRetryCooldown] = useState(0);
  const isSubmittingRef = useRef(false);

  const updateAIStatus = () => {
    checkAiServiceStatus().then((res) => setAiStatus(res));
  };

  useEffect(() => {
    updateAIStatus();
  }, []);

  useEffect(() => {
    if (retryCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setRetryCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [retryCooldown > 0]);

  const handleLaunch = async (e) => {
    if (e) e.preventDefault();
    if (isSubmittingRef.current || isStarting) return;

    setValidationError('');
    setLaunchError('');
    setIsRateLimitError(false);
    setRequiresQuotaReset(false);

    if (!selectedTech) {
      setValidationError('Please select a technology track.');
      return;
    }
    if (!selectedDifficulty) {
      setValidationError('Please select a difficulty level.');
      return;
    }
    if (!selectedCount || selectedCount < 1 || selectedCount > 15) {
      setValidationError('Question count must be between 1 and 15.');
      return;
    }
    if (!selectedType) {
      setValidationError('Please select an interview format.');
      return;
    }

    isSubmittingRef.current = true;
    setIsStarting(true);
    try {
      await startInterview({
        technology: selectedTech,
        difficulty: selectedDifficulty,
        questionCount: Number(selectedCount),
        interviewType: selectedType,
      });
      setRetryCooldown(0);
      navigate('/interview-session');
    } catch (err) {
      const msg =
        err?.message || 'Failed to create interview session. Verify backend services are running.';
      const rateLimited =
        err?.status === 429 ||
        err?.isRateLimit ||
        err?.code === 'ERR_RATE_LIMIT' ||
        /rate limit/i.test(msg);
      setIsRateLimitError(rateLimited);
      setLaunchError(msg);
      const needsReset = Boolean(
        err?.requiresQuotaReset ||
        err?.rateLimitScope === 'daily_quota' ||
        /daily|quota reset/i.test(msg)
      );
      setRequiresQuotaReset(rateLimited && needsReset);
      if (rateLimited && !needsReset) {
        const parsedSec = Number(err?.retryAfterSeconds) || 0;
        setRetryCooldown(Math.min(Math.max(parsedSec, 15), 120));
      } else {
        setRetryCooldown(0);
      }
    } finally {
      isSubmittingRef.current = false;
      setIsStarting(false);
    }
  };

  const currentCountObj =
    QUESTION_COUNTS.find((q) => q.count === Number(selectedCount)) || QUESTION_COUNTS[1];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Configure Interview Session"
        description="Slide across technology stacks, set depth and round format, and generate tailored questions via Spring Boot & FastAPI."
      />

      {/* Amazon-Style Quick Technology Category Pill Slider */}
      <div className="bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700 p-2.5 shadow-card">
        <HorizontalSlider scrollAmount={240} arrowSize="sm" ariaLabel="Technology tabs" trackClassName="gap-2">
          {TECHNOLOGIES.map((tech) => {
            const isSelected = selectedTech === tech.id;
            return (
              <button
                key={tech.id}
                type="button"
                onClick={() => setSelectedTech(tech.id)}
                className={`px-3.5 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#007185] bg-[#EDFDFF] text-[#0F1111] ring-1 ring-[#007185] dark:border-[#FFD814] dark:bg-[#232F3E] dark:text-[#FFD814]'
                    : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] text-[#0F1111] dark:text-slate-200 hover:bg-[#F7FAFA]'
                }`}
              >
                {tech.name}
              </button>
            );
          })}
        </HorizontalSlider>
      </div>

      {aiStatus && !aiStatus.success && (
        <AlertBanner
          variant="warning"
          title="AI Engine Notice:"
          message={aiStatus.error}
          action={
            <button
              type="button"
              onClick={() => setShowAIModal(true)}
              className="text-xs font-semibold text-[#007185] dark:text-[#FFD814] underline whitespace-nowrap cursor-pointer"
            >
              Inspect Status
            </button>
          }
        />
      )}

      {(validationError || launchError) && (
        <AlertBanner
          variant={isRateLimitError ? 'warning' : 'error'}
          title={
            isRateLimitError
              ? requiresQuotaReset
                ? 'AI Quota Reset Required:'
                : 'AI Rate Limit Exceeded:'
              : undefined
          }
          message={
            validationError ||
            (isRateLimitError
              ? requiresQuotaReset
                ? `${launchError} (Wait for daily quota reset before retrying.)`
                : retryCooldown > 0
                ? `${launchError} (Retry shortly — suggested wait: ${retryCooldown}s)`
                : `${launchError} (You can retry shortly.)`
              : launchError)
          }
          action={
            launchError && !validationError ? (
              <Button
                variant={isRateLimitError ? 'secondary' : 'danger'}
                size="sm"
                disabled={isStarting}
                onClick={() => handleLaunch()}
              >
                {isStarting ? 'Retrying...' : 'Retry Generate'}
              </Button>
            ) : undefined
          }
        />
      )}

      <form onSubmit={handleLaunch} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* Amazon Product-Style Stack Slider + Grid */}
          <Card
            title="1. Technology Stack"
            subtitle="Slide or click a technology card to select it for AI question generation"
          >
            <HorizontalSlider
              scrollAmount={320}
              ariaLabel="Technology track cards"
              trackClassName="gap-3.5 py-1"
            >
              {TECHNOLOGIES.map((tech) => {
                const Icon = tech.icon;
                const isSelected = selectedTech === tech.id;
                return (
                  <button
                    key={tech.id}
                    type="button"
                    onClick={() => setSelectedTech(tech.id)}
                    aria-pressed={isSelected}
                    className={`group w-[200px] sm:w-[215px] shrink-0 overflow-hidden rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between p-3 ${
                      isSelected
                        ? 'border-[#007185] bg-[#EDFDFF]/60 dark:border-[#FFD814] dark:bg-[#232F3E] ring-2 ring-[#007185]/30 dark:ring-[#FFD814]/35 shadow-md'
                        : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] hover:border-[#007185] dark:hover:border-slate-500'
                    }`}
                  >
                    <div>
                      <div className="relative h-28 w-full rounded-md overflow-hidden bg-[#131921] mb-2.5">
                        <img
                          src={tech.image}
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-cover object-center opacity-90 transition-transform duration-500 group-hover:scale-105"
                        />
                        <div
                          className={`absolute bottom-2 right-2 w-7 h-7 rounded-full flex items-center justify-center shadow-md ${
                            isSelected
                              ? 'bg-[#067D62] text-white'
                              : 'bg-[#FFD814] text-[#0F1111]'
                          }`}
                        >
                          {isSelected ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="inline-block rounded-sm bg-[#CC0C39] px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                          {tech.badge}
                        </span>
                        <Icon className="w-3.5 h-3.5 text-[#007185] dark:text-[#FEBD69]" />
                      </div>

                      <span className="text-sm font-bold text-[#0F1111] dark:text-white block">
                        {tech.name}
                      </span>
                      <p className="mt-1 text-xs text-[#565959] dark:text-slate-400 leading-snug line-clamp-2">
                        {tech.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </HorizontalSlider>
          </Card>

          <Card title="2. Difficulty Level" subtitle="Match question depth to your target interview bar">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {DIFFICULTIES.map((diff) => {
                const isSelected = selectedDifficulty === diff.id;
                return (
                  <button
                    key={diff.id}
                    type="button"
                    onClick={() => setSelectedDifficulty(diff.id)}
                    aria-pressed={isSelected}
                    className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#007185] bg-[#EDFDFF]/60 dark:border-[#FFD814] dark:bg-[#232F3E] ring-2 ring-[#007185]/30'
                        : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] hover:border-[#007185]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-bold text-[#0F1111] dark:text-white">
                        {diff.label}
                      </span>
                      <Badge variant={isSelected ? 'navy' : 'slate'} size="sm">
                        {diff.tag}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#565959] dark:text-slate-400 leading-snug">
                      {diff.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Card title="3. Question Count" subtitle="Length and pacing of session">
              <div className="grid grid-cols-2 gap-2.5">
                {QUESTION_COUNTS.map((item) => {
                  const isSelected = Number(selectedCount) === item.count;
                  return (
                    <button
                      key={item.count}
                      type="button"
                      onClick={() => setSelectedCount(item.count)}
                      aria-pressed={isSelected}
                      className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#007185] bg-[#EDFDFF]/60 dark:border-[#FFD814] dark:bg-[#232F3E] ring-2 ring-[#007185]/30'
                          : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] hover:border-[#007185]/60'
                      }`}
                    >
                      <div className="text-xs sm:text-sm font-bold text-[#0F1111] dark:text-white tabular-nums">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[#565959] dark:text-slate-400 mt-0.5 tabular-nums">
                        {item.duration}
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card title="4. Interview Format" subtitle="Technical vs. behavioral balance">
              <div className="space-y-2.5">
                {INTERVIEW_TYPES.map((type) => {
                  const Icon = type.icon;
                  const isSelected = selectedType === type.id;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => setSelectedType(type.id)}
                      aria-pressed={isSelected}
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-left flex items-start gap-3 transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#007185] bg-[#EDFDFF]/60 dark:border-[#FFD814] dark:bg-[#232F3E] ring-2 ring-[#007185]/30'
                          : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] hover:border-[#007185]/60'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isSelected ? 'text-[#007185] dark:text-[#FFD814]' : 'text-[#565959] dark:text-slate-400'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold text-[#0F1111] dark:text-white">
                          {type.title}
                        </div>
                        <div className="text-[11px] text-[#565959] dark:text-slate-400">
                          {type.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>

        {/* Sticky Session Summary (Amazon Checkout Box Style) */}
        <div className="lg:col-span-4 lg:sticky lg:top-36">
          <div className="overflow-hidden bg-white dark:bg-[#18202B] text-[#0F1111] dark:text-white rounded-lg border border-[#D5D9D9] dark:border-slate-700 shadow-card">
            <div className="relative h-28 w-full overflow-hidden bg-[#131921]">
              <img
                src={(TECHNOLOGIES.find((t) => t.id === selectedTech) || TECHNOLOGIES[0]).image}
                alt=""
                aria-hidden="true"
                className="h-full w-full object-cover object-center opacity-80"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(19, 25, 33, 0.2) 0%, rgba(19, 25, 33, 0.94) 100%)',
                }}
              />
              <div className="absolute bottom-3 left-5 right-5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFD814]">
                  Session Summary
                </span>
                <h2 className="text-lg font-extrabold text-white mt-0.5">
                  {selectedTech} Mock Interview
                </h2>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <dl className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-[#565959] dark:text-slate-400">Technology</dt>
                  <dd className="font-bold text-[#007185] dark:text-[#FFD814]">{selectedTech}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#565959] dark:text-slate-400">Difficulty</dt>
                  <dd className="font-semibold">{selectedDifficulty}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#565959] dark:text-slate-400">Questions</dt>
                  <dd className="font-semibold tabular-nums">{selectedCount} Questions</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#565959] dark:text-slate-400">Format</dt>
                  <dd className="font-semibold">{selectedType}</dd>
                </div>
                <div className="flex items-center justify-between pt-2.5 border-t border-slate-200 dark:border-slate-700">
                  <dt className="text-[#565959] dark:text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#FF9900]" />
                    Estimated Time
                  </dt>
                  <dd className="font-bold tabular-nums">{currentCountObj.duration}</dd>
                </div>
              </dl>

              {(user?.targetRole || user?.experienceLevel) && (
                <div className="p-2.5 rounded-md bg-[#F7F8FA] dark:bg-[#0F141B] border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between">
                  <span className="text-[#565959] dark:text-slate-300 truncate">
                    Candidate: <strong className="text-[#0F1111] dark:text-white">{user.targetRole || user.experienceLevel}</strong>
                  </span>
                  <Link to="/profile" className="text-[#007185] dark:text-sky-400 hover:underline shrink-0 ml-2 font-semibold">
                    Edit
                  </Link>
                </div>
              )}

              <div className="p-3 rounded-md bg-[#F7F8FA] dark:bg-[#0F141B] border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[#007185] dark:text-[#FF9900]" />
                    <span>AI Evaluation Engine</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAIModal(true)}
                    className="text-[#007185] dark:text-sky-400 hover:underline font-semibold cursor-pointer"
                  >
                    Status
                  </button>
                </div>
                <p className="text-[11px] text-[#565959] dark:text-slate-400 leading-relaxed">
                  {aiStatus?.success
                    ? `Connected to ${aiStatus.provider || 'Groq'} (${aiStatus.model || 'active'}).`
                    : 'Questions and evaluations run through Spring Boot & FastAPI.'}
                </p>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isStarting}
                loading={isStarting}
                iconRight={ArrowRight}
                className="w-full"
              >
                {isStarting
                  ? 'Generating Questions...'
                  : launchError
                  ? 'Retry Start Interview'
                  : 'Start Interview'}
              </Button>
            </div>
          </div>
        </div>
      </form>

      <AIModelModal
        isOpen={showAIModal}
        onClose={() => setShowAIModal(false)}
        onConfigSaved={updateAIStatus}
      />
    </div>
  );
}
