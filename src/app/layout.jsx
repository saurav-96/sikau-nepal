import { Noto_Sans, Noto_Sans_Devanagari } from 'next/font/google';
import './globals.css';
import { AppProviders } from '@/components/providers/AppProviders';
import { getAppMode, isDemoMode } from '@/lib/config';

const notoSans = Noto_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-sans',
  display: 'swap',
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-devanagari',
  display: 'swap',
});

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

export const metadata = {
  title: 'Sikau Nepal (सिकाऔँ नेपाल) — Classroom Checks, Peer Support & Shiksha Passport',
  description:
    'Offline-first classroom checks (ClassPulse), explainable peer support (Sikau Sathi), and portable Shiksha Passport for schools in Nepal.',
  manifest: `${BASE_PATH}/manifest.json`,
  icons: {
    icon: `${BASE_PATH}/icons/sikau-icon.svg`,
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#122F46',
};

const NO_FLASH_INIT_SCRIPT = `
(function() {
  try {
    var storedTheme = window.localStorage.getItem('sikau_theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolvedTheme = (storedTheme === 'dark' || storedTheme === 'light')
      ? storedTheme
      : (prefersDark ? 'dark' : 'light');
    var root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dataset.theme = resolvedTheme;

    var storedLang = window.localStorage.getItem('sikau_lang');
    var resolvedLang = storedLang === 'ne' ? 'ne' : 'en';
    root.lang = resolvedLang;
    root.dataset.lang = resolvedLang;
  } catch (e) {}
})();
`;

export default function RootLayout({ children }) {
  const demoMode = isDemoMode();
  const appMode = getAppMode();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${notoSans.variable} ${notoDevanagari.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_INIT_SCRIPT }} />
      </head>
      <body className="antialiased min-h-screen bg-[var(--sikau-bg)] text-[var(--sikau-text)]">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <AppProviders initialDemoMode={demoMode} appMode={appMode}>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
