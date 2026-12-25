'use client';

import { useEffect, useState } from 'react';
import { TeacherWorkspaceProvider } from '@/components/teacher/TeacherWorkspaceContext';
import TeacherNavShell from '@/components/teacher/TeacherNavShell';
import ClassPulseExperience from '@/components/teacher/ClassPulseExperience';

export default function TeacherPulsePage() {
  const [queryState, setQueryState] = useState({ mode: 'understanding', sessionId: '', autoStart: false });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qs = new URLSearchParams(window.location.search);
    setQueryState({
      mode: qs.get('mode') === 'quiz' ? 'quiz' : 'understanding',
      sessionId: qs.get('sessionId') || '',
      autoStart: qs.get('autostart') === '1',
    });
  }, []);

  return (
    <TeacherWorkspaceProvider>
      <TeacherNavShell activeRoute="pulse">
        <ClassPulseExperience
          initialMode={queryState.mode}
          initialSessionId={queryState.sessionId}
          autoStart={queryState.autoStart}
        />
      </TeacherNavShell>
    </TeacherWorkspaceProvider>
  );
}
