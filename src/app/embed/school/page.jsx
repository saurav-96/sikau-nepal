import SchoolWorkspace from '@/components/school/SchoolWorkspace';

export const metadata = {
  title: 'Embedded School Workspace | Sikau Nepal (सिकाऔँ नेपाल)',
};

export default function EmbeddedSchoolPage() {
  return <SchoolWorkspace embedded={true} />;
}
