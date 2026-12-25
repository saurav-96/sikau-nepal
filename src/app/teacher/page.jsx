'use client';

import { TeacherWorkspaceProvider } from '@/components/teacher/TeacherWorkspaceContext';
import TeacherNavShell from '@/components/teacher/TeacherNavShell';
import TeacherHomeDashboard from '@/components/teacher/TeacherHomeDashboard';

export default function TeacherPage() {
  return (
    <TeacherWorkspaceProvider>
      <TeacherNavShell activeRoute="home">
        <TeacherHomeDashboard />
      </TeacherNavShell>
    </TeacherWorkspaceProvider>
  );
}
