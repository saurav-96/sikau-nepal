'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { TeacherWorkspaceProvider } from '@/components/teacher/TeacherWorkspaceContext';
import TeacherNavShell from '@/components/teacher/TeacherNavShell';
import TeacherHomeDashboard from '@/components/teacher/TeacherHomeDashboard';

const LazyClassPulseExperience = dynamic(
  () => import('@/components/teacher/ClassPulseExperience'),
  { ssr: false }
);
const LazySikauSathiExperience = dynamic(
  () => import('@/components/teacher/SikauSathiExperience'),
  { ssr: false }
);
const LazyTeacherPassportHub = dynamic(
  () => import('@/components/teacher/TeacherPassportHub'),
  { ssr: false }
);
const LazyTeacherClassesView = dynamic(
  () => import('@/components/teacher/TeacherClassesView'),
  { ssr: false }
);
const LazyTeacherReportsView = dynamic(
  () => import('@/components/teacher/TeacherReportsView'),
  { ssr: false }
);
const LazyTeacherSettingsView = dynamic(
  () => import('@/components/teacher/TeacherSettingsView'),
  { ssr: false }
);

export default function TeacherWorkspace({
  embedded = false,
  allowedParentOrigins = [],
  initialRoute = 'home',
  hostSchoolId = '',
}) {
  const [activeView, setActiveView] = useState(initialRoute || 'home');
  const [viewParams, setViewParams] = useState({
    mode: 'understanding',
    sessionId: '',
    learnerId: '',
    autoStart: false,
    hostSchoolId: hostSchoolId || '',
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const qs = new URLSearchParams(window.location.search);
      const qView = qs.get('view') || qs.get('step');
      const qHost = qs.get('hostSchoolId') || hostSchoolId || '';
      const qMode = qs.get('mode') === 'quiz' ? 'quiz' : 'understanding';
      const qSes = qs.get('sessionId') || '';
      const qLearner = qs.get('learnerId') || '';
      const qAuto = qs.get('autostart') === '1';

      if (qView === 'pulse' || qView === 'classpulse') setActiveView('pulse');
      else if (qView === 'sathi') setActiveView('sathi');
      else if (qView === 'passports' || qView === 'passport') setActiveView('passports');
      else if (qView === 'classes') setActiveView('classes');
      else if (qView === 'reports') setActiveView('reports');
      else if (qView === 'settings') setActiveView('settings');
      else if (qView === 'home') setActiveView('home');

      setViewParams({
        mode: qMode,
        sessionId: qSes,
        learnerId: qLearner,
        autoStart: qAuto,
        hostSchoolId: qHost,
      });
    } catch {
      // Ignore query parsing errors
    }
  }, [hostSchoolId]);

  const handleNavigateEmbedded = (nextView, opts = {}) => {
    setActiveView(nextView);
    setViewParams((prev) => ({
      ...prev,
      mode: opts.mode || prev.mode,
      sessionId: opts.sessionId !== undefined ? opts.sessionId : prev.sessionId,
      learnerId: opts.learnerId !== undefined ? opts.learnerId : prev.learnerId,
      autoStart: Boolean(opts.autostart),
    }));
  };

  return (
    <TeacherWorkspaceProvider
      embedded={embedded}
      hostSchoolId={viewParams.hostSchoolId}
      allowedParentOrigins={allowedParentOrigins}
    >
      <TeacherNavShell
        activeRoute={activeView}
        onNavigateEmbedded={embedded ? handleNavigateEmbedded : null}
      >
        {activeView === 'pulse' ? (
          <LazyClassPulseExperience
            initialMode={viewParams.mode}
            initialSessionId={viewParams.sessionId}
            autoStart={viewParams.autoStart}
            onNavigateEmbedded={embedded ? handleNavigateEmbedded : null}
          />
        ) : activeView === 'sathi' ? (
          <LazySikauSathiExperience
            initialSessionId={viewParams.sessionId}
            onNavigateEmbedded={embedded ? handleNavigateEmbedded : null}
          />
        ) : activeView === 'passports' ? (
          <LazyTeacherPassportHub initialLearnerId={viewParams.learnerId} />
        ) : activeView === 'classes' ? (
          <LazyTeacherClassesView />
        ) : activeView === 'reports' ? (
          <LazyTeacherReportsView />
        ) : activeView === 'settings' ? (
          <LazyTeacherSettingsView />
        ) : (
          <TeacherHomeDashboard
            onNavigateEmbedded={embedded ? handleNavigateEmbedded : null}
          />
        )}
      </TeacherNavShell>
    </TeacherWorkspaceProvider>
  );
}
