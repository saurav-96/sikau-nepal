'use client';

import { useEffect, useState } from 'react';
import { TeacherWorkspaceProvider } from '@/components/teacher/TeacherWorkspaceContext';
import TeacherNavShell from '@/components/teacher/TeacherNavShell';
import SikauSathiExperience from '@/components/teacher/SikauSathiExperience';

export default function TeacherSathiPage() {
  const [sessionId, setSessionId] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qs = new URLSearchParams(window.location.search);
    setSessionId(qs.get('sessionId') || '');
  }, []);

  return (
    <TeacherWorkspaceProvider>
      <TeacherNavShell activeRoute="sathi">
        <SikauSathiExperience initialSessionId={sessionId} />
      </TeacherNavShell>
    </TeacherWorkspaceProvider>
  );
}
