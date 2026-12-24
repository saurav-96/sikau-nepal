'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Camera,
  CloudDownload,
  CloudOff,
  ExternalLink,
  Plus,
  RefreshCw,
  Users,
  Wifi,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import { StatusBanner } from '@/components/layout/StatusBanner';
import { useAuth } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import { useOfflineSync } from '@/lib/offline/sync-client';
import ClassPulsePanel from '@/components/teacher/ClassPulsePanel';
import ParetoPanel from '@/components/teacher/ParetoPanel';
import SikauSathiPanel from '@/components/teacher/SikauSathiPanel';
import PassportReviewPanel from '@/components/teacher/PassportReviewPanel';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

const STEPS = [
  { id: 'classpulse', num: 1, en: '1. Start Check (ClassPulse)', ne: '१. जाँच सुरु (ClassPulse)', icon: Camera },
  { id: 'pareto', num: 2, en: '2. Diagnose (Pareto)', ne: '२. त्रुटि विश्लेषण (Pareto)', icon: BarChart3 },
  { id: 'sathi', num: 3, en: '3. Support (Sikau Sathi)', ne: '३. सहयोग (सिकाऔँ साथी)', icon: Users },
  { id: 'passport', num: 4, en: '4. Retest & Passport Review', ne: '४. पुनः परीक्षण र पासपोर्ट', icon: Award },
];

export default function TeacherWorkspace({
  embedded = false,
  allowedParentOrigins = [],
  initialClassId = '',
  initialSessionId = '',
  initialStep = 'classpulse',
}) {
  const { user, loading: authLoading } = useAuth();
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [activeStep, setActiveStep] = useState(
    STEPS.some((s) => s.id === initialStep) ? initialStep : 'classpulse'
  );
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState(initialClassId || '');
  const [workspace, setWorkspace] = useState(null);
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId || '');
  const [selectedQuestionId, setSelectedQuestionId] = useState('');
  const [sathiPlan, setSathiPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [creatingSession, setCreatingSession] = useState(false);
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [showNewSessionForm, setShowNewSessionForm] = useState(false);

  // Sync optional query parameters on client mount (supports static export without searchParams prop)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const qs = new URLSearchParams(window.location.search);
      const qClass = qs.get('classId');
      const qSession = qs.get('sessionId');
      const qStep = qs.get('step');
      if (!initialClassId && qClass) setSelectedClassId(qClass);
      if (!initialSessionId && qSession) setSelectedSessionId(qSession);
      if (qStep && STEPS.some((s) => s.id === qStep)) setActiveStep(qStep);
    } catch {
      // Ignore malformed query strings
    }
  }, [initialClassId, initialSessionId]);

  const containerRef = useRef(null);
  const userId = user?.userId || user?.id || null;

  const offline = useOfflineSync(userId, selectedClassId);

  const standaloneUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedClassId) params.set('classId', selectedClassId);
    if (selectedSessionId) params.set('sessionId', selectedSessionId);
    if (activeStep) params.set('step', activeStep);
    const qs = params.toString();
    return `/teacher${qs ? `?${qs}` : ''}`;
  }, [selectedClassId, selectedSessionId, activeStep]);

  // Embedded mode: validated postMessage resize & open-standalone events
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

  useEffect(() => {
    if (!embedded || typeof window === 'undefined' || window.parent === window) return;
    const targetOrigin = resolveParentOrigin();
    if (!targetOrigin) return;

    const sendHeight = () => {
      const height = Math.max(
        640,
        document.documentElement.scrollHeight || containerRef.current?.scrollHeight || 720
      );
      window.parent.postMessage(
        {
          type: 'sikau:resize',
          portal: 'teacher',
          height,
        },
        targetOrigin
      );
    };

    sendHeight();
    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(() => sendHeight());
      observer.observe(containerRef.current);
    }
    const timer = setInterval(sendHeight, 1500);
    return () => {
      if (observer) observer.disconnect();
      clearInterval(timer);
    };
  }, [embedded, resolveParentOrigin, activeStep, selectedSessionId]);

  const handleOpenStandalone = useCallback(() => {
    if (typeof window === 'undefined') return;
    const targetOrigin = resolveParentOrigin();
    if (embedded && window.parent !== window && targetOrigin) {
      window.parent.postMessage(
        {
          type: 'sikau:open-standalone',
          url: standaloneUrl,
        },
        targetOrigin
      );
    }
    window.open(`${BASE_PATH}${standaloneUrl}`, '_blank', 'noopener,noreferrer');
  }, [embedded, resolveParentOrigin, standaloneUrl]);

  // Warn before unload if unsynced offline events exist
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

  // Load assigned classes
  const loadClasses = useCallback(async () => {
    if (!user || user.role !== 'teacher') {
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
      if (list.length > 0) {
        setSelectedClassId((prev) =>
          prev && list.some((c) => c.id === prev) ? prev : list[0].id
        );
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to load classes.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && user?.role === 'teacher') {
      loadClasses();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user, loadClasses]);

  // Load workspace for selected class
  const loadWorkspace = useCallback(
    async (classId) => {
      if (!classId || !user || user.role !== 'teacher') return;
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
        const ws = data.workspace || data;
        setWorkspace(ws);
        const sessionsList = Array.isArray(ws.sessions) ? ws.sessions : [];
        setSelectedSessionId((prev) => {
          if (prev && sessionsList.some((s) => s.id === prev)) return prev;
          return sessionsList[0]?.id || '';
        });
      } catch (err) {
        setErrorMsg(err?.message || 'Could not load class workspace.');
      }
    },
    [user]
  );

  useEffect(() => {
    if (selectedClassId) {
      loadWorkspace(selectedClassId);
    }
  }, [selectedClassId, loadWorkspace]);

  const sessions = useMemo(
    () => (Array.isArray(workspace?.sessions) ? workspace.sessions : []),
    [workspace]
  );

  const fixtureSessions = useMemo(
    () => sessions.filter((s) => s.mode === 'fixture'),
    [sessions]
  );
  const liveSessions = useMemo(
    () => sessions.filter((s) => s.mode !== 'fixture'),
    [sessions]
  );

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null,
    [sessions, selectedSessionId]
  );

  const roster = useMemo(() => {
    const raw = Array.isArray(workspace?.roster)
      ? workspace.roster
      : Array.isArray(workspace?.students)
        ? workspace.students
        : [];
    return raw.map((r) => ({
      ...r,
      enrolmentId: r.enrolmentId || r.id,
    }));
  }, [workspace]);

  const sessionQuestions = useMemo(() => {
    if (Array.isArray(activeSession?.questions)) return activeSession.questions;
    const allQ = Array.isArray(workspace?.questions) ? workspace.questions : [];
    if (!activeSession) return [];
    return allQ.filter((q) => (q.sessionId || q.session_id) === activeSession.id);
  }, [workspace, activeSession]);

  useEffect(() => {
    if (sessionQuestions.length > 0) {
      setSelectedQuestionId((prev) =>
        prev && sessionQuestions.some((q) => q.id === prev) ? prev : sessionQuestions[0].id
      );
    } else {
      setSelectedQuestionId('');
    }
  }, [sessionQuestions]);

  const activeQuestion = useMemo(
    () => sessionQuestions.find((q) => q.id === selectedQuestionId) || sessionQuestions[0] || null,
    [sessionQuestions, selectedQuestionId]
  );

  const sessionResponses = useMemo(() => {
    if (Array.isArray(activeSession?.responses)) return activeSession.responses;
    const all = Array.isArray(workspace?.responses) ? workspace.responses : [];
    if (!activeSession) return [];
    return all.filter((r) => (r.sessionId || r.session_id) === activeSession.id);
  }, [workspace, activeSession]);

  const sessionCauses = useMemo(() => {
    if (Array.isArray(activeSession?.confirmedCauses)) return activeSession.confirmedCauses;
    const all = Array.isArray(workspace?.confirmedCauses) ? workspace.confirmedCauses : [];
    if (!activeSession) return [];
    return all.filter((c) => (c.sessionId || c.session_id) === activeSession.id);
  }, [workspace, activeSession]);

  const sessionCardMappings = useMemo(() => {
    if (Array.isArray(activeSession?.cardMappings)) return activeSession.cardMappings;
    const all = Array.isArray(workspace?.cardMappings) ? workspace.cardMappings : [];
    if (!activeSession) return [];
    return all.filter((m) => (m.sessionId || m.session_id) === activeSession.id);
  }, [workspace, activeSession]);

  const sessionPeerActivities = useMemo(() => {
    if (Array.isArray(activeSession?.peerActivities)) return activeSession.peerActivities;
    return Array.isArray(workspace?.peerActivities) ? workspace.peerActivities : [];
  }, [workspace, activeSession]);

  const computeSathiPlan = useCallback(async (sessionId, skillId, opts = {}) => {
    if (!sessionId) return;
    const res = await fetch('/api/teacher/sathi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: 'compute',
        sessionId,
        skillId,
        ...opts,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not compute Sikau Sathi plan.');
    setSathiPlan(data.plan || null);
  }, []);

  useEffect(() => {
    if (activeSession?.id && activeStep === 'sathi') {
      computeSathiPlan(
        activeSession.id,
        activeSession.skillId || workspace?.skills?.[0]?.id
      ).catch(() => {});
    }
  }, [activeSession?.id, activeSession?.skillId, activeStep, computeSathiPlan, workspace?.skills]);

  const handleCreateLiveSession = async (e) => {
    e.preventDefault();
    if (!selectedClassId || !newSessionTitle.trim()) return;
    setCreatingSession(true);
    try {
      const res = await fetch('/api/teacher/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          classId: selectedClassId,
          title: newSessionTitle.trim(),
          mode: 'live',
          skillId: workspace?.skills?.[0]?.id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not create live session.');
      setShowNewSessionForm(false);
      setNewSessionTitle('');
      await loadWorkspace(selectedClassId);
      if (data.session?.id) {
        setSelectedSessionId(data.session.id);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not create live session.');
    } finally {
      setCreatingSession(false);
    }
  };

  const handleCreateQuestion = async (payload) => {
    if (!activeSession) return;
    const res = await fetch('/api/teacher/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        kind: 'question',
        sessionId: activeSession.id,
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not create question.');
    await loadWorkspace(selectedClassId);
    if (data.question?.id) setSelectedQuestionId(data.question.id);
  };

  const handleRecordResponses = async (questionId, entries, paperTally = null) => {
    if (!activeSession) return;
    if (!offline?.online && typeof offline?.enqueueEvent === 'function') {
      if (Array.isArray(entries)) {
        for (const entry of entries) {
          await offline.enqueueEvent({
            entityType: 'response',
            payload: {
              sessionId: activeSession.id,
              questionId,
              enrolmentId: entry.enrolmentId,
              choice: entry.choice,
              isMissing: entry.isMissing,
              evidenceType: entry.evidenceType || 'manual',
            },
          });
        }
      }
      return;
    }

    const res = await fetch('/api/teacher/sessions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        sessionId: activeSession.id,
        questionId,
        entries,
        paperTally,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not record responses.');
    await loadWorkspace(selectedClassId);
  };

  const handleConfirmCauses = async (questionId, causes) => {
    if (!activeSession) return;
    if (!offline?.online && typeof offline?.enqueueEvent === 'function') {
      await offline.enqueueEvent({
        type: 'confirm_causes',
        classId: selectedClassId,
        sessionId: activeSession.id,
        questionId,
        causes,
      });
      return;
    }
    const res = await fetch('/api/teacher/causes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        sessionId: activeSession.id,
        questionId,
        causes,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not save confirmed causes.');
    await loadWorkspace(selectedClassId);
  };

  const handleSavePair = async (payload) => {
    const res = await fetch('/api/teacher/sathi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ action: 'save', ...payload }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not save peer activity.');
    await loadWorkspace(selectedClassId);
  };

  const handleUpdateActivity = async (activityId, payload) => {
    const res = await fetch('/api/teacher/sathi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ activityId, ...payload }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not update peer activity.');
    await loadWorkspace(selectedClassId);
  };

  const handleSaveReview = async (payload) => {
    if (!offline?.online && typeof offline?.enqueueEvent === 'function') {
      await offline.enqueueEvent({
        entityType: 'skill_review',
        payload: {
          enrolmentId: payload.enrolmentId,
          skillId: payload.skillId,
          sessionId: activeSession?.id || null,
          status: payload.status,
          strengthEn: payload.strengthNote,
          evidenceEn: payload.evidenceSummary,
          nextStepEn: payload.nextActivity,
          nextCheckDate: payload.nextReviewDate,
        },
      });
      return;
    }
    const res = await fetch('/api/teacher/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not save skill review.');
    await loadWorkspace(selectedClassId);
  };

  // Auth / Portal Gate
  if (authLoading || loading) {
    return (
      <PortalShell
        title={isNe ? 'शिक्षक कार्यक्षेत्र' : 'Teacher Workspace'}
        portal="teacher"
        embedded={embedded}
        standaloneUrl={standaloneUrl}
      >
        <StatusBanner
          variant="loading"
          title={isNe ? 'शिक्षक कार्यक्षेत्र लोड हुँदैछ...' : 'Loading Teacher Workspace...'}
          message={isNe ? 'तपाईंलाई तोकिएका कक्षाहरू जाँच हुँदैछ।' : 'Verifying your assigned classes.'}
        />
      </PortalShell>
    );
  }

  if (!user) {
    return (
      <PortalShell
        title={isNe ? 'शिक्षक कार्यक्षेत्र' : 'Teacher Workspace'}
        portal="teacher"
        embedded={embedded}
        standaloneUrl={standaloneUrl}
      >
        <StatusBanner
          variant="forbidden"
          title={isNe ? 'साइन इन आवश्यक छ' : 'Teacher sign-in required'}
          message={
            isNe
              ? 'तपाईंलाई तोकिएका कक्षा र ClassPulse उपकरणहरू खोल्न कृपया शिक्षक खाताबाट साइन इन गर्नुहोस्।'
              : 'Sign in with an approved teacher account to access your assigned classes.'
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/login?tab=teacher"
                className="min-h-[44px] inline-flex items-center px-4 rounded-lg bg-[#006E64] text-white text-sm font-semibold"
              >
                {isNe ? 'शिक्षक साइन इन' : 'Teacher Sign In'}
              </Link>
              {embedded && (
                <button
                  type="button"
                  onClick={handleOpenStandalone}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-lg border border-slate-300 dark:border-slate-600 text-sm font-medium"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  {isNe ? 'Standalone एपमा खोल्नुहोस्' : 'Open in Standalone App'}
                </button>
              )}
            </div>
          }
        />
      </PortalShell>
    );
  }

  if (user.role !== 'teacher') {
    return (
      <PortalShell
        title={isNe ? 'शिक्षक कार्यक्षेत्र' : 'Teacher Workspace'}
        portal="teacher"
        embedded={embedded}
        standaloneUrl={standaloneUrl}
      >
        <StatusBanner
          variant="forbidden"
          title={isNe ? 'गलत पोर्टल पहुँच' : 'Teacher portal access restricted'}
          message={
            isNe
              ? `तपाईं हाल "${user.role}" खाताबाट साइन इन हुनुहुन्छ। शिक्षक पोर्टल स्वीकृत शिक्षकहरूको लागि मात्र हो।`
              : `You are signed in as "${user.role}". The Teacher Workspace is restricted to approved teachers.`
          }
          action={
            <Link
              href={user.role === 'school' ? '/school' : '/student'}
              className="min-h-[44px] inline-flex items-center px-4 rounded-lg bg-[#122F46] text-white text-sm font-semibold"
            >
              {isNe ? 'आफ्नो पोर्टलमा जानुहोस्' : 'Go to My Portal'}
            </Link>
          }
        />
      </PortalShell>
    );
  }

  const headerActions = (
    <>
      {embedded && (
        <button
          type="button"
          onClick={handleOpenStandalone}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-[#006E64] text-[#006E64] dark:text-[#2AB3A6] text-xs sm:text-sm font-semibold hover:bg-[#006E64]/10"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          {isNe ? 'Standalone मा खोल्नुहोस्' : 'Open in Standalone App'}
        </button>
      )}
      <Link
        href="/print/cards"
        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-medium hover:border-[#006E64]"
      >
        {isNe ? 'प्रिन्ट कार्ड (०१–४०)' : 'Print Cards (01–40)'}
      </Link>
    </>
  );

  return (
    <div ref={containerRef}>
      <PortalShell
        title={isNe ? 'शिक्षक कार्यक्षेत्र — ClassPulse देखि पासपोर्टसम्म' : 'Teacher Workspace'}
        subtitle={
          user.schoolName
            ? `${user.fullName || user.email} • ${user.schoolName}`
            : user.fullName || user.email
        }
        portal="teacher"
        embedded={embedded}
        standaloneUrl={standaloneUrl}
        headerActions={headerActions}
      >
        <div className="space-y-4">
          {errorMsg && (
            <StatusBanner
              variant="error"
              title={isNe ? 'कार्यक्षेत्र त्रुटि' : 'Workspace Notice'}
              message={errorMsg}
              onRetry={() => selectedClassId && loadWorkspace(selectedClassId)}
            />
          )}

          {/* Revoked / Locked sync alert */}
          {offline?.syncStatus === 'revoked' && (
            <StatusBanner
              variant="forbidden"
              title={isNe ? 'पहुँच खारेज वा अवरुद्ध भयो' : 'Access Revoked — Offline Sync Locked'}
              message={
                isNe
                  ? 'विद्यालयले तपाईंको पहुँच अद्यावधिक गरेको छ। स्थानीय अफलाइन प्याक लक गरिएको छ।'
                  : 'Your teacher access was revoked or class assignment changed. Pending edits cannot sync.'
              }
            />
          )}

          {/* Conflict Review Banner */}
          {Array.isArray(offline?.conflicts) && offline.conflicts.length > 0 && (
            <StatusBanner
              variant="warning"
              title={
                isNe
                  ? `${offline.conflicts.length} सिंक द्वन्द्व समीक्षा आवश्यक`
                  : `${offline.conflicts.length} Sync Conflict(s) Require Review`
              }
              message={
                isNe
                  ? 'अर्को उपकरणबाट नवीनतम संस्करण सुरक्षित भइसकेको छ। कृपया ताजा डाटा लोड गरी समीक्षा गर्नुहोस्।'
                  : 'A newer revision exists on the server. Refresh workspace to review server state before re-applying.'
              }
              onRetry={() => loadWorkspace(selectedClassId)}
              retryLabel={isNe ? 'नवीनतम लोड गर्नुहोस्' : 'Reload Server State'}
            />
          )}

          {/* Top Bar: Class Picker + Offline Pack & Sync Status */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-center">
              {/* Assigned Classes Picker */}
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="teacher-class-picker"
                  className="text-xs sm:text-sm font-semibold text-[#122F46] dark:text-white"
                >
                  {isNe ? 'तोकिएको कक्षा:' : 'Assigned Class:'}
                </label>
                <select
                  id="teacher-class-picker"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="flex-1 min-w-[200px] min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm font-medium"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.academicYear || cls.academic_year || '2083 BS'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Offline Pack & Sync Bar */}
              <div className="flex flex-wrap items-center justify-start lg:justify-end gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full font-semibold ${
                    offline?.online
                      ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200'
                      : 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {offline?.online ? (
                    <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {offline?.online ? (isNe ? 'अनलाइन' : 'Online') : isNe ? 'अफलाइन' : 'Offline'}
                </span>

                <button
                  type="button"
                  onClick={() => offline?.preparePack?.()}
                  disabled={!selectedClassId || !offline?.online}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 font-medium hover:border-[#006E64] disabled:opacity-50"
                >
                  <CloudDownload className="h-4 w-4" aria-hidden="true" />
                  {offline?.packPrepared
                    ? isNe
                      ? 'अफलाइन प्याक ताजा गर्नुहोस्'
                      : 'Refresh Offline Pack'
                    : isNe
                      ? 'अफलाइन प्याक तयार गर्नुहोस्'
                      : 'Prepare Offline Pack'}
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await offline?.syncNow?.();
                    if (selectedClassId) await loadWorkspace(selectedClassId);
                  }}
                  disabled={!offline?.online}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg bg-[#122F46] text-white font-medium hover:bg-[#1b4160] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {isNe ? 'अहिले सिंक गर्नुहोस्' : 'Sync Now'}
                  {(offline?.pendingCount || 0) > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[#FFB460] text-[#122F46] text-[10px] font-bold">
                      {offline.pendingCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Pack metadata row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap gap-3">
                <span>
                  {isNe ? 'अफलाइन प्याक:' : 'Offline Pack:'}{' '}
                  <strong>
                    {offline?.packPrepared
                      ? isNe
                        ? 'तयार छ'
                        : 'Ready'
                      : isNe
                        ? 'तयार गरिएको छैन'
                        : 'Not prepared'}
                  </strong>
                </span>
                {offline?.packExpiry && (
                  <span>
                    {isNe ? 'म्याद:' : 'Expires:'}{' '}
                    <strong>{new Date(offline.packExpiry).toLocaleString()}</strong>
                  </span>
                )}
                <span>
                  {isNe ? 'पछिल्लो सिंक:' : 'Last sync:'}{' '}
                  <strong>
                    {offline?.lastSyncAt
                      ? new Date(offline.lastSyncAt).toLocaleTimeString()
                      : isNe
                        ? 'अहिलेसम्म छैन'
                        : 'Not yet'}
                  </strong>
                </span>
                <span>
                  {isNe ? 'बाँकी सिंक:' : 'Pending outbox:'}{' '}
                  <strong>{offline?.pendingCount || 0}</strong>
                </span>
              </div>
              {(offline?.pendingCount || 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  {isNe
                    ? 'असिंक काम बाँकी छ — ब्राउजर बन्द गर्नुअघि सिंक गर्नुहोस्।'
                    : 'Unsynced work queued — sync before closing or signing out.'}
                </span>
              )}
            </div>
          </div>

          {/* Session Switcher: clearly separating Demo Fixture vs Blank Live Session */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#122F46] dark:text-white">
                  {isNe ? 'कक्षा सत्र छान्नुहोस् (डेमो नमुना र वास्तविक सत्र सधैँ अलग)' : 'Session Switcher (Demo Fixture vs Blank Live Session)'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isNe
                    ? 'समीक्षा गरिएको नमुना सत्र र वास्तविक कक्षा सत्रको गणना कहिल्यै मिसाइँदैन।'
                    : 'Reviewed sample fixtures and live real-input classroom sessions never mix counts.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewSessionForm((v) => !v)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-xs sm:text-sm font-medium"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {isNe ? 'नयाँ खाली वास्तविक सत्र' : 'New Blank Live Session'}
              </button>
            </div>

            {showNewSessionForm && (
              <form
                onSubmit={handleCreateLiveSession}
                className="flex flex-wrap gap-2 items-center pt-2 border-t border-slate-200 dark:border-slate-700"
              >
                <input
                  type="text"
                  required
                  value={newSessionTitle}
                  onChange={(e) => setNewSessionTitle(e.target.value)}
                  placeholder={
                    isNe
                      ? 'जस्तै: कक्षा ६ — भिन्न जाँच (वास्तविक सत्र)'
                      : 'e.g. Grade 6-A Live Fractions Check'
                  }
                  className="flex-1 min-w-[220px] min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={creatingSession}
                  className="min-h-[44px] px-4 rounded-lg bg-[#122F46] text-white text-sm font-medium"
                >
                  {isNe ? 'सत्र सुरु गर्नुहोस्' : 'Create Live Session'}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Reviewed Sample Session (Demo Fixture) */}
              <div className="rounded-lg border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                  {isNe ? 'समीक्षा गरिएको नमुना सत्र (Demo Fixture)' : 'Reviewed Sample Session (Demo Fixture)'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {fixtureSessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedSessionId(s.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border text-left ${
                        activeSession?.id === s.id
                          ? 'bg-[#122F46] text-white border-[#122F46]'
                          : 'bg-white dark:bg-[#122333] border-amber-300 dark:border-amber-700 text-[#122F46] dark:text-slate-100'
                      }`}
                    >
                      {s.title}
                    </button>
                  ))}
                  {fixtureSessions.length === 0 && (
                    <span className="text-xs text-slate-500">
                      {isNe ? 'कुनै नमुना सत्र छैन।' : 'No fixture session in this class.'}
                    </span>
                  )}
                </div>
              </div>

              {/* Blank Live Session (Real Input) */}
              <div className="rounded-lg border border-[#006E64]/40 bg-[#006E64]/5 dark:bg-[#2AB3A6]/10 p-3 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-[#006E64] dark:text-[#2AB3A6]">
                  {isNe ? 'खाली वास्तविक सत्र (Real Input)' : 'Blank Live Session (Real Input)'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {liveSessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedSessionId(s.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border text-left ${
                        activeSession?.id === s.id
                          ? 'bg-[#006E64] text-white border-[#006E64]'
                          : 'bg-white dark:bg-[#122333] border-[#006E64]/40 text-[#122F46] dark:text-slate-100'
                      }`}
                    >
                      {s.title}
                    </button>
                  ))}
                  {liveSessions.length === 0 && (
                    <span className="text-xs text-slate-500">
                      {isNe ? 'माथिबाट नयाँ खाली वास्तविक सत्र बनाउनुहोस्।' : 'Create a blank live session above for real input.'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Step-by-step guided bar */}
          <nav
            aria-label={isNe ? 'कक्षा चरणहरू' : 'Classroom workflow steps'}
            className="grid grid-cols-2 lg:grid-cols-4 gap-2"
          >
            {STEPS.map((step) => {
              const Icon = step.icon;
              const active = activeStep === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStep(step.id)}
                  aria-current={active ? 'step' : undefined}
                  className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2 transition focus:outline-none focus:ring-2 focus:ring-[#FFB460] ${
                    active
                      ? 'bg-[#122F46] dark:bg-[#2AB3A6] text-white dark:text-[#081C24] border-transparent font-bold shadow-sm'
                      : 'bg-white dark:bg-[#122333] text-[#122F46] dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-[#006E64]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs sm:text-sm leading-tight">
                    {isNe ? step.ne : step.en}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Active Step Panel */}
          {activeStep === 'classpulse' && (
            <ClassPulsePanel
              session={activeSession}
              students={roster}
              cardMappings={sessionCardMappings}
              questions={sessionQuestions}
              selectedQuestionId={activeQuestion?.id || ''}
              onSelectQuestion={setSelectedQuestionId}
              responses={sessionResponses}
              skills={workspace?.skills || []}
              embedded={embedded}
              onRecordResponses={handleRecordResponses}
              onCreateQuestion={handleCreateQuestion}
              onOpenStandalone={handleOpenStandalone}
              onNextStep={() => setActiveStep('pareto')}
            />
          )}

          {activeStep === 'pareto' && (
            <ParetoPanel
              session={activeSession}
              question={activeQuestion}
              students={roster}
              responses={sessionResponses}
              confirmedCauses={sessionCauses}
              onConfirmCauses={handleConfirmCauses}
              onNextStep={() => setActiveStep('sathi')}
            />
          )}

          {activeStep === 'sathi' && (
            <SikauSathiPanel
              session={activeSession}
              skills={workspace?.skills || []}
              students={roster}
              peerActivities={sessionPeerActivities}
              sathiPlan={sathiPlan}
              onComputePlan={computeSathiPlan}
              onSavePair={handleSavePair}
              onUpdateActivity={handleUpdateActivity}
              onNextStep={() => setActiveStep('passport')}
            />
          )}

          {activeStep === 'passport' && (
            <PassportReviewPanel
              classInfo={workspace?.class || classes.find((c) => c.id === selectedClassId)}
              students={roster}
              skills={workspace?.skills || []}
              skillReviews={workspace?.skillReviews || []}
              termResults={workspace?.termResults || []}
              onSaveReview={handleSaveReview}
            />
          )}
        </div>
      </PortalShell>
    </div>
  );
}
