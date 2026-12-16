import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Compass,
  Mail,
  Lock,
  User,
  AtSign,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  UserCheck,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import FormInput from '../../components/common/FormInput';
import FormSelect from '../../components/common/FormSelect';
import Button from '../../components/common/Button';
import AlertBanner from '../../components/common/AlertBanner';

export default function Signup() {
  const navigate = useNavigate();
  const { signup, loginAsDemo, authError, setAuthError } = useAuth();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [targetRole, setTargetRole] = useState('Full Stack Developer');
  const [experienceLevel, setExperienceLevel] = useState('Fresher (0-1 yrs)');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setAuthError('');

    if (!name.trim() || !email.trim() || !password.trim()) {
      setLocalError('Please complete all required fields.');
      return;
    }

    const cleanUsername = username.trim();
    if (cleanUsername && !/^[a-zA-Z0-9._-]{3,50}$/.test(cleanUsername)) {
      setLocalError(
        'Username must be 3–50 characters using letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      const success = await signup({
        name,
        username: cleanUsername || undefined,
        email,
        password,
        targetRole,
        experienceLevel,
      });
      if (success) {
        navigate('/');
      }
    } catch (err) {
      setLocalError(err.message || 'Registration failed.');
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
      setLocalError(err.message || 'Demo login failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EAEDED] dark:bg-[#0F141B] flex flex-col lg:flex-row">
      {/* Left Amazon Dark Slate Panel */}
      <div className="hidden lg:flex lg:w-[48%] bg-[#131921] text-white p-10 xl:p-14 flex-col justify-between relative overflow-hidden">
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
              'radial-gradient(circle at 75% 20%, rgba(255, 153, 0, 0.16), transparent 55%)',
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

          <div className="mt-14 space-y-5 max-w-md">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-[#FFD814] backdrop-blur-md">
              <ShieldCheck className="w-4 h-4 text-[#FF9900]" />
              <span>Candidate Onboarding &bull; Personalized Tracks</span>
            </div>
            <h1 className="text-4xl xl:text-5xl font-extrabold leading-[1.1] tracking-tight text-white">
              Build Lasting{' '}
              <span className="text-[#FFD814]">Interview Readiness</span> Across Every Stack
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Create your candidate workspace to track score progression, surface missed concepts, and benchmark responses against ideal technical answers.
            </p>
          </div>

          <ul className="mt-8 space-y-3 text-sm text-slate-200">
            {[
              'Sessions tailored to your target role & experience level',
              'Persistent interview history and detailed 5-pillar reports',
              'Curated official study guides mapped to weak topics',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#FFD814] shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-slate-400 pt-6 border-t border-white/15">
          Stateless JWT Authentication &bull; Spring Boot, MySQL &amp; FastAPI
        </p>
      </div>

      {/* Right Registration Panel */}
      <div className="flex-1 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-14">
        <div className="sm:mx-auto sm:w-full sm:max-w-[460px]">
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
            <div className="mb-5">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#C7511F] dark:text-[#FEBD69]">
                New Candidate Profile
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#0F1111] dark:text-white tracking-tight">
                Create your account
              </h2>
              <p className="text-xs text-[#565959] dark:text-slate-400 mt-1">
                Set up your candidate profile to begin practicing.
              </p>
            </div>

            {import.meta.env.DEV && (
              <div className="mb-5 p-3 rounded-md bg-[#F7F8FA] dark:bg-[#0F141B] border border-[#D5D9D9] dark:border-slate-700 flex items-center justify-between text-xs">
                <span className="text-[#565959] dark:text-slate-300">Want to explore first?</span>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleDemoAccess}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#007185] dark:text-[#FFD814] hover:underline cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Use Demo Account</span>
                </button>
              </div>
            )}

            {(localError || authError) && (
              <AlertBanner
                variant="error"
                message={localError || authError}
                className="mb-5"
              />
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormInput
                  label="Full Name"
                  type="text"
                  icon={User}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Alex Johnson"
                  required
                />

                <FormInput
                  label="Username (Optional)"
                  type="text"
                  icon={AtSign}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="alex.johnson"
                />
              </div>

              <FormInput
                label="Email Address"
                type="email"
                icon={Mail}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@college.edu"
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormSelect
                  label="Target Role"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  options={[
                    { value: 'Software Developer', label: 'Software Developer' },
                    { value: 'Frontend Developer', label: 'Frontend Developer' },
                    { value: 'Backend Developer', label: 'Backend Developer' },
                    { value: 'Full Stack Developer', label: 'Full Stack Developer' },
                    { value: 'Data Engineer', label: 'Data Engineer' },
                  ]}
                />

                <FormSelect
                  label="Experience Level"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  options={[
                    { value: 'Fresher (0-1 yrs)', label: 'Fresher (0-1 yrs)' },
                    { value: 'Junior (1-2 yrs)', label: 'Junior (1-2 yrs)' },
                    { value: 'Mid-level (3+ yrs)', label: 'Mid-level (3+ yrs)' },
                  ]}
                />
              </div>

              <FormInput
                label="Password (minimum 6 characters)"
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a password"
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

              <FormInput
                label="Confirm Password"
                type={showPassword ? 'text' : 'password'}
                icon={Lock}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                required
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isLoading}
                iconRight={!isLoading ? ArrowRight : undefined}
                className="w-full mt-2"
              >
                {isLoading ? 'Creating account...' : 'Create Account'}
              </Button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-700 text-center">
              <p className="text-xs text-[#565959] dark:text-slate-400">
                Already have an account?{' '}
                <Link
                  to="/login"
                  onClick={() => setAuthError('')}
                  className="font-semibold text-[#007185] dark:text-[#FFD814] hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
