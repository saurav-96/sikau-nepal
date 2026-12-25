'use client';

import { useEffect, useState } from 'react';
import { TeacherWorkspaceProvider } from '@/components/teacher/TeacherWorkspaceContext';
import TeacherNavShell from '@/components/teacher/TeacherNavShell';
import TeacherPassportHub from '@/components/teacher/TeacherPassportHub';

export default function TeacherPassportsPage() {
  const [learnerId, setLearnerId] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qs = new URLSearchParams(window.location.search);
    setLearnerId(qs.get('learnerId') || '');
  }, []);

  return (
    <TeacherWorkspaceProvider>
      <TeacherNavShell activeRoute="passports">
        <TeacherPassportHub initialLearnerId={learnerId} />
      </TeacherNavShell>
    </TeacherWorkspaceProvider>
  );
}
