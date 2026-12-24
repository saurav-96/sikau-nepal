'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { I18nProvider } from '@/lib/i18n';
import { installStaticDemoFetchShim } from '@/lib/static-demo/fetch-shim';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';
const IS_STATIC_PAGES = process.env.NEXT_PUBLIC_STATIC_PAGES === 'true';

if (typeof window !== 'undefined' && IS_STATIC_PAGES) {
  installStaticDemoFetchShim();
}

const ThemeContext = createContext({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  mounted: false,
});

const AuthContext = createContext({
  user: null,
  loading: true,
  refreshUser: async () => null,
  logout: async () => {},
  demoMode: false,
  appMode: 'unconfigured',
});

function applyDocumentTheme(nextTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (nextTheme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.dataset.theme = nextTheme;
}

export function AppProviders({ children, initialDemoMode = false, appMode: initialAppMode = 'unconfigured' }) {
  const [theme, setThemeState] = useState('light');
  const [mounted, setMounted] = useState(false);

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(Boolean(initialDemoMode || IS_STATIC_PAGES));
  const [appMode, setAppMode] = useState(IS_STATIC_PAGES ? 'demo' : initialAppMode);

  // Initialize theme from DOM/localStorage without flicker
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem('sikau_theme');
      const prefersDark =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const initial =
        stored === 'dark' || stored === 'light' ? stored : prefersDark ? 'dark' : 'light';
      setThemeState(initial);
      applyDocumentTheme(initial);
    } catch {
      setThemeState('light');
    }
    setMounted(true);
  }, []);

  const setTheme = useCallback((next) => {
    const resolved = next === 'dark' ? 'dark' : 'light';
    setThemeState(resolved);
    applyDocumentTheme(resolved);
    try {
      window.localStorage.setItem('sikau_theme', resolved);
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      applyDocumentTheme(next);
      try {
        window.localStorage.setItem('sikau_theme', next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Register public app-shell Service Worker (never caches private API/student data)
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const swUrl = `${BASE_PATH}/sw.js`;
    const swScope = BASE_PATH ? `${BASE_PATH}/` : '/';
    navigator.serviceWorker.register(swUrl, { scope: swScope }).catch(() => {
      // Non-fatal in non-HTTPS LAN testing or restricted privacy modes
    });
  }, []);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/me', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const data = await res.json();
      if (typeof data.demoMode === 'boolean') {
        setDemoMode(data.demoMode);
      }
      if (typeof data.mode === 'string') {
        setAppMode(data.mode);
      } else if (typeof data.appMode === 'string') {
        setAppMode(data.appMode);
      }
      const resolvedUser = data.user || null;
      setUser(resolvedUser);
      return resolvedUser;
    } catch {
      // When offline, keep current user state rather than clearing unexpectedly
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    const previousUserId = user?.userId || user?.id || null;
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      });
    } catch {
      // Proceed to clear local client state even if offline
    }

    // Clear per-user offline storage on sign-out when available
    if (previousUserId) {
      try {
        const idbModule = await import('@/lib/offline/idb');
        if (typeof idbModule.clearUserOfflineData === 'function') {
          await idbModule.clearUserOfflineData(previousUserId);
        }
      } catch {
        // Offline storage module optional or unavailable
      }
    }

    setUser(null);
  }, [user]);

  const themeValue = useMemo(
    () => ({ theme, setTheme, toggleTheme, mounted }),
    [theme, setTheme, toggleTheme, mounted]
  );

  const authValue = useMemo(
    () => ({ user, loading, refreshUser, logout, demoMode, appMode }),
    [user, loading, refreshUser, logout, demoMode, appMode]
  );

  return (
    <I18nProvider>
      <ThemeContext.Provider value={themeValue}>
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
      </ThemeContext.Provider>
    </I18nProvider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function useAuth() {
  return useContext(AuthContext);
}
