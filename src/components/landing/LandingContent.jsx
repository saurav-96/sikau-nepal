'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookOpen,
  GraduationCap,
  Menu,
  Moon,
  Printer,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useAuth, useTheme } from '@/components/providers/AppProviders';
import './home.css';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

export default function LandingContent() {
  const { lang, toggleLang } = useI18n();
  const { theme, toggleTheme, mounted } = useTheme();
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isNe = lang === 'ne';
  const tr = (en, ne) => (isNe ? ne : en);
  const signed = user?.status === 'approved' && ['teacher', 'student', 'school'].includes(user.role);
  const portalHref = signed ? `/${user.role}/` : '/login/';

  const modules = [
    {
      icon: ScanLine,
      iconBg: 'bg-[#6941D9]/12 text-[#6941D9] dark:bg-[#8B5CF6]/20 dark:text-[#C4B5FD]',
      title: 'ClassPulse',
      titleNe: 'क्लासपल्स',
      description: tr(
        'Understand your classroom in seconds.',
        'केही सेकेन्डमै कक्षाको बुझाइ थाहा पाउनुहोस्।'
      ),
      actionLabel: tr('Explore ClassPulse', 'क्लासपल्स हेर्नुहोस्'),
      href: signed && user.role === 'teacher' ? '/teacher/pulse/' : '/login/?tab=teacher',
    },
    {
      icon: Users,
      iconBg: 'bg-[#2563EB]/12 text-[#2563EB] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]',
      title: 'Sikau Sathi',
      titleNe: 'सिकाऔँ साथी',
      description: tr(
        'Connect students who can help each other.',
        'एकअर्कालाई सहयोग गर्न सक्ने विद्यार्थीहरू जोड्नुहोस्।'
      ),
      actionLabel: tr('See Peer Learning', 'साथी सिकाइ हेर्नुहोस्'),
      href: signed && user.role === 'teacher' ? '/teacher/sathi/' : '/login/?tab=teacher',
    },
    {
      icon: BookOpen,
      iconBg: 'bg-[#0891B2]/12 text-[#0891B2] dark:bg-[#22D3EE]/20 dark:text-[#67E8F9]',
      title: 'Shiksha Passport',
      titleNe: 'शिक्षा पासपोर्ट',
      description: tr(
        "Preserve every student's learning journey.",
        'हरेक विद्यार्थीको सिकाइ यात्रा सुरक्षित राख्नुहोस्।'
      ),
      actionLabel: tr('View E-Passport', 'ई-पासपोर्ट हेर्नुहोस्'),
      href: signed && user.role === 'student' ? '/student/' : signed && user.role === 'teacher' ? '/teacher/passports/' : '/login/?tab=student',
    },
  ];

  const pillars = [
    {
      icon: Smartphone,
      title: tr('No smartphone required for students', 'विद्यार्थीलाई स्मार्टफोन आवश्यक पर्दैन'),
      detail: tr(
        'Only the teacher uses one phone. Every student responds with a printed paper card.',
        'कक्षामा शिक्षकको एउटा फोन मात्र भए पुग्छ। विद्यार्थीले छापिएको कागजको कार्डबाटै उत्तर दिन्छन्।'
      ),
    },
    {
      icon: WifiOff,
      title: tr('Offline classroom functionality', 'इन्टरनेट बिना नै कक्षा सञ्चालन'),
      detail: tr(
        'Prepare your class pack before lessons, scan cards offline, and sync cleanly when back online.',
        'कक्षाअघि प्याक तयार गरी इन्टरनेट नहुँदा पनि स्क्यान गर्नुहोस् र पछि सुरक्षित सिङ्क गर्नुहोस्।'
      ),
    },
    {
      icon: Printer,
      title: tr('Affordable printed response cards', 'सस्तो र टिकाउ कागजका कार्ड'),
      detail: tr(
        'Print reusable black-and-white A/B/C/D cards on plain A4 paper at any local printer.',
        'साधारण A4 श्यामश्वेत कागजमा A/B/C/D कार्ड छापेर बारम्बार प्रयोग गर्न सकिन्छ।'
      ),
      linkHref: '/print/cards/',
      linkText: tr('Open printable cards', 'कार्ड छाप्नुहोस्'),
    },
    {
      icon: Award,
      title: tr('Continuous learning records', 'निरन्तर सिकाइ अभिलेख'),
      detail: tr(
        'Teacher-reviewed skills and school results travel safely across terms and authorized school transfers.',
        'शिक्षकले समीक्षा गरेको प्रगति र विद्यालय नतिजा सुरक्षित रूपमा अर्को कक्षा वा विद्यालयमा लैजान सकिन्छ।'
      ),
    },
  ];

  return (
    <div id="top" className="sk-home flex flex-col">
      {/* HERO + FLOATING NAVBAR */}
      <div className="sk-sky">
        <header className="sk-bar sk-width" aria-label={tr('Primary Header', 'मुख्य हेडर')}>
          <Link href="/" className="sk-word">
            <span className="sk-logo-mark" aria-hidden="true">
              <GraduationCap className="w-5 h-5" />
            </span>
            <span>{tr('Sikau Nepal', 'सिकाऔँ नेपाल')}</span>
          </Link>

          <nav className="sk-nav-links" aria-label={tr('Primary navigation', 'मुख्य नेभिगेसन')}>
            <a href="#top">{tr('Home', 'गृहपृष्ठ')}</a>
            <a href="#how">{tr('How It Works', 'कसरी चल्छ')}</a>
            <a href="#features">{tr('Features', 'विशेषता')}</a>
            <Link href="/help">{tr('Help', 'सहायता')}</Link>
          </nav>

          <div className="sk-tools">
            <button
              type="button"
              onClick={toggleLang}
              className="sk-tool-btn"
              aria-label={isNe ? 'Switch language to English' : 'नेपाली भाषामा बदल्नुहोस्'}
            >
              {tr('नेपाली', 'EN')}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="sk-tool-btn"
              aria-label={
                mounted && theme === 'dark'
                  ? tr('Switch to light theme', 'उज्यालो थिममा जानुहोस्')
                  : tr('Switch to dark theme', 'अँध्यारो थिममा जानुहोस्')
              }
            >
              {mounted && theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-[#6941D9]" aria-hidden="true" />
              )}
            </button>
            <Link href={portalHref} className="sk-tool-btn sk-signin-pill">
              {signed ? tr('Workspace', 'मेरो पोर्टल') : tr('Sign In', 'साइन इन')}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? tr('Close menu', 'मेनु बन्द गर्नुहोस्') : tr('Open menu', 'मेनु खोल्नुहोस्')}
              className="sk-tool-btn sk-mobile-menu-btn"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {mobileMenuOpen ? (
          <nav
            aria-label={tr('Mobile menu', 'मोबाइल मेनु')}
            className="sk-width mt-3 rounded-2xl border border-[#DCE1F7] dark:border-white/15 bg-white/95 dark:bg-[#0D1235]/95 p-3 flex flex-col gap-1 md:hidden shadow-md"
          >
            <a href="#top" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#161736] dark:text-white no-underline hover:bg-[#F4F6FD] dark:hover:bg-white/10">
              {tr('Home', 'गृहपृष्ठ')}
            </a>
            <a href="#how" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#161736] dark:text-white no-underline hover:bg-[#F4F6FD] dark:hover:bg-white/10">
              {tr('How It Works', 'कसरी चल्छ')}
            </a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#161736] dark:text-white no-underline hover:bg-[#F4F6FD] dark:hover:bg-white/10">
              {tr('Features', 'विशेषता')}
            </a>
            <Link href="/help" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#161736] dark:text-white no-underline hover:bg-[#F4F6FD] dark:hover:bg-white/10">
              {tr('Help', 'सहायता')}
            </Link>
          </nav>
        ) : null}

        {/* HERO */}
        <section className="sk-width sk-hero" aria-label={tr('Introduction', 'परिचय')}>
          <div>
            <div className="sk-hero-badge">
              <span>{tr('Sikau Nepal · सिकाऔँ नेपाल', 'सिकाऔँ नेपाल · Sikau Nepal')}</span>
            </div>
            <h1>
              {tr('Every Student', 'हरेक विद्यार्थीको')}
              <br />
              <span>{tr('Has a Voice.', 'आवाज सुनौँ।')}</span>
            </h1>
            <p>
              {tr(
                "One teacher's phone and a set of printed cards help every student communicate, learn together and carry their learning progress wherever they go.",
                'शिक्षकको एउटा फोन र छापिएका कार्डहरूले हरेक विद्यार्थीलाई आफ्ना कुरा राख्न, सँगै सिक्न र आफ्नो सिकाइ प्रगति सुरक्षित राख्न मद्दत गर्छ।'
              )}
            </p>
            <div className="sk-buttons">
              <Link href={portalHref} className="sk-btn-hero-primary">
                <span>{signed ? tr('Open Workspace', 'पोर्टल खोल्नुहोस्') : tr('Get Started', 'सुरु गर्नुहोस्')}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a href="#how" className="sk-btn-hero-secondary">
                <span>{tr('How It Works', 'कसरी चल्छ')}</span>
              </a>
            </div>
          </div>

          <div className="sk-hero-visual">
            <div className="sk-hero-glow" aria-hidden="true" />
            <img
              src={`${BASE_PATH}/learner.webp`}
              alt={tr(
                'Student in a hoodie with laptop and printed response card',
                'ल्यापटप र कक्षाको कार्ड समातेका नेपाली विद्यार्थी'
              )}
              width={520}
              height={520}
              fetchPriority="high"
              className="sk-float"
            />
          </div>
        </section>
      </div>

      {/* SECTION 3 — HOW SIKAU WORKS */}
      <main id="main-content" className="flex-1">
        <section id="how" className="sk-section sk-width">
          <div className="sk-section-head">
            <h2>{tr('How Sikau Works', 'सिकाऔँ नेपाल कसरी चल्छ')}</h2>
            <p>
              {tr(
                'Three connected tools for daily classroom teaching and continuous learner support.',
                'दैनिक कक्षाकोठा शिक्षण र निरन्तर विद्यार्थी सहयोगका लागि तीन जोडिएका माध्यम।'
              )}
            </p>
          </div>

          <div className="sk-cards-grid">
            {modules.map((mod) => {
              const Icon = mod.icon;
              return (
                <article key={mod.title} className="sk-card">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${mod.iconBg}`}>
                    <Icon className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl font-extrabold text-[#161736] dark:text-white m-0">
                    {isNe ? `${mod.titleNe} (${mod.title})` : mod.title}
                  </h3>
                  <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] leading-relaxed flex-1 m-0">
                    {mod.description}
                  </p>
                  <div className="pt-2">
                    <Link
                      href={mod.href}
                      className="inline-flex items-center gap-1.5 text-sm font-bold text-[#6941D9] dark:text-[#22D3EE] no-underline hover:underline"
                    >
                      <span>{mod.actionLabel}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* SECTION 4 — WHY SIKAU NEPAL */}
        <section id="features" className="sk-section sk-why-band">
          <div className="sk-width">
            <div className="sk-section-head">
              <h2>{tr('Why Sikau Nepal', 'सिकाऔँ नेपाल किन?')}</h2>
              <p>
                {tr(
                  'Built for rural and connected schools alike — lightweight, private, and simple for first-time users.',
                  'ग्रामीण र सहरका सबै विद्यालयका लागि हल्का, सुरक्षित र सजिलो प्रणाली।'
                )}
              </p>
            </div>

            <div className="sk-why-grid">
              {pillars.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 sm:p-6 flex items-start gap-4"
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#6941D9]/12 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base sm:text-lg font-extrabold text-[#161736] dark:text-white m-0">
                        {item.title}
                      </h3>
                      <p className="text-sm text-[#59627A] dark:text-[#B8C1E0] m-0 leading-relaxed">
                        {item.detail}
                      </p>
                      {item.linkHref ? (
                        <Link
                          href={item.linkHref}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] no-underline hover:underline pt-0.5"
                        >
                          <span>{item.linkText}</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 5 — MINIMAL FOOTER */}
      <footer className="sk-footer bg-[#F4F6FD] dark:bg-[#080B27]">
        <div className="sk-width flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-extrabold text-[#161736] dark:text-white">
              {tr('Sikau Nepal (सिकाऔँ नेपाल)', 'सिकाऔँ नेपाल (Sikau Nepal)')}
            </div>
            <div className="text-xs flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#6941D9] dark:text-[#22D3EE] shrink-0" aria-hidden="true" />
              <span>
                {tr(
                  'Every Student Heard. Every Learner Supported. Every Journey Remembered.',
                  'हरेक विद्यार्थीको आवाज। हरेक सिकारुलाई साथ। हरेक सिकाइ यात्राको निरन्तरता।'
                )}
              </span>
            </div>
          </div>

          <nav
            aria-label={tr('Footer links', 'फुटर लिङ्कहरू')}
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm font-semibold"
          >
            <Link href="/help" className="text-inherit no-underline hover:text-[#6941D9] dark:hover:text-[#22D3EE]">
              {tr('Help Center', 'सहायता केन्द्र')}
            </Link>
            <Link href="/help#privacy" className="text-inherit no-underline hover:text-[#6941D9] dark:hover:text-[#22D3EE]">
              {tr('Privacy', 'गोपनीयता')}
            </Link>
            <Link href="/login?tab=school&mode=register" className="text-inherit no-underline hover:text-[#6941D9] dark:hover:text-[#22D3EE]">
              {tr('School Registration', 'विद्यालय दर्ता')}
            </Link>
            <Link href="/login" className="text-inherit no-underline hover:text-[#6941D9] dark:hover:text-[#22D3EE]">
              {tr('Sign In', 'साइन इन')}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
