'use client';

import { useI18n } from '@/lib/i18n';
import { ChevronDown } from 'lucide-react';

const GROUPS = [
  {
    id: 'classpulse',
    badgeEn: 'Group 1 · ClassPulse',
    badgeNe: 'समूह १ · क्लासपल्स',
    titleEn: '4 Classroom Signals Missed Today',
    titleNe: 'कक्षाकोठामा छुट्ने ४ सिकाइ सङ्केतहरू',
    accentClass: 'bg-teal-100 text-[#006E64] dark:bg-teal-900/50 dark:text-[#2AB3A6]',
    problems: [
      {
        num: 1,
        titleEn: 'Missed voices',
        titleNe: 'छुटेका आवाजहरू',
        descEn: 'In a 35–45 pupil room, only a few hands go up while quiet learners stay unchecked until exams.',
        descNe: '३५–४५ विद्यार्थीको कक्षामा केहीले मात्र हात उठाउँछन्; शान्त विद्यार्थीको बुझाइ परीक्षासम्म जाँच हुँदैन।',
      },
      {
        num: 2,
        titleEn: 'Slow checks',
        titleNe: 'ढिलो जाँच प्रक्रिया',
        descEn: 'Marking notebooks takes hours after class, too late to adjust teaching before the bell rings.',
        descNe: 'कापी जाँच्न घण्टौँ लाग्छ, जसले गर्दा घण्टी बज्नुअघि नै पाठ सुधार्न समय पुग्दैन।',
      },
      {
        num: 3,
        titleEn: 'Misleading confidence',
        titleNe: 'भ्रामक आत्मविश्वास',
        descEn: 'Chorused "yes, understood" or copying a neighbour hides whether a pupil actually grasped the concept.',
        descNe: 'समूहमा "बुझ्यौँ" भन्नु वा साथीको हेरेर सार्नुले वास्तविक बुझाइ लुकाउँछ।',
      },
      {
        num: 4,
        titleEn: 'Hidden errors',
        titleNe: 'लुकेका गल्तीका कारण',
        descEn: 'Knowing a pupil picked the wrong answer does not show which specific misconception caused it.',
        descNe: 'उत्तर गलत भयो भन्ने मात्र थाहा हुँदा कुन भ्रमका कारण गल्ती भयो भन्ने खुल्दैन।',
      },
    ],
  },
  {
    id: 'sathi',
    badgeEn: 'Group 2 · Sikau Sathi',
    badgeNe: 'समूह २ · सिकाऔँ साथी',
    titleEn: '4 Classroom Support Gaps',
    titleNe: 'कक्षाकोठाका ४ सहयोग अन्तरहरू',
    accentClass: 'bg-amber-100 text-amber-950 dark:bg-amber-900/40 dark:text-[#FFC47A]',
    problems: [
      {
        num: 5,
        titleEn: 'Limited teacher attention',
        titleNe: 'शिक्षकको सीमित समय',
        descEn: 'One teacher cannot sit beside 10 struggling pupils individually inside a single 45-minute period.',
        descNe: 'एउटै ४५ मिनेटको घण्टीमा एक शिक्षकले १० जना विद्यार्थीलाई छुट्टाछुट्टै सहयोग गर्न भ्याउनुहुन्न।',
      },
      {
        num: 6,
        titleEn: 'Mismatched pairs',
        titleNe: 'नमिल्ने जोडीहरू',
        descEn: 'Ad-hoc seating often pairs two stuck learners together or labels pupils permanently as "weak".',
        descNe: 'बसाइअनुसार बनेको जोडीमा दुवै जना अलमलमा पर्न सक्छन् वा विद्यार्थीमाथि स्थायी ट्याग लाग्छ।',
      },
      {
        num: 7,
        titleEn: 'Repeated tutor burden',
        titleNe: 'एउटै विद्यार्थीमाथि दोहोरिने भार',
        descEn: 'Without rotation tracking, the same two or three students are asked to help classmates every day.',
        descNe: 'पालो नघुमाउँदा सधैँ एउटै २–३ जना विद्यार्थीमाथि अरूलाई सिकाउने भार पर्छ।',
      },
      {
        num: 8,
        titleEn: 'Missing retests',
        titleNe: 'पुनः जाँचको अभाव',
        descEn: 'Peer help often ends without an independent follow-up check to verify the learner can now solve solo.',
        descNe: 'सहयोगपछि विद्यार्थीले आफैँ हल गर्न सके कि सकेनन् भनी स्वतन्त्र पुनः जाँच प्रायः हुँदैन।',
      },
    ],
  },
  {
    id: 'passport',
    badgeEn: 'Group 3 · Shiksha Passport',
    badgeNe: 'समूह ३ · शिक्षा पासपोर्ट',
    titleEn: '4 Learning Record Gaps',
    titleNe: 'सिकाइ अभिलेखका ४ समस्याहरू',
    accentClass: 'bg-slate-200 text-[#122F46] dark:bg-slate-800 dark:text-slate-100',
    problems: [
      {
        num: 9,
        titleEn: 'Marks without skill detail',
        titleNe: 'सीप विवरणबिनाको अङ्क',
        descEn: 'A term total like 48/100 tells neither the learner nor the next teacher which skill needs practice.',
        descNe: '४८/१०० जस्तो कुल अङ्कले विद्यार्थी वा अर्को शिक्षकलाई कुन सीपमा अभ्यास चाहिन्छ भन्ने बताउँदैन।',
      },
      {
        num: 10,
        titleEn: 'Scattered terms',
        titleNe: 'छरिएका त्रैमासिक अभिलेख',
        descEn: 'Term ledgers, attendance sheets, and teacher notes sit in separate registers that rarely connect.',
        descNe: 'अङ्क तालिका, हाजिरी र शिक्षकको टिप्पणी अलग-अलग रजिस्टरमा छरिएर रहन्छन्।',
      },
      {
        num: 11,
        titleEn: 'Transfer gaps',
        titleNe: 'विद्यालय स्थानान्तरणको खाडल',
        descEn: 'When a family moves schools, prior learning context is lost and teachers must restart assessment.',
        descNe: 'विद्यार्थीले विद्यालय सार्दा अघिल्लो सिकाइ विवरण हराउँछ र फेरि शून्यबाट मूल्याङ्कन गर्नुपर्छ।',
      },
      {
        num: 12,
        titleEn: 'Duplicate records',
        titleNe: 'दोहोरिएका अभिलेखहरू',
        descEn: 'Re-entering names across years and classes creates spelling mismatches and split learner identities.',
        descNe: 'हरेक वर्ष र कक्षामा नाम दोहोर्‍याएर लेख्दा हिज्जे फरक पर्छ र एउटै विद्यार्थीको अभिलेख विभाजित हुन्छ।',
      },
    ],
  },
];

export default function ProblemGroups() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  return (
    <section
      aria-labelledby="problems-heading"
      className="py-12 sm:py-16 bg-slate-50/80 dark:bg-[#0F1E2B] border-y border-slate-200 dark:border-slate-800"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mb-8">
          <h2
            id="problems-heading"
            className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-slate-100 tracking-tight"
          >
            {isNe
              ? 'लक्षित १२ समस्याहरू — ३ व्यावहारिक समूहमा'
              : '12 targeted classroom & record problems in 3 groups'}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
            {isNe
              ? 'प्रत्येक समूह खोलेर कक्षाकोठामा देखिने वास्तविक बाधा र सिकाऔँ नेपालको दृष्टिकोण हेर्नुहोस्।'
              : 'Expand each group to inspect the specific classroom signal, support gap, or continuity problem addressed by each module.'}
          </p>
        </div>

        <div className="space-y-4">
          {GROUPS.map((group, idx) => (
            <details
              key={group.id}
              open={idx === 0}
              className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] overflow-hidden shadow-xs"
            >
              <summary className="list-none cursor-pointer select-none px-5 py-4 min-h-[56px] flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#183044] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#FFB460]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${group.accentClass}`}>
                    {isNe ? group.badgeNe : group.badgeEn}
                  </span>
                  <span className="text-base sm:text-lg font-bold text-[#122F46] dark:text-slate-100">
                    {isNe ? group.titleNe : group.titleEn}
                  </span>
                </div>
                <ChevronDown
                  className="w-5 h-5 shrink-0 text-slate-500 dark:text-slate-300 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>

              <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {group.problems.map((p) => (
                  <div
                    key={p.num}
                    className="rounded-xl p-4 bg-slate-50 dark:bg-[#183044] border border-slate-200/80 dark:border-slate-700/80"
                  >
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 w-7 h-7 rounded-full bg-[#122F46] dark:bg-[#006E64] text-white text-xs font-bold flex items-center justify-center">
                        {p.num}
                      </span>
                      <div>
                        <h3 className="font-bold text-sm sm:text-base text-[#122F46] dark:text-white">
                          {isNe ? p.titleNe : p.titleEn}
                        </h3>
                        <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {isNe ? p.descNe : p.descEn}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
