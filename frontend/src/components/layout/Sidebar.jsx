import React from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PlayCircle,
  ListChecks,
  History,
  BarChart3,
  BookOpen,
  User,
  Settings,
  X,
  LogOut,
  Terminal,
  Code2,
  FileCode,
  Atom,
  Server,
  Database,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const navItems = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Start Interview', path: '/start-interview', icon: PlayCircle },
  { name: 'MCQ Practice', path: '/mcq-practice', icon: ListChecks },
  { name: 'Interview History', path: '/history', icon: History },
  { name: 'Performance', path: '/performance', icon: BarChart3 },
  { name: 'Study Resources', path: '/resources', icon: BookOpen },
  { name: 'Profile & Photo', path: '/profile', icon: User },
  { name: 'Settings & Theme', path: '/settings', icon: Settings },
];

const stackShortcuts = [
  { name: 'Java & JVM', path: '/start-interview?tech=Java', icon: Terminal },
  { name: 'Python & Async', path: '/start-interview?tech=Python', icon: Code2 },
  { name: 'JavaScript ES6+', path: '/start-interview?tech=JavaScript', icon: FileCode },
  { name: 'React Architecture', path: '/start-interview?tech=React', icon: Atom },
  { name: 'Spring Boot APIs', path: '/start-interview?tech=Spring%20Boot', icon: Server },
  { name: 'SQL & Indexing', path: '/start-interview?tech=SQL', icon: Database },
];

export default function Sidebar({ isOpen, onClose }) {
  const navigate = useNavigate();
  const { logout, user } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
    if (onClose) onClose();
  };

  const initials =
    user?.avatarInitials || (user?.name ? user.name.slice(0, 2).toUpperCase() : 'IP');

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F1111]/70 backdrop-blur-xs transition-opacity"
          onClick={onClose}
        />
      )}

      {/* Amazon Slide-Over Left "All" Menu Drawer */}
      <aside
        aria-label="Primary Navigation"
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 sm:w-80 bg-white dark:bg-[#18202B] text-[#0F1111] dark:text-[#F3F4F6] border-r border-slate-200 dark:border-slate-700 flex flex-col justify-between transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* Amazon Dark Header Greeting Strip */}
        <div className="bg-[#232F3E] text-white px-5 py-3.5 flex items-center justify-between">
          <Link
            to="/profile"
            onClick={onClose}
            className="flex items-center gap-3 min-w-0"
          >
            <div className="w-8 h-8 rounded-full overflow-hidden bg-[#FF9900] text-[#0F1111] font-bold text-xs flex items-center justify-center shrink-0 ring-1 ring-white/25">
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name || user.fullName || 'Candidate avatar'}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">
                Hello, {user?.name || 'Candidate'}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {user?.targetRole || 'InterviewPrep Studio'}
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700">
          {/* Primary Workspace Links */}
          <div className="py-3 px-3">
            <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
              Interview Studio
            </div>
            <nav className="space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onClose}
                    end={item.path === '/'}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#EAEDED] dark:bg-[#232F3E] text-[#0F1111] dark:text-[#FFD814] font-bold border-l-4 border-[#FF9900]'
                          : 'text-[#0F1111]/85 dark:text-slate-200 hover:bg-[#F3F4F6] dark:hover:bg-[#232F3E]/70'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 text-[#007185] dark:text-[#FEBD69] shrink-0" />
                    <span>{item.name}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Technology Track Departments */}
          <div className="py-3 px-3">
            <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
              Shop by Stack
            </div>
            <div className="space-y-0.5">
              {stackShortcuts.map((stack) => {
                const Icon = stack.icon;
                return (
                  <Link
                    key={stack.name}
                    to={stack.path}
                    onClick={onClose}
                    className="flex items-center gap-3 px-3 py-2 rounded-md text-xs sm:text-sm font-medium text-[#0F1111]/85 dark:text-slate-200 hover:bg-[#F3F4F6] dark:hover:bg-[#232F3E]/70 transition-colors"
                  >
                    <Icon className="w-4 h-4 text-[#565959] dark:text-slate-400 shrink-0" />
                    <span>{stack.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Sign Out */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#131921]">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-md border border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#18202B] text-xs font-bold text-[#CC0C39] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
