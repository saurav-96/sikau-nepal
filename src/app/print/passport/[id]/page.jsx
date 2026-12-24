import PrintablePassport from '@/components/passport/PrintablePassport';
import { createInitialDemoStore } from '@/lib/data/fixtures';

export const metadata = {
  title: 'Printable Shiksha Passport | Sikau Nepal (सिकाऔँ नेपाल)',
};

export function generateStaticParams() {
  const store = createInitialDemoStore();
  return store.learners.map((learner) => ({
    id: learner.id,
  }));
}

export default async function PrintablePassportPage({ params }) {
  const resolved = await params;
  const learnerId = resolved?.id ? decodeURIComponent(String(resolved.id)) : '';
  return <PrintablePassport learnerId={learnerId} />;
}
