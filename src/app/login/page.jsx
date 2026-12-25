import { Suspense } from 'react';
import LoginPortal from '@/components/auth/LoginPortal';

export const metadata = {
  title: 'Sign in | Sikau Nepal (सिकाऔँ नेपाल)',
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6FD] dark:bg-[#080B27] text-[#59627A] dark:text-[#B8C1E0]">
          Loading sign-in portal...
        </div>
      }
    >
      <LoginPortal />
    </Suspense>
  );
}
