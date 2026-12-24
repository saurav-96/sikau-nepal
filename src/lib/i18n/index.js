'use client';

/**
 * Sikau Nepal — Bilingual i18n Provider & Translation Helpers (EN / नेपाली)
 * Uses React.createElement so this .js file runs cleanly in both Next.js and Node.js.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { en } from './en.js';
import { ne } from './ne.js';

export const SUPPORTED_LANGS = ['en', 'ne'];
export const DEFAULT_LANG = 'en';
export const STORAGE_KEY = 'sikau_lang';

const DICTIONARIES = { en, ne };

export function normalizeLang(lang) {
  const cleaned = String(lang || '').trim().toLowerCase();
  return SUPPORTED_LANGS.includes(cleaned) ? cleaned : DEFAULT_LANG;
}

export function getDictionary(lang = DEFAULT_LANG) {
  return DICTIONARIES[normalizeLang(lang)] || en;
}

function lookupPath(obj, key) {
  if (!obj || typeof key !== 'string') return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, key)) {
    return obj[key];
  }
  const parts = key.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length; i++) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[parts[i]];
  }
  return cur;
}

function interpolate(template, vars) {
  if (typeof template !== 'string' || !vars || typeof vars !== 'object') {
    return template;
  }
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => {
    if (Object.prototype.hasOwnProperty.call(vars, name) && vars[name] != null) {
      return String(vars[name]);
    }
    return match;
  });
}

/**
 * Server-safe translation helper. Falls back to English if key is missing in target language.
 */
export function translate(lang, key, vars) {
  const dict = getDictionary(lang);
  let val = lookupPath(dict, key);
  if (val === undefined) {
    val = lookupPath(en, key);
  }
  if (val === undefined) {
    return key;
  }
  if (typeof val === 'string') {
    return interpolate(val, vars);
  }
  return val;
}

const I18nContext = createContext({
  lang: DEFAULT_LANG,
  setLang: () => {},
  toggleLang: () => {},
  t: (key, vars) => translate(DEFAULT_LANG, key, vars),
  dict: en,
});

export function I18nProvider({ children, initialLang = DEFAULT_LANG }) {
  const [lang, setLangState] = useState(() => normalizeLang(initialLang));

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored && SUPPORTED_LANGS.includes(stored)) {
        setLangState(stored);
        document.documentElement.lang = stored;
        return;
      }
      const docLang = document.documentElement.lang;
      if (docLang && SUPPORTED_LANGS.includes(docLang)) {
        setLangState(docLang);
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts
    }
  }, []);

  const setLang = useCallback((nextLang) => {
    const normalized = normalizeLang(nextLang);
    setLangState(normalized);
    try {
      if (typeof document !== 'undefined') {
        document.documentElement.lang = normalized;
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, normalized);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next = prev === 'ne' ? 'en' : 'ne';
      try {
        if (typeof document !== 'undefined') {
          document.documentElement.lang = next;
        }
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, next);
        }
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);
  const dict = useMemo(() => getDictionary(lang), [lang]);

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, t, dict }),
    [lang, setLang, toggleLang, t, dict]
  );

  return React.createElement(I18nContext.Provider, { value }, children);
}

export function useI18n() {
  return useContext(I18nContext);
}
