'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import {
  CheckCircle2,
  BarChart3,
  Users,
  FileCheck2,
  QrCode,
  ShieldCheck,
  Lock,
  RotateCw,
  AlertTriangle,
} from 'lucide-react';

const PARETO_CAUSES = [
  {
    id: 'equiv',
    en: 'Equivalent fractions (1/2 = 2/4)',
    ne: 'बराबर भिन्न (१/२ = २/४)',
    count: 5,
    pct: 50,
    cumPct: 50,
    inTop80: true,
  },
  {
    id: 'add-denom',
    en: 'Adding denominators (1+1 / 2+4 = 2/6)',
    ne: 'हरहरू जोड्ने गल्ती (१+१ / २+४ = २/६)',
    count: 3,
    pct: 30,
    cumPct: 80,
    inTop80: true,
  },
  {
    id: 'reading',
    en: 'Reading the question / operation slip',
    ne: 'प्रश्न पढ्ने वा चिन्ह बुझ्ने गल्ती',
    count: 2,
    pct: 20,
    cumPct: 100,
    inTop80: false,
  },
];

const CARD_OPTIONS = [
  { choice: 'A', label: '2/6', enNote: 'Possible misconception: added denominators', neNote: 'सम्भावित भ्रम: हरहरू जोडिएको' },
  { choice: 'B', label: '2/4', enNote: 'Possible misconception: forgot to add 1/4', neNote: 'सम्भावित भ्रम: १/४ जोड्न बिर्सिएको' },
  { choice: 'C', label: '3/4', enNote: 'Correct answer (1/2 = 2/4, 2/4 + 1/4 = 3/4)', neNote: 'सही उत्तर (१/२ = २/४, २/४ + १/४ = ३/४)' },
  { choice: 'D', label: '1/6', enNote: 'Possible misconception: multiplied denominators', neNote: 'सम्भावित भ्रम: हरहरू गुणन गरिएको' },
];

export default function InteractiveSample() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [activeStep, setActiveStep] = useState(0);
  const [selectedCardChoice, setSelectedCardChoice] = useState('A');
  const [qrMode, setQrMode] = useState('public'); // 'public' | 'authorized'

  const steps = [
    {
      id: 'check',
      icon: CheckCircle2,
      shortEn: '1. ClassPulse Check',
      shortNe: '१. क्लासपल्स जाँच',
    },
    {
      id: 'pareto',
      icon: BarChart3,
      shortEn: '2. Error Pareto (80%)',
      shortNe: '२. गल्ती पारेटो (८०%)',
    },
    {
      id: 'sathi',
      icon: Users,
      shortEn: '3. Sikau Sathi Pair',
      shortNe: '३. सिकाऔँ साथी जोडी',
    },
    {
      id: 'retest',
      icon: FileCheck2,
      shortEn: '4. Retest & Passport',
      shortNe: '४. पुनः जाँच र पासपोर्ट',
    },
    {
      id: 'qr',
      icon: QrCode,
      shortEn: '5. QR Privacy View',
      shortNe: '५. QR गोपनीयता',
    },
  ];

  const activeChoiceObj = CARD_OPTIONS.find((o) => o.choice === selectedCardChoice) || CARD_OPTIONS[0];
  const rotationDeg =
    selectedCardChoice === 'A' ? 0 : selectedCardChoice === 'B' ? -90 : selectedCardChoice === 'C' ? -180 : -270;

  return (
    <section
      id="interactive-sample"
      aria-labelledby="interactive-sample-heading"
      className="scroll-mt-20 py-12 sm:py-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-950 dark:text-amber-200 px-3 py-1 text-xs font-bold border border-amber-300 dark:border-amber-700/60">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {isNe
                ? 'काल्पनिक नमुना डेटा — कुनै वास्तविक विद्यार्थी अभिलेख होइन'
                : 'Fictional Demo Data — No Real Student Records'}
            </span>
            <h2
              id="interactive-sample-heading"
              className="mt-3 text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-slate-100 tracking-tight"
            >
              {isNe
                ? 'आशाको कक्षा ६ भिन्न पाठ: ५ चरणमा हेर्नुहोस्'
                : "Walk through Asha's Grade 6 fractions lesson"}
            </h2>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold bg-[#006E64] hover:bg-[#005850] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB460]"
          >
            {isNe ? 'पूरा डेमोमा साइन इन गर्नुहोस्' : 'Open full demo workspace'}
          </Link>
        </div>

        <p className="text-slate-600 dark:text-slate-300 max-w-3xl mb-6 text-sm sm:text-base">
          {isNe
            ? 'प्रश्न: १/२ + १/४ = ? (२४ विद्यार्थी)। शिक्षकले २ मिनेटमै कागजको कार्ड स्क्यान गरी गल्तीको मुख्य कारण पत्ता लगाउने, जोडी अभ्यास गराउने र अर्को चरण पासपोर्टमा सुरक्षित गर्ने प्रक्रिया तल क्लिक गरेर अनुभव गर्नुहोस्।'
            : 'Prompt: 1/2 + 1/4 = ? (24 pupils). Click through each step to see how a teacher spots who needs help before the bell, confirms error causes, pairs Asha with Bikash, verifies an independent retest, and saves a private next step.'}
        </p>

        {/* Step tabs */}
        <div
          role="tablist"
          aria-label={isNe ? 'अन्तरक्रियात्मक नमुना चरणहरू' : 'Interactive sample steps'}
          className="flex flex-wrap gap-2 mb-6"
        >
          {steps.map((step, idx) => {
            const Icon = step.icon;
            const selected = activeStep === idx;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`sample-panel-${step.id}`}
                id={`sample-tab-${step.id}`}
                onClick={() => setActiveStep(idx)}
                className={`inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB460] ${
                  selected
                    ? 'bg-[#122F46] dark:bg-[#006E64] text-white border-[#122F46] dark:border-[#2AB3A6] shadow-sm'
                    : 'bg-white dark:bg-[#122333] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#006E64] dark:hover:border-[#2AB3A6]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isNe ? step.shortNe : step.shortEn}</span>
              </button>
            );
          })}
        </div>

        {/* Step content container */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 sm:p-6 shadow-sm">
          {/* STEP 0: ClassPulse Check */}
          {activeStep === 0 && (
            <div
              role="tabpanel"
              id="sample-panel-check"
              aria-labelledby="sample-tab-check"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-bold text-[#122F46] dark:text-slate-100">
                    {isNe ? 'प्रश्न: १/२ + १/४ = ?' : 'Question: 1/2 + 1/4 = ?'}
                  </h3>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-900/40 text-[#006E64] dark:text-[#2AB3A6] border border-teal-200 dark:border-teal-800">
                    {isNe ? 'सही उत्तर: C (३/४)' : 'Answer key: C (3/4)'}
                  </span>
                </div>

                {/* 4 Metric cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl p-3 bg-slate-50 dark:bg-[#183044] border border-slate-200 dark:border-slate-700">
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      {isNe ? 'उत्तर दिएका' : 'Answered'}
                    </div>
                    <div className="text-xl font-extrabold text-[#122F46] dark:text-white">22 / 24</div>
                  </div>
                  <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60">
                    <div className="text-xs text-amber-900 dark:text-amber-200">
                      {isNe ? 'छुटेका (अलग)' : 'Missing (separate)'}
                    </div>
                    <div className="text-xl font-extrabold text-amber-950 dark:text-amber-100">2</div>
                  </div>
                  <div className="rounded-xl p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60">
                    <div className="text-xs text-emerald-900 dark:text-emerald-200">
                      {isNe ? 'सही (२२ मध्ये)' : 'Correct (of 22)'}
                    </div>
                    <div className="text-xl font-extrabold text-emerald-900 dark:text-emerald-100">12</div>
                  </div>
                  <div className="rounded-xl p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60">
                    <div className="text-xs text-rose-900 dark:text-rose-200">
                      {isNe ? 'गलत (२२ मध्ये)' : 'Wrong (of 22)'}
                    </div>
                    <div className="text-xl font-extrabold text-rose-900 dark:text-rose-100">10</div>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#183044] p-4 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200">
                  <p className="font-semibold text-[#122F46] dark:text-white mb-1">
                    {isNe ? 'शिक्षकको नियम (गलत विकल्प मात्र प्रमाण होइन):' : 'Teacher judgement comes first:'}
                  </p>
                  <p>
                    {isNe
                      ? 'गलत विकल्पले सम्भावित भ्रमको सङ्केत मात्र दिन्छ — यसले कहिल्यै पक्का प्रमाणित गर्दैन। शिक्षकले सानो थप प्रश्न सोधेर मुख्य कारण पुष्टि गर्नुहुन्छ।'
                      : 'A wrong option suggests a possible misconception for confirmation — it never proves one. Two missing pupils are kept separate in a Check-In list rather than counted as wrong.'}
                  </p>
                </div>
              </div>

              {/* Interactive rotating card tester */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F2130] p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    {isNe ? 'आशाको कार्ड घुमाएर हेर्नुहोस्' : "Try rotating Asha's card"}
                  </span>
                  <RotateCw className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
                </div>

                <div className="flex items-center justify-center py-3">
                  <div
                    className="w-28 h-28 rounded-xl bg-white border-2 border-[#122F46] flex items-center justify-center relative transition-transform duration-300 motion-reduce:transition-none shadow-sm"
                    style={{ transform: `rotate(${rotationDeg}deg)` }}
                    aria-hidden="true"
                  >
                    <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[11px] font-extrabold text-[#122F46]">A</span>
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-[#122F46] rotate-90">B</span>
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[11px] font-extrabold text-[#122F46] rotate-180">C</span>
                    <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[11px] font-extrabold text-[#122F46] -rotate-90">D</span>
                    <div className="w-14 h-14 bg-[#0B1620] p-1.5 grid grid-cols-4 gap-0.5">
                      {[1,0,0,1, 1,1,1,0, 0,0,1,0, 1,1,1,0].map((b, i) => (
                        <div key={i} className={b ? 'bg-white' : 'bg-[#0B1620]'} />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 mt-2">
                  {CARD_OPTIONS.map((opt) => (
                    <button
                      key={opt.choice}
                      type="button"
                      onClick={() => setSelectedCardChoice(opt.choice)}
                      className={`min-h-[44px] rounded-lg text-xs font-bold border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB460] ${
                        selectedCardChoice === opt.choice
                          ? 'bg-[#006E64] text-white border-[#006E64]'
                          : 'bg-white dark:bg-[#122333] text-[#122F46] dark:text-slate-100 border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {opt.choice}: {opt.label}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate-700 dark:text-slate-200">
                  <strong>{activeChoiceObj.choice} ({activeChoiceObj.label}):</strong>{' '}
                  {isNe ? activeChoiceObj.neNote : activeChoiceObj.enNote}
                </p>
              </div>
            </div>
          )}

          {/* STEP 1: Pareto */}
          {activeStep === 1 && (
            <div
              role="tabpanel"
              id="sample-panel-pareto"
              aria-labelledby="sample-tab-pareto"
              className="space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#122F46] dark:text-white">
                    {isNe
                      ? 'पुष्टि गरिएका गल्ती कारणहरू (१० गलत उत्तरमध्ये शीर्ष २ = ८०%)'
                      : 'Confirmed error causes (Top 2 cover 80% of 10 wrong answers)'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {isNe
                      ? 'थप जाँच प्रश्न: "कुन भिन्न १/२ सँग बराबर हुन्छ?" · २ छुटेका विद्यार्थी अलग राखिएका छन्।'
                      : 'Follow-up check: "Which fraction equals 1/2?" · 2 missing pupils kept separate.'}
                  </p>
                </div>
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[#FFB460]/25 text-[#122F46] dark:text-[#FFC47A] border border-[#FFB460]">
                  {isNe ? 'शीर्ष २ कारण = ८/१० (८०%)' : 'Top 2 causes = 8/10 (80%)'}
                </span>
              </div>

              {/* Accessible visual bars + table */}
              <div className="space-y-3">
                {PARETO_CAUSES.map((c) => (
                  <div key={c.id} className="space-y-1">
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-semibold text-[#122F46] dark:text-slate-100">
                        {isNe ? c.ne : c.en}
                        {c.inTop80 && (
                          <span className="ml-2 inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-teal-100 dark:bg-teal-900/50 text-[#006E64] dark:text-[#2AB3A6]">
                            {isNe ? 'शीर्ष ८०% समूह' : 'Top 80% focus'}
                          </span>
                        )}
                      </span>
                      <span className="text-xs sm:text-sm font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {c.count}/10 ({c.pct}%) · {isNe ? 'संचित' : 'Cum.'} {c.cumPct}%
                      </span>
                    </div>
                    <div className="w-full h-4 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${c.inTop80 ? 'bg-[#006E64] dark:bg-[#2AB3A6]' : 'bg-slate-400 dark:bg-slate-500'}`}
                        style={{ width: `${c.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      <th className="py-2 pr-3 font-semibold">{isNe ? 'पुष्टि गरिएको कारण' : 'Confirmed cause'}</th>
                      <th className="py-2 px-3 font-semibold">{isNe ? 'संख्या' : 'Count'}</th>
                      <th className="py-2 px-3 font-semibold">{isNe ? 'हिस्सा (१० मध्ये)' : 'Share (of 10 wrong)'}</th>
                      <th className="py-2 pl-3 font-semibold">{isNe ? 'संचित %' : 'Cumulative %'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {PARETO_CAUSES.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 pr-3 font-medium text-[#122F46] dark:text-slate-100">
                          {isNe ? c.ne : c.en}
                        </td>
                        <td className="py-2 px-3">{c.count}</td>
                        <td className="py-2 px-3">{c.pct}%</td>
                        <td className="py-2 pl-3 font-semibold">{c.cumPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isNe
                  ? 'नोट: पारेटोले आजका गल्तीहरू कहाँ केन्द्रित छन् भन्ने देखाउँछ; यसले स्वतः ८०% सुधारको दाबी गर्दैन।'
                  : 'Note: Pareto highlights where errors cluster today (8 of 10 wrong answers) so teaching time targets the highest-leverage gaps — it never claims an automatic 80% learning gain.'}
              </p>
            </div>
          )}

          {/* STEP 2: Sikau Sathi */}
          {activeStep === 2 && (
            <div
              role="tabpanel"
              id="sample-panel-sathi"
              aria-labelledby="sample-tab-sathi"
              className="grid grid-cols-1 md:grid-cols-2 gap-5"
            >
              <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#006E64] dark:text-[#2AB3A6]">
                    {isNe ? 'सुझाइएको जोडी (शिक्षकद्वारा सम्पादनयोग्य)' : 'Suggested Peer Pair (Teacher editable)'}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded bg-white dark:bg-[#122333] border border-teal-200 dark:border-teal-800 font-semibold">
                    {isNe ? '१० मिनेट' : '10 mins'}
                  </span>
                </div>
                <div className="text-base font-bold text-[#122F46] dark:text-white">
                  {isNe ? 'आशा तामाङ ↔ विकास गुरुङ' : 'Asha Tamang ↔ Bikash Gurung'}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {isNe
                    ? 'कारण: आशाले बराबर भिन्नमा सहयोग मागेकी छन्; विकासले आज बराबर भिन्न ठीक गरे र हालै ट्युटर बनेका छैनन् (पालो घुमाइयो)। कुनै स्थायी "कमजोर/तेज" ट्याग छैन।'
                    : 'Why matched: Asha needs equivalent-fraction practice today; Bikash demonstrated this skill and has not tutored recently (rotation & load cap applied). Zero permanent "fast/slow" labels.'}
                </p>
                <div className="text-xs text-slate-600 dark:text-slate-300 border-t border-teal-200/80 dark:border-teal-800/80 pt-2">
                  {isNe
                    ? 'छुटेका २ विद्यार्थीलाई अलग "जाँच गर्नुपर्ने" सूचीमा राखिन्छ; उपयुक्त जोडी नमिलेमा शिक्षक-नेतृत्व समूह सुझाइन्छ।'
                    : 'The 2 missing pupils stay in a separate Check-In list. If no suitable peer exists, Sikau Sathi recommends a teacher-led station.'}
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wide text-amber-950 dark:text-amber-200">
                  {isNe ? 'कागज पट्टी पट्याउने अभ्यास' : 'Paper-Strip Folding Activity'}
                </h3>
                <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700 dark:text-slate-200">
                  <li>
                    {isNe
                      ? 'दुई बराबर कागजका पट्टी लिनुहोस्। पहिलोलाई २ बराबर भाग (१/२) मा पट्याउनुहोस्।'
                      : 'Take two equal paper strips. Fold the first strip into 2 equal halves (1/2).'}
                  </li>
                  <li>
                    {isNe
                      ? 'दोस्रो पट्टीलाई ४ बराबर भाग (१/४) मा पट्याउनुहोस् र १/२ सँग २/४ मिलाएर हेर्नुहोस्।'
                      : 'Fold the second strip into 4 equal quarters (1/4) and align 1/2 directly beside 2/4.'}
                  </li>
                  <li>
                    {isNe
                      ? 'अब २/४ मा अर्को १/४ जोडेर कुल ३/४ भएको आफैँ भन्नुहोस्।'
                      : 'Add one more 1/4 strip onto 2/4 and explain aloud why 1/2 + 1/4 equals 3/4.'}
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* STEP 3: Independent Retest & Passport Review */}
          {activeStep === 3 && (
            <div
              role="tabpanel"
              id="sample-panel-retest"
              aria-labelledby="sample-tab-retest"
              className="grid grid-cols-1 md:grid-cols-2 gap-5"
            >
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#183044] p-4 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wide text-[#006E64] dark:text-[#2AB3A6]">
                  {isNe ? 'स्वतन्त्र समतुल्य पुनः जाँच' : 'Independent Equivalent Retest'}
                </span>
                <div className="text-xl font-extrabold text-[#122F46] dark:text-white">
                  1/2 + 1/6 = 4/6 (2/3)
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {isNe
                    ? 'आशाले जोडी अभ्यासपछि आफैँ १/२ लाई ३/६ मा बदलेर ३/६ + १/६ = ४/६ सही हल गरिन्।'
                    : 'After the paper-strip activity, Asha independently converted 1/2 to 3/6 and solved 1/2 + 1/6 = 4/6.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#006E64]/40 dark:border-[#2AB3A6]/40 bg-white dark:bg-[#0F2130] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#122F46] dark:text-slate-200">
                    {isNe ? 'शिक्षा पासपोर्ट समीक्षा (शिक्षकद्वारा सुरक्षित)' : 'Saved Shiksha Passport Review'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-950 dark:text-amber-200">
                    {isNe ? 'अभ्यास गर्दै (Practising)' : 'Practising'}
                  </span>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">{isNe ? 'विद्यार्थी' : 'Learner'}</dt>
                    <dd className="font-semibold text-[#122F46] dark:text-white">Asha Tamang (SKN-LRN-0007)</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">{isNe ? 'अर्को हप्ताको अभ्यास' : 'Next week check'}</dt>
                    <dd className="font-semibold text-[#006E64] dark:text-[#2AB3A6]">1/2 + 1/8 = 5/8</dd>
                  </div>
                </dl>
                <p className="text-xs text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-700 pt-2">
                  {isNe
                    ? 'कक्षाको अभ्यास समीक्षाले विद्यालयको आधिकारिक त्रैमासिक अङ्क स्वतः परिवर्तन गर्दैन।'
                    : 'Classroom practice reviews carry full revision history and never automatically overwrite official school term marks.'}
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: QR Privacy View */}
          {activeStep === 4 && (
            <div
              role="tabpanel"
              id="sample-panel-qr"
              aria-labelledby="sample-tab-qr"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-[#122F46] dark:text-white">
                    {isNe ? 'सार्वजनिक बनाम अधिकृत QR स्क्यान तुलना' : 'Compare Public vs Authorized QR Scan'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {isNe
                      ? 'यदि विद्यार्थीको कार्ड हराएमा अपरिचित व्यक्तिले स्क्यान गर्दा कुनै पनि व्यक्तिगत जानकारी देखिँदैन।'
                      : 'Tokens are opaque and carried in the URL #fragment. Lost cards reveal zero personal data to unauthenticated scans.'}
                  </p>
                </div>

                <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-[#0F2130] border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setQrMode('public')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      qrMode === 'public'
                        ? 'bg-[#122F46] text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isNe ? 'सार्वजनिक / हराएको कार्ड' : 'Public / Lost Card'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrMode('authorized')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      qrMode === 'authorized'
                        ? 'bg-[#006E64] text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isNe ? 'अधिकृत शिक्षक / स्थानान्तरण' : 'Authorized Teacher / Transfer'}
                  </button>
                </div>
              </div>

              {qrMode === 'public' ? (
                <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-[#0F2130] p-5 space-y-3">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-[#122F46] dark:text-white">
                    <Lock className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
                    {isNe ? 'बाल-सुरक्षित हराएको कार्ड स्क्रिन' : 'Child-Safe Lost-Card Screen'}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    {isNe
                      ? 'यो विद्यालयको सिकाइ पासपोर्ट कार्ड हो। गोपनीयताको लागि यहाँ विद्यार्थीको नाम, उमेर, विद्यालय वा अङ्क देखाइँदैन। कृपया नजिकको विद्यालय कार्यालयमा फिर्ता गर्नुहोस् वा अधिकृत खाताबाट साइन इन गर्नुहोस्।'
                      : 'This is a school learning passport card. To protect child privacy, no name, age, school, marks, or learning needs are shown publicly. Please return this card to the school office or sign in with an authorized account.'}
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    <span className="px-2.5 py-1 rounded bg-emerald-100 dark:bg-emerald-950/50">
                      {isNe ? 'नाम लुकाइएको' : 'Name hidden'}
                    </span>
                    <span className="px-2.5 py-1 rounded bg-emerald-100 dark:bg-emerald-950/50">
                      {isNe ? 'विद्यालय लुकाइएको' : 'School hidden'}
                    </span>
                    <span className="px-2.5 py-1 rounded bg-emerald-100 dark:bg-emerald-950/50">
                      {isNe ? 'अङ्क लुकाइएको' : 'Marks hidden'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-teal-300 dark:border-teal-700 bg-teal-50/50 dark:bg-teal-950/30 p-5 space-y-3">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-[#006E64] dark:text-[#2AB3A6]">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    {isNe
                      ? 'अधिकृत दृश्य (स्रोत विद्यालयको स्वीकृतिपछि मात्र स्थानान्तरण)'
                      : 'Authorized View (Cross-school transfer requires source-school approval)'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div className="p-3 rounded-lg bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700">
                      <div className="text-xs text-slate-500 dark:text-slate-400">{isNe ? 'विद्यार्थी सन्दर्भ' : 'Learner Ref'}</div>
                      <div className="font-bold text-[#122F46] dark:text-white">Asha Tamang · SKN-LRN-0007</div>
                    </div>
                    <div className="p-3 rounded-lg bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700">
                      <div className="text-xs text-slate-500 dark:text-slate-400">{isNe ? 'समीक्षित सीप' : 'Reviewed Skill'}</div>
                      <div className="font-bold text-[#006E64] dark:text-[#2AB3A6]">
                        {isNe ? 'भिन्न: अभ्यास गर्दै' : 'Fractions: Practising'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700">
                      <div className="text-xs text-slate-500 dark:text-slate-400">{isNe ? 'अर्को अभ्यास' : 'Next Step'}</div>
                      <div className="font-bold text-[#122F46] dark:text-white">1/2 + 1/8 ({isNe ? 'अर्को हप्ता' : 'Next week'})</div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isNe
                      ? 'सहपाठी जोडीको विवरण र कक्षाको कच्चा प्रतिक्रिया स्थानान्तरण प्याकेटमा कहिल्यै पठाइँदैन।'
                      : 'Peer pairing histories and raw classroom confidence polls are never included in cross-school transfer snapshots.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
