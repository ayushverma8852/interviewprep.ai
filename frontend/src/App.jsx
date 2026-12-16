import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { InterviewProvider } from './context/InterviewContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import DashboardLayout from './components/layout/DashboardLayout';
import LoadingSpinner from './components/common/LoadingSpinner';
import Dashboard from './pages/Dashboard';
import StartInterview from './pages/StartInterview';
import InterviewSession from './pages/InterviewSession';
import Evaluation from './pages/Evaluation';
import History from './pages/History';
import McqPractice from './pages/McqPractice';
import McqSession from './pages/McqSession';
import McqResult from './pages/McqResult';
import Profile from './pages/Profile';
import Performance from './pages/Performance';
import Resources from './pages/Resources';
import Settings from './pages/Settings';
import Login from './pages/Login';
import Signup from './pages/Signup';

// Protected Route Component
function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return <LoadingSpinner fullScreen label="Verifying session..." />;
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

// Public Route Component (redirects to dashboard if already signed in)
function PublicRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return <LoadingSpinner fullScreen label="Loading workspace..." />;
  }
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <InterviewProvider>
            <BrowserRouter>
              <Routes>
                {/* Public Auth Routes */}
                <Route
                  path="/login"
                  element={
                    <PublicRoute>
                      <Login />
                    </PublicRoute>
                  }
                />
                <Route
                  path="/signup"
                  element={
                    <PublicRoute>
                      <Signup />
                    </PublicRoute>
                  }
                />

                {/* Protected Application Routes inside DashboardLayout */}
                <Route
                  element={
                    <ProtectedRoute>
                      <DashboardLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/start-interview" element={<StartInterview />} />
                  <Route path="/interview-session" element={<InterviewSession />} />
                  <Route path="/evaluation" element={<Evaluation />} />
                  <Route path="/mcq-practice" element={<McqPractice />} />
                  <Route path="/mcq-session" element={<McqSession />} />
                  <Route path="/mcq-session/:attemptId" element={<McqSession />} />
                  <Route path="/mcq-result/:attemptId" element={<McqResult />} />
                  <Route path="/history" element={<History />} />
                  <Route path="/attempts" element={<History />} />
                  <Route path="/performance" element={<Performance />} />
                  <Route path="/resources" element={<Resources />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </InterviewProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
