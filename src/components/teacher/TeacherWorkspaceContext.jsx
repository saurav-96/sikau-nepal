'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/components/providers/AppProviders';
import { useOfflineSync } from '@/lib/offline/sync-client';

const CLASS_STORAGE_KEY = 'sikau_teacher_selected_class_v1';

const TeacherContext = createContext(null);

export function TeacherWorkspaceProvider({
  children,
  embedded = false,
  hostSchoolId = '',
  allowedParentOrigins = [],
}) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.userId || user?.id || null;

  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassIdState] = useState('');
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Reset cached state immediately if the user changes or signs out
  useEffect(() => {
    if (!user || user.role !== 'teacher') {
      setClasses([]);
      setWorkspace(null);
    }
  }, [user]);

  const schoolMismatch = Boolean(
    embedded &&
      hostSchoolId &&
      user &&
      user.schoolId &&
      String(user.schoolId) !== String(hostSchoolId)
  );

  const setSelectedClassId = useCallback((nextId) => {
    setSelectedClassIdState(nextId);
    try {
      if (nextId) {
        window.sessionStorage.setItem(CLASS_STORAGE_KEY, nextId);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const offline = useOfflineSync(userId, selectedClassId);

  const loadClasses = useCallback(async () => {
    if (!user || user.role !== 'teacher' || schoolMismatch) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/teacher/classes', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Could not load assigned classes.');
      }
      const list = Array.isArray(data.classes) ? data.classes : [];
      setClasses(list);

      let storedClass = '';
      try {
        storedClass = window.sessionStorage.getItem(CLASS_STORAGE_KEY) || '';
      } catch {
        storedClass = '';
      }

      setSelectedClassIdState((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        if (storedClass && list.some((c) => c.id === storedClass)) return storedClass;
        return list[0]?.id || '';
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to load classes.');
    } finally {
      setLoading(false);
    }
  }, [user, schoolMismatch]);

  useEffect(() => {
    if (!authLoading && user?.role === 'teacher' && !schoolMismatch) {
      loadClasses();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user, schoolMismatch, loadClasses]);

  const loadWorkspace = useCallback(
    async (classId) => {
      if (!classId || !user || user.role !== 'teacher' || schoolMismatch) return;
      setErrorMsg('');
      try {
        const res = await fetch(
          `/api/teacher/classes?classId=${encodeURIComponent(classId)}`,
          { credentials: 'same-origin', cache: 'no-store' }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || data.error || 'Could not load class workspace.');
        }
        setWorkspace(data.workspace || data);
      } catch (err) {
        setErrorMsg(err?.message || 'Could not load class workspace.');
      }
    },
    [user, schoolMismatch]
  );

  useEffect(() => {
    if (selectedClassId && !schoolMismatch) {
      loadWorkspace(selectedClassId);
    }
  }, [selectedClassId, schoolMismatch, loadWorkspace]);

  const refreshWorkspace = useCallback(async () => {
    if (selectedClassId && !schoolMismatch) {
      await loadWorkspace(selectedClassId);
    }
  }, [selectedClassId, schoolMismatch, loadWorkspace]);

  // Unload guard when unsynced changes wait on device
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBeforeUnload = (e) => {
      if ((offline?.pendingCount || 0) > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [offline?.pendingCount]);

  // Embedded postMessage resize notification
  const resolveParentOrigin = useCallback(() => {
    if (typeof window === 'undefined' || window.parent === window) return null;
    try {
      if (document.referrer) {
        const refOrigin = new URL(document.referrer).origin;
        if (
          refOrigin === window.location.origin ||
          allowedParentOrigins.includes(refOrigin)
        ) {
          return refOrigin;
        }
        return null;
      }
      return window.location.origin;
    } catch {
      return null;
    }
  }, [allowedParentOrigins]);

  const createSession = useCallback(
    async (payload) => {
      const targetClassId = payload.classId || selectedClassId;
      const res = await fetch('/api/teacher/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          classId: targetClassId,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not create session.');
      await loadWorkspace(targetClassId);
      return data.session;
    },
    [selectedClassId, loadWorkspace]
  );

  const updateSession = useCallback(
    async (sessionId, patch) => {
      const res = await fetch('/api/teacher/sessions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ sessionId, ...patch }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update session.');
      await refreshWorkspace();
      return data.session;
    },
    [refreshWorkspace]
  );

  const createQuestion = useCallback(
    async (sessionId, payload) => {
      const res = await fetch('/api/teacher/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ kind: 'question', sessionId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not create question.');
      await refreshWorkspace();
      return data.question;
    },
    [refreshWorkspace]
  );

  const recordResponses = useCallback(
    async (sessionId, questionId, entries) => {
      const payload =
        entries && !Array.isArray(entries) && entries.paperTally
          ? { sessionId, questionId, paperTally: entries.paperTally }
          : { sessionId, questionId, entries };

      if (typeof navigator !== 'undefined' && !navigator.onLine && Array.isArray(entries) && offline?.enqueueEvent) {
        for (const entry of entries) {
          await offline.enqueueEvent({
            entityType: 'response',
            baseRevision: entry.baseRevision ?? 0,
            payload: { sessionId, questionId, ...entry },
          });
        }
        return { offlineQueued: true };
      }

      const res = await fetch('/api/teacher/sessions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not record responses.');
      await refreshWorkspace();
      return data;
    },
    [offline, refreshWorkspace]
  );

  const confirmCauses = useCallback(
    async (sessionId, questionId, causes) => {
      const res = await fetch('/api/teacher/causes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ sessionId, questionId, causes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not save causes.');
      await refreshWorkspace();
      return data;
    },
    [refreshWorkspace]
  );

  const computeSathi = useCallback(async (sessionId, skillId, opts = {}) => {
    const res = await fetch('/api/teacher/sathi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ action: 'compute', sessionId, skillId, ...opts }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not suggest pairs.');
    return data.plan;
  }, []);

  const savePeerActivity = useCallback(
    async (payload) => {
      const res = await fetch('/api/teacher/sathi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not save activity.');
      await refreshWorkspace();
      return data.activity;
    },
    [refreshWorkspace]
  );

  const updatePeerActivity = useCallback(
    async (activityId, payload) => {
      const res = await fetch('/api/teacher/sathi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ activityId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update activity.');
      await refreshWorkspace();
      return data.activity;
    },
    [refreshWorkspace]
  );

  const saveSkillReview = useCallback(
    async (payload) => {
      const res = await fetch('/api/teacher/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not save review.');
      await refreshWorkspace();
      return data.review;
    },
    [refreshWorkspace]
  );

  const value = useMemo(
    () => ({
      user,
      authLoading,
      classes,
      selectedClassId,
      setSelectedClassId,
      workspace,
      loading,
      errorMsg,
      offline,
      embedded,
      hostSchoolId,
      schoolMismatch,
      resolveParentOrigin,
      refreshWorkspace,
      createSession,
      updateSession,
      createQuestion,
      recordResponses,
      confirmCauses,
      computeSathi,
      savePeerActivity,
      updatePeerActivity,
      saveSkillReview,
    }),
    [
      user,
      authLoading,
      classes,
      selectedClassId,
      setSelectedClassId,
      workspace,
      loading,
      errorMsg,
      offline,
      embedded,
      hostSchoolId,
      schoolMismatch,
      resolveParentOrigin,
      refreshWorkspace,
      createSession,
      updateSession,
      createQuestion,
      recordResponses,
      confirmCauses,
      computeSathi,
      savePeerActivity,
      updatePeerActivity,
      saveSkillReview,
    ]
  );

  return <TeacherContext.Provider value={value}>{children}</TeacherContext.Provider>;
}

export function useTeacherWorkspace() {
  const ctx = useContext(TeacherContext);
  if (!ctx) {
    throw new Error('useTeacherWorkspace must be used inside TeacherWorkspaceProvider');
  }
  return ctx;
}
