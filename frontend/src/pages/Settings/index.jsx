import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Cpu,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  Save,
  LogOut,
  User,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { checkAiServiceStatus } from '../../services/aiService';
import PageHeader from '../../components/common/PageHeader';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import AlertBanner from '../../components/common/AlertBanner';

const PREFS_STORAGE_KEY = 'interviewprep_ui_prefs';

function loadSavedPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore invalid local preference JSON
  }
  return {
    showTimerByDefault: true,
    showHintsToggle: true,
    confirmBeforeSubmit: true,
  };
}

export default function Settings() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const [isTesting, setIsTesting] = useState(false);
  const [aiStatus, setAiStatus] = useState(null);
  const [prefs, setPrefs] = useState(loadSavedPrefs);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleCheckConnection = async () => {
    setIsTesting(true);
    const result = await checkAiServiceStatus();
    setIsTesting(false);
    setAiStatus(result);
  };

  useEffect(() => {
    handleCheckConnection();
  }, []);

  const handleSavePrefs = (e) => {
    e.preventDefault();
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    setSavedNotice(true);
    toast.success('Workspace preferences saved.');
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & System Diagnostics"
        description="Inspect backend AI microservice health, customize theme and session preferences, and manage your account."
      />

      {savedNotice && (
        <AlertBanner variant="success" message="Workspace preferences saved in this browser." />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <Card
            title="Backend & AI Service Health"
            subtitle="Live status reported by Spring Boot (/api/health) and FastAPI AI microservice"
            action={
              aiStatus && (
                <Badge
                  variant={
                    aiStatus.state === 'READY'
                      ? 'emerald'
                      : aiStatus.state === 'DEGRADED'
                      ? 'amber'
                      : 'rose'
                  }
                  dot
                >
                  {aiStatus.state === 'READY'
                    ? 'Ready'
                    : aiStatus.state === 'DEGRADED'
                    ? 'Degraded'
                    : 'Unavailable'}
                </Badge>
              )
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700">
                  <span className="text-[#565959] dark:text-slate-400 block">
                    Connection State
                  </span>
                  <span className="font-semibold text-[#0F1111] dark:text-white mt-0.5 inline-flex items-center gap-1.5">
                    {isTesting ? (
                      'Checking...'
                    ) : aiStatus?.state === 'READY' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#067D62] dark:text-emerald-400" />
                        Ready (Reachable)
                      </>
                    ) : aiStatus?.state === 'DEGRADED' ? (
                      <>
                        <AlertCircle className="w-3.5 h-3.5 text-[#FF9900] dark:text-[#FEBD69]" />
                        Degraded (Upstream Failed)
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5 text-[#CC0C39] dark:text-rose-400" />
                        Unavailable
                      </>
                    )}
                  </span>
                </div>

                <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700">
                  <span className="text-[#565959] dark:text-slate-400 block">AI Provider</span>
                  <span className="font-semibold text-[#0F1111] dark:text-white mt-0.5 block capitalize">
                    {aiStatus?.provider || 'Groq'}
                  </span>
                </div>

                <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700">
                  <span className="text-[#565959] dark:text-slate-400 block">
                    Configured Model
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#007185] dark:text-[#FEBD69] mt-0.5 block break-all">
                    {aiStatus?.model || 'Not reported'}
                  </span>
                </div>
              </div>

              {aiStatus && !aiStatus.success && (
                <AlertBanner
                  variant="error"
                  title="Diagnostic Error:"
                  message={aiStatus.error || 'Could not reach Spring Boot or FastAPI AI service.'}
                />
              )}

              <div className="p-3.5 rounded-lg border border-[#D5D9D9] dark:border-slate-700 flex items-start gap-2.5 text-xs text-[#565959] dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 text-[#067D62] dark:text-emerald-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  API keys and LLM configuration are managed exclusively on the backend in{' '}
                  <code className="px-1.5 py-0.5 rounded bg-[#F0F2F2] dark:bg-[#232F3E] text-[#0F1111] dark:text-[#FEBD69] font-mono text-[11px]">
                    ai-service/.env
                  </code>
                  . Credentials are never exposed to or stored in the browser.
                </p>
              </div>

              <div className="flex justify-end">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={isTesting ? RefreshCw : Cpu}
                  disabled={isTesting}
                  onClick={handleCheckConnection}
                >
                  {isTesting ? 'Checking Connection...' : 'Test Backend Connection'}
                </Button>
              </div>
            </div>
          </Card>

          {/* Appearance Theme Selector */}
          <Card
            title="Appearance"
            subtitle="Switch between crisp Amazon Light Theme and Slate Dark Mode across the entire workspace"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <button
                type="button"
                aria-pressed={theme === 'light'}
                onClick={() => {
                  setTheme('light');
                  toast.success('Light theme activated.');
                }}
                className={`p-3.5 rounded-lg border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'border-[#007185] bg-[#EDFDFF]/60 dark:bg-[#232F3E] ring-2 ring-[#007185]/30'
                    : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] hover:border-[#007185]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-md bg-white border border-slate-300 flex items-center justify-center text-[#FF9900] shadow-xs shrink-0">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-[#0F1111] dark:text-white">
                      Light Theme
                    </div>
                    <div className="text-[#565959] dark:text-slate-400">
                      Crisp white cards &amp; slate marketplace bar
                    </div>
                  </div>
                </div>
                {theme === 'light' && (
                  <Badge variant="brand" size="sm">
                    Active
                  </Badge>
                )}
              </button>

              <button
                type="button"
                aria-pressed={theme === 'dark'}
                onClick={() => {
                  setTheme('dark');
                  toast.success('Dark theme activated.');
                }}
                className={`p-3.5 rounded-lg border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'border-[#FFD814] bg-[#232F3E] ring-2 ring-[#FFD814]/35'
                    : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] hover:border-[#007185]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-md bg-[#131921] border border-slate-700 flex items-center justify-center text-[#FFD814] shrink-0">
                    <Moon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-[#0F1111] dark:text-white">
                      Dark Theme
                    </div>
                    <div className="text-[#565959] dark:text-slate-400">
                      Deep slate night mode with amber accents
                    </div>
                  </div>
                </div>
                {theme === 'dark' && (
                  <Badge variant="brand" size="sm">
                    Active
                  </Badge>
                )}
              </button>
            </div>
          </Card>

          <Card
            title="Session Preferences"
            subtitle="Client-side practice behavior stored in this browser"
          >
            <form onSubmit={handleSavePrefs} className="space-y-3 text-xs">
              <label className="flex items-center justify-between p-3.5 rounded-lg border border-[#D5D9D9] dark:border-slate-700 hover:bg-[#F7FAFA] dark:hover:bg-[#232F3E]/40 cursor-pointer">
                <div>
                  <div className="font-bold text-[#0F1111] dark:text-white">
                    Show Session Elapsed Timer
                  </div>
                  <div className="text-[#565959] dark:text-slate-400 mt-0.5">
                    Display the elapsed session clock during active interviews.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.showTimerByDefault}
                  onChange={(e) =>
                    setPrefs({ ...prefs, showTimerByDefault: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#007185] dark:accent-[#FF9900] rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-lg border border-[#D5D9D9] dark:border-slate-700 hover:bg-[#F7FAFA] dark:hover:bg-[#232F3E]/40 cursor-pointer">
                <div>
                  <div className="font-bold text-[#0F1111] dark:text-white">
                    Allow Preparation Hints
                  </div>
                  <div className="text-[#565959] dark:text-slate-400 mt-0.5">
                    Enable the hint toggle on interview questions when hints are available.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.showHintsToggle}
                  onChange={(e) =>
                    setPrefs({ ...prefs, showHintsToggle: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#007185] dark:accent-[#FF9900] rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3.5 rounded-lg border border-[#D5D9D9] dark:border-slate-700 hover:bg-[#F7FAFA] dark:hover:bg-[#232F3E]/40 cursor-pointer">
                <div>
                  <div className="font-bold text-[#0F1111] dark:text-white">
                    Submission Confirmation Prompt
                  </div>
                  <div className="text-[#565959] dark:text-slate-400 mt-0.5">
                    Review answered vs. unanswered question count before triggering evaluation.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.confirmBeforeSubmit}
                  onChange={(e) =>
                    setPrefs({ ...prefs, confirmBeforeSubmit: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#007185] dark:accent-[#FF9900] rounded cursor-pointer"
                />
              </label>

              <div className="pt-2 flex justify-end">
                <Button type="submit" variant="primary" size="sm" icon={Save}>
                  Save Preferences
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card title="Account & Session" subtitle="Active JWT session and profile actions">
            <div className="space-y-4 text-xs">
              <div className="p-3.5 rounded-lg bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700 space-y-1">
                <div className="font-bold text-[#0F1111] dark:text-white">
                  {user?.name || 'Candidate'}
                </div>
                <div className="text-[#565959] dark:text-slate-400 break-all">
                  {user?.email}
                </div>
                <div className="text-[11px] text-[#007185] dark:text-[#FEBD69] pt-1 font-semibold">
                  Authenticated via Spring Security JWT
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <Link to="/profile" className="w-full">
                  <Button variant="secondary" size="sm" icon={User} className="w-full">
                    Edit Profile
                  </Button>
                </Link>
                <Button
                  variant="danger"
                  size="sm"
                  icon={LogOut}
                  onClick={handleLogout}
                  className="w-full"
                >
                  Sign Out
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
