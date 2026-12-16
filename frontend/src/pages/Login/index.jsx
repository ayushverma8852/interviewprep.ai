import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Compass,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  UserCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import FormInput from '../../components/common/FormInput';
import Button from '../../components/common/Button';
import AlertBanner from '../../components/common/AlertBanner';

export default function Login() {
  const navigate = useNavigate();
  const { login, loginAsDemo, authError, setAuthError, user, isAuthenticated } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setAuthError('Please enter your email or username and password.');
      return;
    }

    setIsLoading(true);
    try {
      const success = await login(email, password);
      if (success) {
        navigate('/');
      }
    } catch (err) {
      setAuthError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoAccess = async () => {
    setIsLoading(true);
    try {
      const success = await loginAsDemo();
      if (success) {
        navigate('/');
      }
    } catch (err) {
      setAuthError(err.message || 'Demo sign in failed. Verify the backend server is running.');
    } finally {
      setIsLoading(false);
    }
  };

  const isDemoEnabled = import.meta.env.DEV;

  const fillDemoCredentials = () => {
    if (!isDemoEnabled) return;
    setEmail('demo@interviewprep.ai');
    setPassword('DemoPass123!');
    setAuthError('');
  };

  return (
    <div className="min-h-screen bg-[#EAEDED] dark:bg-[#0F141B] flex flex-col lg:flex-row">
      {/* Left Amazon Dark Slate Showcase Panel */}
      <div className="hidden lg:flex lg:w-[50%] bg-[#131921] text-white p-10 xl:p-14 flex-col justify-between relative overflow-hidden">
        <img
          src="/images/auth-showcase.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, rgba(19, 25, 33, 0.94) 0%, rgba(19, 25, 33, 0.78) 55%, rgba(35, 47, 62, 0.92) 100%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 80% 25%, rgba(255, 153, 0, 0.18), transparent 52%)',
          }}
        />

        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/20 backdrop-blur-sm flex items-center justify-center text-[#FFD814]">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <span className="text-2xl font-extrabold tracking-tight text-white block leading-none">
                InterviewPrep <span className="text-[#FF9900]">.ai</span>
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#FEBD69] block mt-1">
                Technical Practice Studio
              </span>
            </div>
          </Link>

          <div className="mt-14 max-w-lg space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-[#FFD814] backdrop-blur-md">
              <ShieldCheck className="w-4 h-4 text-[#FF9900]" />
              <span>Spring Boot JWT &bull; FastAPI Groq Evaluation Engine</span>
            </div>

            <h1 className="text-4xl xl:text-[2.9rem] font-extrabold leading-[1.1] tracking-tight text-white">
              From Core{' '}
              <span className="text-[#FFD814]">Fundamentals</span> to Senior{' '}
              <span className="text-[#FEBD69]">System Clarity</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
              Curated technical &amp; behavioral interview sessions tailored to your target stack,
              scored on correctness, relevance, and depth with benchmark ideal answers.
            </p>
          </div>

          <div className="mt-10 max-w-md rounded-lg border border-white/15 bg-white/95 p-4 text-[#0F1111] shadow-2xl backdrop-blur-xl space-y-3">
            <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2.5">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#C7511F]">
                <Sparkles className="w-3.5 h-3.5" />
                5-Pillar Evaluation Rubric
              </span>
              <span className="font-mono text-[11px] text-[#565959]">Live AI Feedback</span>
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs">
              {[
                { label: 'Technical Correctness', note: 'Precision, mechanics & edge cases' },
                { label: 'Answer Relevance & Depth', note: 'Direct alignment & architectural trade-offs' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-md bg-[#F7F8FA] border border-slate-200 px-3.5 py-2.5"
                >
                  <div>
                    <div className="font-semibold text-[#0F1111]">{item.label}</div>
                    <div className="text-[11px] text-[#565959]">{item.note}</div>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-[#067D62] shrink-0" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-4 border-t border-white/15 pt-5">
          <div>
            <div className="text-2xl font-extrabold text-[#FFD814]">6+</div>
            <div className="text-xs text-slate-300">Technical Tracks</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-[#FFD814]">Groq AI</div>
            <div className="text-xs text-slate-300">FastAPI Evaluator</div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-[#FFD814]">MySQL</div>
            <div className="text-xs text-slate-300">Persistent History</div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Form Panel */}
      <div className="flex-1 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-14">
        <div className="sm:mx-auto sm:w-full sm:max-w-[430px]">
          <div className="lg:hidden flex items-center justify-center gap-2.5 mb-7">
            <div className="w-10 h-10 rounded-lg bg-[#131921] flex items-center justify-center text-[#FFD814]">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <span className="text-2xl font-extrabold tracking-tight text-[#0F1111] dark:text-white block leading-none">
                InterviewPrep <span className="text-[#FF9900]">.ai</span>
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#007185] dark:text-[#FEBD69] block mt-0.5">
                Technical Studio
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-[#18202B] border border-[#D5D9D9] dark:border-slate-700 rounded-lg p-6 sm:p-8 shadow-card">
            <div className="mb-6">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#C7511F] dark:text-[#FEBD69]">
                Candidate Portal
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#0F1111] dark:text-white tracking-tight">
                Sign in to your workspace
              </h2>
              <p className="text-xs text-[#565959] dark:text-slate-400 mt-1">
                Enter your email or username and password to continue practicing.
              </p>
            </div>

            {isAuthenticated && user && (
              <div className="mb-5 p-3 rounded-md bg-[#F7F8FA] dark:bg-[#232F3E] border border-[#D5D9D9] dark:border-slate-700 flex items-center justify-between text-xs text-[#0F1111] dark:text-white">
                <span className="truncate">
                  Signed in as <strong>{user.name}</strong>
                </span>
                <Link
                  to="/"
                  className="text-[#007185] dark:text-[#FFD814] hover:underline font-semibold shrink-0 ml-2"
                >
                  Go to Dashboard
                </Link>
              </div>
            )}

            {isDemoEnabled && (
              <div className="mb-5 p-3.5 rounded-md bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#0F1111] dark:text-white">
                    Local Dev Demo Account
                  </span>
                  <button
                    type="button"
                    onClick={fillDemoCredentials}
                    className="text-[#007185] dark:text-[#FFD814] hover:underline font-semibold cursor-pointer"
                  >
                    Fill credentials
                  </button>
                </div>
                <p className="text-[#565959] dark:text-slate-400 font-mono text-[11px]">
                  demo@interviewprep.ai / DemoPass123!
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={UserCheck}
                  disabled={isLoading}
                  onClick={handleDemoAccess}
                  className="w-full"
                >
                  Sign in with Demo Account
                </Button>
              </div>
            )}

            {authError && (
              <AlertBanner variant="error" message={authError} className="mb-5" />
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <FormInput
                label="Email or Username"
                type="text"
                icon={Mail}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (authError) setAuthError('');
                }}
                placeholder="you@example.com"
                required
              />

              <FormInput
                label="Password"
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (authError) setAuthError('');
                }}
                placeholder="Enter your password"
                required
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-[#112A22]/45 hover:text-[#112A22] dark:text-[#FBF9F5]/50 dark:hover:text-white cursor-pointer flex items-center"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isLoading}
                iconRight={!isLoading ? ArrowRight : undefined}
                className="w-full"
              >
                {isLoading ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-700 text-center">
              <p className="text-xs text-[#565959] dark:text-slate-400">
                Don&apos;t have an account?{' '}
                <Link
                  to="/signup"
                  onClick={() => setAuthError('')}
                  className="font-semibold text-[#007185] dark:text-[#FFD814] hover:underline"
                >
                  Create an account
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
