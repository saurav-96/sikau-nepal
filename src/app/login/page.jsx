import { Suspense } from 'react';
import LoginPortal from '@/components/auth/LoginPortal';

export const metadata = {
  title: 'Sign in | Sikau Nepal (सिकाऔँ नेपाल)',
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0B1620] text-slate-600 dark:text-slate-300">
          Loading sign-in portal...
        </div>
      }
    >
      <LoginPortal />
    </Suspense>
  );
}
