import TeacherWorkspace from '@/components/teacher/TeacherWorkspace';
import { getAllowedEmbedOrigins } from '@/lib/config';

export default function EmbedTeacherPage() {
  const allowedOrigins = getAllowedEmbedOrigins();

  return (
    <TeacherWorkspace
      embedded={true}
      allowedParentOrigins={allowedOrigins}
    />
  );
}
