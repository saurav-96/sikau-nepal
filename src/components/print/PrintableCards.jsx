'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, ExternalLink, Printer } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { renderCardSvg } from '@/lib/domain/aruco';
import {
  downloadCardPng,
  readCustomCardAliases,
  saveCustomCardAlias,
} from '@/lib/client/card-download';
import { useI18n } from '@/lib/i18n';

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

export default function PrintableCards() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [startCard, setStartCard] = useState(1);
  const [endCard, setEndCard] = useState(40);
  const [includeGuide, setIncludeGuide] = useState(true);
  const [includeObservationSheet, setIncludeObservationSheet] = useState(true);
  const [customAliases, setCustomAliases] = useState({});
  const [dlMessage, setDlMessage] = useState('');

  useEffect(() => {
    setCustomAliases(readCustomCardAliases());
  }, []);

  const card01Name =
    customAliases['1'] !== undefined ? customAliases['1'] : 'Bikash Gurung';

  const handleCard01NameChange = (value) => {
    const next = saveCustomCardAlias(1, value);
    setCustomAliases(next);
  };

  const handleDownloadPng = async (num, alias) => {
    try {
      const filename = await downloadCardPng(num, alias);
      setDlMessage(
        isNe ? `डाउनलोड भयो: ${filename}` : `Downloaded ${filename} (ready for your phone).`
      );
    } catch (err) {
      setDlMessage(err?.message || 'Could not download card PNG.');
    }
  };

  const cardNumbers = useMemo(() => {
    const lo = Math.max(1, Math.min(40, Number(startCard) || 1));
    const hi = Math.max(lo, Math.min(40, Number(endCard) || 40));
    const list = [];
    for (let i = lo; i <= hi; i += 1) {
      list.push(i);
    }
    return list;
  }, [startCard, endCard]);

  // Group into pairs (2 cards per A4 page)
  const cardPages = useMemo(() => {
    const pages = [];
    for (let i = 0; i < cardNumbers.length; i += 2) {
      pages.push(cardNumbers.slice(i, i + 2));
    }
    return pages;
  }, [cardNumbers]);

  return (
    <div className="min-h-screen bg-[#F4F6FD] dark:bg-[#0D1235] text-[#161736] dark:text-[#F1F5F9]">
      <div className="no-print">
        <AppHeader activePortal="teacher" />
      </div>

      {/* Print Controls (hidden when printing) */}
      <div className="no-print max-w-5xl mx-auto px-4 py-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/teacher"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6941D9] dark:text-[#22D3EE] hover:underline mb-1"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {isNe ? 'शिक्षक कार्यक्षेत्रमा फर्कनुहोस्' : 'Back to Teacher Workspace'}
            </Link>
            <h1 className="text-2xl font-bold">
              {isNe
                ? 'ClassPulse प्रिन्ट योग्य ArUco कार्ड किट (०१–४०)'
                : 'ClassPulse Printable ArUco Card Kit (Cards 01–40)'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              {isNe
                ? 'OpenCV DICT_4X4_50 (IDs 0–39) — प्रति A4 पाना २ कार्ड, सेतो किनारा र काट्ने रेखा सहित।'
                : 'Verified OpenCV DICT_4X4_50 markers (IDs 0–39) — 2 cards per A4 page with white quiet margins and cut lines.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-lg bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-semibold shadow-sm"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            {isNe ? 'प्रिन्ट / PDF सेभ गर्नुहोस्' : 'Print / Save as PDF'}
          </button>
        </div>

        {/* Quick Mobile Demo Card 01 PNG Download */}
        <div className="rounded-xl border-2 border-[#6941D9]/35 dark:border-[#8B5CF6]/45 bg-white dark:bg-[#111638] p-4 space-y-3 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
                {isNe
                  ? 'मोबाइल डेमो — कार्ड ०१ PNG डाउनलोड (ID 00)'
                  : 'Quick Mobile Demo — Download Card 01 PNG (Phone)'}
              </h2>
              <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] mt-0.5">
                {isNe
                  ? 'फोनमा Auto-rotate बन्द राख्नुहोस् र स्क्रीन brightness ~५०% राखेर क्यामेरामा देखाउनुहोस्।'
                  : 'Lock phone auto-rotate and keep brightness ~50% when holding up to a webcam.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`${BASE_PATH}/cards/card-01-bikash.png`}
                download="card-01-bikash.png"
                className="min-h-[42px] px-3.5 rounded-lg border border-[#DCE1F7] dark:border-[#252E63] text-xs font-bold inline-flex items-center gap-1.5 text-[#161736] dark:text-white no-underline hover:border-[#6941D9]"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                {isNe ? 'सिधा PNG' : 'Direct PNG'}
              </a>
              <button
                type="button"
                onClick={() => handleDownloadPng(1, card01Name)}
                className="min-h-[42px] px-4 rounded-lg bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                {isNe ? 'कार्ड ०१ PNG डाउनलोड गर्नुहोस्' : 'Download Card 01 PNG (Phone)'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="card-01-name-input" className="text-xs font-bold text-[#59627A] dark:text-[#B8C1E0]">
              {isNe ? 'कार्ड ०१ विद्यार्थीको नाम:' : 'Card 01 student name:'}
            </label>
            <input
              id="card-01-name-input"
              type="text"
              value={card01Name}
              onChange={(e) => handleCard01NameChange(e.target.value)}
              placeholder="e.g. Bikash Gurung"
              className="h-[38px] min-w-[200px] rounded-lg border border-[#DCE1F7] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#0D1235] px-3 text-sm font-semibold text-[#161736] dark:text-white"
            />
            {dlMessage ? (
              <span role="status" className="text-xs font-bold text-emerald-700 dark:text-[#34D399]">
                {dlMessage}
              </span>
            ) : null}
          </div>
        </div>

        {/* Range & Section Controls */}
        <div className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 flex flex-wrap items-end gap-4">
          <div className="flex flex-wrap gap-2">
            {[
              { label: '1–12', from: 1, to: 12 },
              { label: '1–24', from: 1, to: 24 },
              { label: '1–40 (Full Kit)', from: 1, to: 40 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setStartCard(preset.from);
                  setEndCard(preset.to);
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold border ${
                  startCard === preset.from && endCard === preset.to
                    ? 'bg-[#0D1235] text-white border-[#6941D9]'
                    : 'border-[#DCE1F7] dark:border-[#252E63]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5">
              <span>{isNe ? 'सुरु:' : 'From:'}</span>
              <input
                type="number"
                min={1}
                max={40}
                value={startCard}
                onChange={(e) => setStartCard(Number(e.target.value) || 1)}
                className="w-16 min-h-[40px] rounded border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] px-2 text-center"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span>{isNe ? 'अन्त्य:' : 'To:'}</span>
              <input
                type="number"
                min={1}
                max={40}
                value={endCard}
                onChange={(e) => setEndCard(Number(e.target.value) || 40)}
                className="w-16 min-h-[40px] rounded border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] px-2 text-center"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={includeGuide}
              onChange={(e) => setIncludeGuide(e.target.checked)}
              className="h-4 w-4 accent-[#6941D9]"
            />
            <span>{isNe ? 'शिक्षक गाइड समावेश' : 'Include Teacher Guide'}</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={includeObservationSheet}
              onChange={(e) => setIncludeObservationSheet(e.target.checked)}
              className="h-4 w-4 accent-[#6941D9]"
            />
            <span>{isNe ? 'अवलोकन/गणना पाना समावेश' : 'Include Observation Sheet'}</span>
          </label>
        </div>
      </div>

      {/* Printable Pages Container */}
      <div className="max-w-4xl mx-auto px-4 pb-12 space-y-8 print:max-w-none print:px-0 print:pb-0 print:space-y-0">
        {/* Page 1: Teacher Guide */}
        {includeGuide && (
          <section className="bg-white text-black rounded-xl border border-slate-300 p-8 shadow-sm print:shadow-none print:border-0 print:rounded-none break-after-page">
            <h2 className="text-2xl font-bold border-b-2 border-black pb-2">
              Sikau Nepal (सिकाऔँ नेपाल) — ClassPulse Teacher Guide
            </h2>
            <div className="mt-4 space-y-4 text-sm leading-relaxed">
              <p>
                <strong>How rotating paper cards work:</strong> Each student holds one unique numbered
                card (Cards 01–40, OpenCV <code>DICT_4X4_50</code> IDs 0–39). Students rotate their
                card so their chosen answer letter (<strong>A</strong>, <strong>B</strong>,{' '}
                <strong>C</strong>, or <strong>D</strong>) points straight <strong>UP</strong>.
              </p>
              <div className="grid grid-cols-2 gap-4 border border-black p-4 rounded">
                <div>
                  <h3 className="font-bold mb-1">Printing & Handling Tips</h3>
                  <ul className="list-disc pl-5 space-y-1 text-xs">
                    <li>Print on matte white A4 paper (avoid glossy lamination to prevent glare).</li>
                    <li>Cut along the dashed center line — keep the white quiet margin intact!</li>
                    <li>Ask students to hold cards by the edges, not covering the black border.</li>
                    <li>Works completely offline once the class pack is prepared.</li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-bold mb-1">प्रिन्ट र प्रयोग निर्देशिका (नेपाली)</h3>
                  <ul className="list-disc pl-5 space-y-1 text-xs">
                    <li>सादा सेतो A4 कागजमा कालो-सेतो प्रिन्ट गर्नुहोस् (चम्किलो प्लास्टिक नलगाउनुहोस्)।</li>
                    <li>बीचको धर्कोमा काट्नुहोस् र सेतो किनारा नछोपी कार्ड समात्न भन्नुहोस्।</li>
                    <li>उत्तर A/B/C/D मध्ये रोजेको अक्षर माथि (UP) पारेर देखाउनुहोस्।</li>
                    <li>क्यामेरा उपलब्ध नहुँदा म्यानुअल प्रवेश वा कागज गणना प्रयोग गर्नुहोस्।</li>
                  </ul>
                </div>
              </div>
              <p className="text-xs text-neutral-700">
                <strong>Privacy Guarantee:</strong> ClassPulse scans decode markers on-device and
                discard video frames immediately. No classroom photos, video, or student faces are
                stored or uploaded.
              </p>
            </div>
          </section>
        )}

        {/* Page 2: Lesson Observation & Paper Tally Sheet */}
        {includeObservationSheet && (
          <section className="bg-white text-black rounded-xl border border-slate-300 p-8 shadow-sm print:shadow-none print:border-0 print:rounded-none break-after-page">
            <h2 className="text-xl font-bold border-b-2 border-black pb-2">
              Lesson Observation &amp; Offline Paper Tally Sheet / कक्षा अवलोकन र कागज गणना पाना
            </h2>
            <div className="grid grid-cols-3 gap-4 text-xs mt-4 mb-4">
              <div className="border-b border-black pb-1">Class / कक्षा: __________________</div>
              <div className="border-b border-black pb-1">Date / मिति: __________________</div>
              <div className="border-b border-black pb-1">Skill / सीप: __________________</div>
            </div>
            <table className="w-full border-collapse border border-black text-xs mb-6">
              <thead>
                <tr className="bg-neutral-100">
                  <th className="border border-black p-2 text-left">Question / प्रश्न</th>
                  <th className="border border-black p-2">A</th>
                  <th className="border border-black p-2">B</th>
                  <th className="border border-black p-2">C</th>
                  <th className="border border-black p-2">D</th>
                  <th className="border border-black p-2">Missing / अनुपस्थित</th>
                  <th className="border border-black p-2 text-left">Top Confirmed Cause / मुख्य त्रुटि</th>
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3, 4].map((row) => (
                  <tr key={row}>
                    <td className="border border-black p-3 font-semibold">Q{row}</td>
                    <td className="border border-black p-3" />
                    <td className="border border-black p-3" />
                    <td className="border border-black p-3" />
                    <td className="border border-black p-3" />
                    <td className="border border-black p-3" />
                    <td className="border border-black p-3" />
                  </tr>
                ))}
              </tbody>
            </table>
            <h3 className="font-bold text-sm mb-2">
              Peer Practice &amp; Independent Retest Notes / सिकाऔँ साथी र पुनः परीक्षण टिपोट
            </h3>
            <div className="border border-black h-40 rounded p-3 text-xs text-neutral-600">
              Record confirmed peer pairs, teacher-led group learners, independent retest outcomes,
              and next-week review dates here if running fully paper-based.
            </div>
          </section>
        )}

        {/* ArUco Cards: 2 per A4 page */}
        {cardPages.map((pair, pageIdx) => (
          <section
            key={`page-${pageIdx}`}
            className="bg-white text-black rounded-xl border border-slate-300 p-6 shadow-sm print:shadow-none print:border-0 print:rounded-none print:p-4 break-after-page flex flex-col justify-between gap-4"
            style={{ minHeight: '260mm' }}
          >
            {pair.map((cardNum, slotIdx) => {
              const alias = customAliases[String(cardNum)] || '';
              const svgMarkup = renderCardSvg(cardNum, alias ? { studentAlias: alias } : {});
              return (
                <div key={cardNum} className="flex-1 flex flex-col items-center justify-center">
                  <div
                    className="w-full max-w-[140mm] mx-auto bg-white flex items-center justify-center"
                    dangerouslySetInnerHTML={{ __html: svgMarkup }}
                  />
                  <div className="no-print mt-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPng(cardNum, alias || (cardNum === 1 ? 'Bikash Gurung' : ''))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      {isNe ? `कार्ड ${String(cardNum).padStart(2, '0')} PNG` : `Download PNG`}
                    </button>
                  </div>
                  {slotIdx === 0 && pair.length === 2 && (
                    <div className="w-full border-t-2 border-dashed border-neutral-400 my-4 relative text-center">
                      <span className="bg-white px-2 text-[10px] text-neutral-500 uppercase tracking-widest relative -top-2">
                        ✂ Cut along dashed line / यहाँबाट काट्नुहोस्
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}
