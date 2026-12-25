'use client';

import { TeacherWorkspaceProvider } from '@/components/teacher/TeacherWorkspaceContext';
import TeacherNavShell from '@/components/teacher/TeacherNavShell';
import TeacherClassesView from '@/components/teacher/TeacherClassesView';

export default function TeacherClassesPage() {
  return (
    <TeacherWorkspaceProvider>
      <TeacherNavShell activeRoute="classes">
        <TeacherClassesView />
      </TeacherNavShell>
    </TeacherWorkspaceProvider>
  );
}
