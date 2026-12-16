import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  Search,
  ChevronDown,
  User,
  Settings,
  LogOut,
  Cpu,
  Sun,
  Moon,
  MapPin,
  History,
  Play,
  X,
} from 'lucide-react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import AIModelModal from '../common/AIModelModal';
import { checkAiServiceStatus } from '../../services/aiService';

const PRIMARY_LINKS = [
  { name: 'Dashboard', path: '/', end: true },
  { name: 'Start Interview', path: '/start-interview' },
  { name: 'MCQ Practice', path: '/mcq-practice' },
  { name: 'Interview History', path: '/history' },
  { name: 'Performance', path: '/performance' },
  { name: 'Study Resources', path: '/resources' },
  { name: 'Profile', path: '/profile' },
  { name: 'Settings', path: '/settings' },
];

const QUICK_SUBNAV = [
  { label: 'All Stacks', to: '/start-interview' },
  { label: 'MCQ Practice', to: '/mcq-practice' },
  { label: 'Java', to: '/start-interview?tech=Java' },
  { label: 'Python', to: '/start-interview?tech=Python' },
  { label: 'JavaScript', to: '/start-interview?tech=JavaScript' },
  { label: 'React', to: '/start-interview?tech=React' },
  { label: 'Spring Boot', to: '/start-interview?tech=Spring%20Boot' },
  { label: 'SQL', to: '/start-interview?tech=SQL' },
  { label: 'Analytics', to: '/performance' },
  { label: 'Documentation', to: '/resources' },
];

export default function TopNavbar({ onMenuToggle }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showAIModal, setShowAIModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [aiStatus, setAiStatus] = useState({
    checked: false,
    success: false,
    state: 'UNAVAILABLE',
    model: '',
  });
  const dropdownRef = useRef(null);

  const updateAIStatus = async () => {
    try {
      const res = await checkAiServiceStatus();
      setAiStatus({
        checked: true,
        success: Boolean(res?.success),
        state: res?.state || (res?.success ? 'READY' : 'UNAVAILABLE'),
        model: res?.model || '',
      });
    } catch {
      setAiStatus({ checked: true, success: false, state: 'UNAVAILABLE', model: '' });
    }
  };

  useEffect(() => {
    updateAIStatus();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowUserDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const initials =
    user?.avatarInitials || (user?.name ? user.name.slice(0, 2).toUpperCase() : 'IP');
  const firstName = user?.name ? user.name.split(' ')[0] : 'Candidate';

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      navigate(`/history?q=${encodeURIComponent(q)}`);
      return;
    }
    navigate('/history');
  };

  const handleLogout = () => {
    setShowUserDropdown(false);
    logout();
    navigate('/login');
  };

  return (
    <>
      <header className="sticky top-0 z-30 w-full shadow-sm">
        {/* Tier 1: Amazon Primary Dark Header (#131921) */}
        <div className="bg-[#131921] text-white px-3 sm:px-5 lg:px-6 py-2 flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5 sm:gap-4">
          {/* Left: Brand + Target Track Pill */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              to="/"
              className="flex items-center gap-2 px-2 py-1 rounded border border-transparent hover:border-white/70 transition-colors"
            >
              <div className="flex flex-col leading-none">
                <div className="flex items-baseline gap-0.5">
                  <span className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                    InterviewPrep
                  </span>
                  <span className="text-xs font-bold text-[#FF9900]">.ai</span>
                </div>
                <span className="h-[2.5px] w-14 rounded-full bg-gradient-to-r from-[#FF9900] to-[#FFD814] mt-0.5" />
              </div>
            </Link>

            <Link
              to="/profile"
              className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded border border-transparent hover:border-white/70 transition-colors text-left"
              title="Update target role and experience level"
            >
              <MapPin className="w-4 h-4 text-white/90 shrink-0 mt-1" />
              <div className="leading-tight">
                <span className="text-[11px] text-slate-300 block">Target Track</span>
                <span className="text-xs font-bold text-white max-w-[150px] truncate block">
                  {user?.targetRole || 'Software Engineer'}
                </span>
              </div>
            </Link>
          </div>

          {/* Center: Sleek AI Studio Command Search Pill */}
          <form
            onSubmit={handleSearch}
            className="order-last md:order-none w-full md:flex-1 max-w-xl flex items-center gap-2 h-10 px-3.5 rounded-full bg-[#232F3E]/90 hover:bg-[#232F3E] border border-white/15 focus-within:border-[#FFD814]/80 focus-within:bg-[#1E293B] focus-within:ring-2 focus-within:ring-[#FFD814]/25 transition-all"
          >
            <Search className="w-4 h-4 text-[#FEBD69] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search past sessions, stacks, or topics..."
              aria-label="Search interview history"
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              aria-label="Submit search"
              className="inline-flex items-center px-3 py-1 rounded-full bg-white/10 hover:bg-[#FFD814] text-slate-200 hover:text-[#0F1111] text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              Search
            </button>
          </form>

          {/* Right: AI Status, Theme Toggle, Account & Lists, Sessions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAIModal(true)}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-transparent hover:border-white/70 text-xs font-semibold text-white transition-colors cursor-pointer"
              title="Check AI service status"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  !aiStatus.checked
                    ? 'bg-slate-400'
                    : aiStatus.state === 'READY'
                    ? 'bg-emerald-400'
                    : aiStatus.state === 'DEGRADED'
                    ? 'bg-[#FF9900]'
                    : 'bg-rose-500'
                }`}
              />
              <span>
                {!aiStatus.checked
                  ? 'AI Check...'
                  : aiStatus.state === 'READY'
                  ? 'AI Ready'
                  : aiStatus.state === 'DEGRADED'
                  ? 'Degraded'
                  : 'Offline'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded border border-transparent hover:border-white/70 text-slate-200 hover:text-[#FFD814] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setShowUserDropdown((prev) => !prev)}
                className="flex items-center gap-2 px-2 py-1 rounded border border-transparent hover:border-white/70 transition-colors cursor-pointer"
                aria-expanded={showUserDropdown}
              >
                <div className="w-7 h-7 rounded-full overflow-hidden bg-[#FF9900] text-[#0F1111] font-bold text-xs flex items-center justify-center shrink-0 ring-1 ring-white/25">
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user?.name || 'Candidate avatar'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <span className="text-[10px] text-slate-300 block">
                    Hello, {firstName}
                  </span>
                  <span className="text-xs font-bold text-white flex items-center gap-0.5">
                    <span>Account &amp; Profile</span>
                    <ChevronDown className="w-3 h-3 opacity-75" />
                  </span>
                </div>
              </button>

              {showUserDropdown && (
                <div className="absolute right-0 mt-1.5 w-60 bg-white dark:bg-[#18202B] rounded-lg shadow-popover border border-[#D5D9D9] dark:border-slate-700 py-2 z-50 text-xs animate-page-enter text-[#0F1111] dark:text-[#F3F4F6]">
                  <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-700">
                    <div className="font-bold text-sm truncate">{user?.name}</div>
                    <div className="text-[11px] text-[#565959] dark:text-slate-400 truncate">
                      {user?.email}
                    </div>
                  </div>

                  <div className="py-1">
                    <Link
                      to="/profile"
                      onClick={() => setShowUserDropdown(false)}
                      className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#F3F4F6] dark:hover:bg-[#232F3E] font-medium"
                    >
                      <User className="w-4 h-4 text-[#007185] dark:text-[#FEBD69]" />
                      <span>Candidate Profile &amp; Photo</span>
                    </Link>

                    <Link
                      to="/settings"
                      onClick={() => setShowUserDropdown(false)}
                      className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#F3F4F6] dark:hover:bg-[#232F3E] font-medium"
                    >
                      <Settings className="w-4 h-4 text-[#007185] dark:text-[#FEBD69]" />
                      <span>Theme &amp; Settings</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        setShowUserDropdown(false);
                        setShowAIModal(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 hover:bg-[#F3F4F6] dark:hover:bg-[#232F3E] font-medium text-left cursor-pointer"
                    >
                      <Cpu className="w-4 h-4 text-[#007185] dark:text-[#FEBD69]" />
                      <span>AI Service Status</span>
                    </button>
                  </div>

                  <div className="pt-1 border-t border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-[#CC0C39] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/history"
              className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded border border-transparent hover:border-white/70 transition-colors leading-tight"
            >
              <History className="w-4 h-4 text-[#FEBD69]" />
              <div>
                <span className="text-[10px] text-slate-300 block">Sessions</span>
                <span className="text-xs font-bold text-white">&amp; Reports</span>
              </div>
            </Link>
          </div>
        </div>

        {/* Tier 2: Amazon Secondary Dark Slate Sub-Navbar (#232F3E) */}
        <div className="bg-[#232F3E] text-white px-3 sm:px-5 lg:px-6 h-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
            <button
              type="button"
              onClick={onMenuToggle}
              aria-label="Toggle navigation menu"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-transparent hover:border-white/80 text-xs font-bold text-white shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <span>All</span>
            </button>

            <nav aria-label="Workspace navigation" className="flex items-center gap-0.5">
              {PRIMARY_LINKS.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.end}
                  className={({ isActive }) =>
                    `px-2.5 py-1 rounded border text-xs font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'border-[#FFD814]/80 bg-white/10 text-[#FFD814] font-semibold'
                        : 'border-transparent text-slate-100 hover:border-white/70 hover:text-white'
                    }`
                  }
                >
                  {item.name}
                </NavLink>
              ))}
            </nav>
          </div>

          {location.pathname !== '/interview-session' && (
            <Link
              to="/start-interview"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Start Mock Interview</span>
            </Link>
          )}
        </div>

        {/* Tier 3: Amazon Quick Sub-Links Bar (Light White / Dark Card Strip) */}
        <div className="bg-white dark:bg-[#18202B] border-b border-slate-200 dark:border-slate-700/80 px-3 sm:px-5 lg:px-6 h-8 flex items-center gap-4 overflow-x-auto no-scrollbar text-[11px] font-medium text-[#0F1111] dark:text-slate-300">
          <span className="font-bold text-[#0F1111] dark:text-white whitespace-nowrap shrink-0">
            Quick Tracks:
          </span>
          {QUICK_SUBNAV.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              className="whitespace-nowrap shrink-0 hover:text-[#C7511F] dark:hover:text-[#FFD814] hover:underline transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </header>

      <AIModelModal
        isOpen={showAIModal}
        onClose={() => setShowAIModal(false)}
        onConfigSaved={updateAIStatus}
      />
    </>
  );
}
