'use client';

import { TeacherWorkspaceProvider } from '@/components/teacher/TeacherWorkspaceContext';
import TeacherNavShell from '@/components/teacher/TeacherNavShell';
import TeacherReportsView from '@/components/teacher/TeacherReportsView';

export default function TeacherReportsPage() {
  return (
    <TeacherWorkspaceProvider>
      <TeacherNavShell activeRoute="reports">
        <TeacherReportsView />
      </TeacherNavShell>
    </TeacherWorkspaceProvider>
  );
}
