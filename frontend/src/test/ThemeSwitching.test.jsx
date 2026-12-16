import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import { ThemeProvider, THEME_STORAGE_KEY } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import Settings from '../pages/Settings';
import Resources from '../pages/Resources';
import * as aiServiceModule from '../services/aiService';
import * as AuthContextModule from '../context/AuthContext';
import * as InterviewContextModule from '../context/InterviewContext';
import * as historyServiceModule from '../services/historyService';

describe('Centralized Theme Switching & Persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';

    vi.spyOn(aiServiceModule, 'checkAiServiceStatus').mockResolvedValue({
      success: true,
      state: 'READY',
      provider: 'groq',
      model: 'openai/gpt-oss-120b',
    });

    vi.spyOn(historyServiceModule.historyService, 'getPerformanceAnalytics').mockResolvedValue({
      weakTopics: [],
    });

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 1, name: 'Test User', email: 'test@example.com' },
      logout: vi.fn(),
    });

    vi.spyOn(InterviewContextModule, 'useInterview').mockReturnValue({
      history: [],
    });
  });

  it('switches between Light Theme and Dark Theme and updates html classes and localStorage', async () => {
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <ThemeProvider>
          <ToastProvider>
            <Settings />
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Ready \(Reachable\)/i)).toBeInTheDocument();
    });

    const lightBtn = screen.getByRole('button', { name: /light theme/i });
    const darkBtn = screen.getByRole('button', { name: /dark theme/i });

    expect(lightBtn).toHaveAttribute('aria-pressed', 'true');
    expect(darkBtn).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    // Switch to Dark Theme
    fireEvent.click(darkBtn);
    expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
    expect(lightBtn).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    // Switch back to Light Theme
    fireEvent.click(lightBtn);
    expect(lightBtn).toHaveAttribute('aria-pressed', 'true');
    expect(darkBtn).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('restores saved dark theme from localStorage on reload and keeps it across route changes', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <ThemeProvider>
          <ToastProvider>
            <nav>
              <Link to="/resources">Go Resources</Link>
              <Link to="/settings">Go Settings</Link>
            </nav>
            <Routes>
              <Route path="/settings" element={<Settings />} />
              <Route path="/resources" element={<Resources />} />
            </Routes>
          </ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Ready \(Reachable\)/i)).toBeInTheDocument();
    });

    const darkBtn = screen.getByRole('button', { name: /dark theme/i });
    expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    // Navigate to Resources and confirm dark theme persists
    fireEvent.click(screen.getByText('Go Resources'));
    await waitFor(() => {
      expect(screen.getByText(/Study Resources/i)).toBeInTheDocument();
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });
});
