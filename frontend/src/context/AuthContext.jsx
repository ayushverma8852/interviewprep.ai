import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

function getPreferredTechStorageKey(rawUser) {
  const keyId = rawUser?.id || rawUser?.email || rawUser?.username;
  return keyId ? `interviewprep_preferred_tech_${keyId}` : null;
}

function getAvatarStorageKey(rawUser) {
  const keyId = rawUser?.id || rawUser?.email || rawUser?.username;
  return keyId ? `interviewprep_avatar_${keyId}` : null;
}

function loadAvatar(rawUser) {
  if (typeof rawUser?.avatarUrl === 'string') return rawUser.avatarUrl;
  const storageKey = getAvatarStorageKey(rawUser);
  if (!storageKey) return '';
  try {
    return localStorage.getItem(storageKey) || '';
  } catch {
    return '';
  }
}

function loadPreferredTech(rawUser) {
  if (Array.isArray(rawUser?.preferredTech)) return rawUser.preferredTech;
  const storageKey = getPreferredTechStorageKey(rawUser);
  if (!storageKey) return [];
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore invalid local storage JSON
  }
  return [];
}

function formatUserData(rawUser) {
  if (!rawUser) return null;
  const name = rawUser.fullName || rawUser.name || rawUser.username || 'User';
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'IP';

  return {
    ...rawUser,
    name,
    fullName: rawUser.fullName || name,
    avatarInitials: rawUser.avatarInitials || initials,
    targetRole: rawUser.targetRole || '',
    experienceLevel: rawUser.experienceLevel || '',
    college: rawUser.college || '',
    degree: rawUser.degree || '',
    graduationYear: rawUser.graduationYear || '',
    bio: rawUser.bio || '',
    preferredTech: loadPreferredTech(rawUser),
    avatarUrl: loadAvatar(rawUser)
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('interviewprep_user');
      if (saved) return formatUserData(JSON.parse(saved));
    } catch (e) {
      console.error('Failed to parse cached user:', e);
    }
    return null;
  });

  const [authError, setAuthError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Validate session on mount against Spring Boot backend and handle mid-session 401 expirations
  useEffect(() => {
    let isMounted = true;
    async function verifySession() {
      const token = localStorage.getItem('token') || localStorage.getItem('interviewprep_jwt');
      if (token) {
        try {
          const profile = await authService.getCurrentUser();
          if (isMounted) {
            setUser(profile ? formatUserData(profile) : null);
          }
        } catch (err) {
          if (isMounted) {
            setUser(null);
          }
        }
      } else {
        if (isMounted) {
          setUser(null);
        }
      }
      if (isMounted) setIsLoading(false);
    }

    const handleUnauthorized = () => {
      if (isMounted) {
        setUser(null);
        setAuthError('Your session has expired. Please sign in again.');
      }
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    verifySession();
    return () => {
      isMounted = false;
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, []);

  // Sync to localStorage whenever user state changes
  useEffect(() => {
    if (user) {
      localStorage.setItem('interviewprep_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('interviewprep_user');
    }
  }, [user]);

  const login = async (usernameOrEmail, password) => {
    setAuthError('');
    const cleanIdentifier = (usernameOrEmail || '').trim();
    const cleanPassword = (password || '').trim();

    if (!cleanIdentifier || !cleanPassword) {
      const msg = 'Please provide both email/username and password.';
      setAuthError(msg);
      throw new Error(msg);
    }

    try {
      const res = await authService.login(cleanIdentifier, cleanPassword);
      if (res.user) {
        const formatted = formatUserData(res.user);
        setUser(formatted);
        return true;
      }
      return false;
    } catch (err) {
      const errMsg = err.message || 'Login failed. Please verify credentials.';
      setAuthError(errMsg);
      throw err;
    }
  };

  const loginAsDemo = async () => {
    setAuthError('');
    if (!import.meta.env.DEV) {
      const msg = 'Demo sign-in is disabled outside local development.';
      setAuthError(msg);
      throw new Error(msg);
    }
    try {
      const res = await authService.login('demo@interviewprep.ai', 'DemoPass123!');
      if (res.user) {
        const formatted = formatUserData(res.user);
        setUser(formatted);
        return true;
      }
      return false;
    } catch (err) {
      const errMsg = err.message || 'Demo login failed. Verify backend and MySQL service.';
      setAuthError(errMsg);
      throw err;
    }
  };

  const signup = async ({ name, email, password, targetRole, experienceLevel, username }) => {
    setAuthError('');
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanName = (name || '').trim();
    const cleanUsername = (username || cleanEmail.split('@')[0] || cleanName.toLowerCase().replace(/\s+/g, '')).trim();

    if (!cleanName || !cleanEmail || !password) {
      const msg = 'Please fill out all required fields.';
      setAuthError(msg);
      throw new Error(msg);
    }

    try {
      const res = await authService.register({
        username: cleanUsername,
        email: cleanEmail,
        password: password.trim(),
        fullName: cleanName,
        targetRole,
        experienceLevel
      });

      if (res.user) {
        const formatted = formatUserData(res.user);
        setUser(formatted);
        return true;
      }
      return false;
    } catch (err) {
      const errMsg = err.message || 'Registration failed. Please try a different email or username.';
      setAuthError(errMsg);
      throw err;
    }
  };

  const logout = () => {
    authService.logout();
    setUser(null);
    setAuthError('');
  };

  const updateProfile = async (updatedFields) => {
    try {
      const res = await authService.updateProfile({
        fullName: updatedFields.fullName || updatedFields.name,
        email: updatedFields.email,
        targetRole: updatedFields.targetRole,
        experienceLevel: updatedFields.experienceLevel,
        college: updatedFields.college,
        degree: updatedFields.degree,
        graduationYear: updatedFields.graduationYear,
        bio: updatedFields.bio
      });
      setUser(prev => {
        const nextPreferredTech = updatedFields.preferredTech ?? prev?.preferredTech ?? [];
        const merged = {
          ...prev,
          ...(res || {}),
          preferredTech: nextPreferredTech
        };
        const storageKey = getPreferredTechStorageKey(merged);
        if (storageKey) {
          try {
            localStorage.setItem(storageKey, JSON.stringify(nextPreferredTech));
          } catch {
            // ignore storage errors
          }
        }
        return formatUserData(merged);
      });
      return true;
    } catch (err) {
      console.error('Update profile error:', err);
      throw err;
    }
  };

  const updateProfilePhoto = (nextAvatarUrl) => {
    if (!user) return;
    const cleanUrl = typeof nextAvatarUrl === 'string' ? nextAvatarUrl : '';
    const storageKey = getAvatarStorageKey(user);
    if (storageKey) {
      try {
        if (cleanUrl) {
          localStorage.setItem(storageKey, cleanUrl);
        } else {
          localStorage.removeItem(storageKey);
        }
      } catch (err) {
        console.error('Failed to persist profile photo:', err);
        throw new Error('Image is too large for browser storage. Try a smaller photo.');
      }
    }
    setUser((prev) =>
      prev
        ? formatUserData({
            ...prev,
            avatarUrl: cleanUrl,
          })
        : null
    );
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        authError,
        setAuthError,
        login,
        loginAsDemo,
        signup,
        logout,
        updateProfile,
        updateProfilePhoto
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
