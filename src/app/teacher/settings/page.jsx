'use client';

import { TeacherWorkspaceProvider } from '@/components/teacher/TeacherWorkspaceContext';
import TeacherNavShell from '@/components/teacher/TeacherNavShell';
import TeacherSettingsView from '@/components/teacher/TeacherSettingsView';

export default function TeacherSettingsPage() {
  return (
    <TeacherWorkspaceProvider>
      <TeacherNavShell activeRoute="settings">
        <TeacherSettingsView />
      </TeacherNavShell>
    </TeacherWorkspaceProvider>
  );
}
