'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Info, Save, Table2 } from 'lucide-react';
import { computeParetoAnalysis } from '@/lib/domain/pareto';
import { useI18n } from '@/lib/i18n';

const CAUSE_CATALOG = [
  {
    code: 'equivalent_fractions',
    labelEn: 'Equivalent fractions (e.g. 1/2 = 2/4)',
    labelNe: 'समतुल्य भिन्न (जस्तै १/२ = २/४)',
  },
  {
    code: 'adding_denominators',
    labelEn: 'Adding denominators straight across',
    labelNe: 'हरहरू सिधै जोड्ने त्रुटि',
  },
  {
    code: 'reading_question',
    labelEn: 'Reading or misinterpreting the question',
    labelNe: 'प्रश्न पढ्ने वा बुझ्ने त्रुटि',
  },
  {
    code: 'calculation_slip',
    labelEn: 'Arithmetic / calculation slip',
    labelNe: 'गणना त्रुटि',
  },
];

export default function ParetoPanel({
  session,
  question,
  students = [],
  responses = [],
  confirmedCauses = [],
  onConfirmCauses,
  onNextStep,
}) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [showTableOnly, setShowTableOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const questionResponses = useMemo(() => {
    if (!question) return [];
    return responses.filter((r) => (r.questionId || r.question_id) === question.id);
  }, [responses, question]);

  const answerKey = question?.answerKey || question?.answer_key || null;

  const wrongResponses = useMemo(() => {
    if (!answerKey) return [];
    return questionResponses.filter(
      (r) => !r.isMissing && !r.is_missing && r.choice && r.choice !== answerKey
    );
  }, [questionResponses, answerKey]);

  const studentMap = useMemo(() => {
    const m = new Map();
    for (const s of students) m.set(s.enrolmentId || s.id, s);
    return m;
  }, [students]);

  const [draftCauses, setDraftCauses] = useState({});

  const questionId = question?.id || null;

  useEffect(() => {
    const map = {};
    for (const c of confirmedCauses) {
      if (!questionId || (c.questionId || c.question_id) === questionId) {
        const enrolId = c.enrolmentId || c.enrolment_id;
        map[enrolId] = {
          causeCode: c.causeCode || c.cause_code,
          notes: c.notes || '',
        };
      }
    }
    setDraftCauses(map);
  }, [confirmedCauses, questionId]);

  const activeCauseList = useMemo(() => {
    return wrongResponses
      .map((r) => {
        const enrolId = r.enrolmentId || r.enrolment_id;
        const picked = draftCauses[enrolId];
        if (!picked || !picked.causeCode) return null;
        const catalog = CAUSE_CATALOG.find((c) => c.code === picked.causeCode);
        return {
          enrolmentId: enrolId,
          causeCode: picked.causeCode,
          causeLabelEn: catalog?.labelEn || picked.causeCode,
          causeLabelNe: catalog?.labelNe || picked.causeCode,
          notes: picked.notes || '',
        };
      })
      .filter(Boolean);
  }, [wrongResponses, draftCauses]);

  const analysis = useMemo(() => {
    return computeParetoAnalysis({
      totalRoster: students.length,
      responses: questionResponses,
      confirmedCauses: activeCauseList,
      answerKey,
    });
  }, [students.length, questionResponses, activeCauseList, answerKey]);

  const items = analysis?.items || analysis?.causes || [];
  const vitalFewCodes = new Set(
    (analysis?.vitalSet || items.filter((it) => it.inVitalSet || it.inVitalFew)).map(
      (it) => it.code || it.causeCode
    )
  );
  const confirmedDenominator = analysis?.classifiedErrorCount || activeCauseList.length;
  const unconfirmedWrong =
    analysis?.unclassifiedErrorCount ??
    Math.max(0, (analysis?.wrongCount || 0) - activeCauseList.length);
  const vitalCoverage = analysis?.vitalSetCoverage ?? 0;

  const handleSaveCauses = async () => {
    if (!question || !onConfirmCauses) return;
    setSaving(true);
    setStatusMsg('');
    try {
      await onConfirmCauses(question.id, activeCauseList);
      setStatusMsg(
        isNe
          ? 'पुष्टि गरिएका प्राथमिक त्रुटि कारणहरू सुरक्षित गरियो।'
          : 'Confirmed primary error causes saved and Pareto chart updated.'
      );
    } catch (err) {
      setStatusMsg(err?.message || 'Could not save confirmed causes.');
    } finally {
      setSaving(false);
    }
  };

  if (!question) {
    return (
      <div className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-6 text-center text-sm text-slate-600 dark:text-slate-300">
        {isNe
          ? 'त्रुटि विश्लेषणको लागि पहिले ClassPulse प्रश्न छान्नुहोस्।'
          : 'Select a ClassPulse Knowledge Check question first to diagnose errors.'}
      </div>
    );
  }

  const maxCount = Math.max(1, ...items.map((it) => Number(it.count || 0)));
  const chartW = 560;
  const chartH = 240;
  const padL = 44;
  const padR = 44;
  const padT = 24;
  const padB = 56;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const y80 = padT + plotH * 0.2;

  return (
    <section className="space-y-4" aria-label={isNe ? 'Pareto त्रुटि विश्लेषण' : 'Pareto Error Diagnosis'}>
      {/* Coverage KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isNe ? 'उत्तर सहभागिता' : 'Response Coverage'}
          </p>
          <p className="text-xl font-bold text-[#161736] dark:text-white mt-0.5">
            {analysis.answeredCount ?? 0} / {analysis.totalRoster ?? students.length}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {analysis.missingCount ?? 0} {isNe ? 'छुटेका / अज्ञात' : 'missing / unknown'}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5">
          <p className="text-xs text-emerald-700 dark:text-emerald-300">{isNe ? 'सही उत्तर' : 'Correct'}</p>
          <p className="text-xl font-bold text-emerald-800 dark:text-emerald-200 mt-0.5">
            {analysis.correctCount ?? 0} / {analysis.answeredCount ?? 0}
          </p>
          <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
            {analysis.answeredCount > 0
              ? `${Math.round(((analysis.correctCount || 0) / analysis.answeredCount) * 100)}%`
              : '0%'}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-3.5">
          <p className="text-xs text-amber-800 dark:text-amber-300">{isNe ? 'गलत उत्तर' : 'Wrong'}</p>
          <p className="text-xl font-bold text-amber-900 dark:text-amber-200 mt-0.5">
            {analysis.wrongCount ?? 0} / {analysis.answeredCount ?? 0}
          </p>
          <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
            {unconfirmedWrong} {isNe ? 'अपुष्ट' : 'unconfirmed'}
          </p>
        </div>
        <div className="rounded-xl border border-[#6941D9]/40 bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 p-3.5">
          <p className="text-xs text-[#6941D9] dark:text-[#22D3EE]">
            {isNe ? 'मुख्य कारणहरू (≥८०%)' : 'Vital Few (≥80%)'}
          </p>
          <p className="text-xl font-bold text-[#161736] dark:text-white mt-0.5">
            {vitalFewCodes.size} {isNe ? 'कारण' : vitalFewCodes.size === 1 ? 'cause' : 'causes'}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {vitalCoverage}% {isNe ? 'पुष्ट त्रुटिको' : 'of confirmed errors'}
          </p>
        </div>
      </div>

      {/* Zero-error empty state OR Pareto Chart + Accessible Table */}
      <div className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#161736] dark:text-white flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              {isNe ? '२. Pareto त्रुटि कारण चार्ट' : '2. Confirmed Error Causes (Pareto Analysis)'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {isNe
                ? 'यसले सबैभन्दा धेरै दोहोरिएका त्रुटि कारणहरू देखाउँछ (सिकाइ सुधारको ग्यारेन्टी दाबी गर्दैन)। अनुपस्थित/अपुष्ट संख्या अलग देखाइन्छ।'
                : 'Highlights the smallest set of confirmed causes covering ≥80% of confirmed errors (never claims 80% learning improvement). Missing and unconfirmed counts stay separate.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTableOnly((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-[#DCE1F7] dark:border-[#252E63] text-xs font-medium"
          >
            <Table2 className="h-4 w-4" aria-hidden="true" />
            {showTableOnly
              ? isNe
                ? 'चार्ट + तालिका देखाउनुहोस्'
                : 'Show Chart + Table'
              : isNe
                ? 'तालिका मात्र देखाउनुहोस्'
                : 'Table View Only'}
          </button>
        </div>

        {(analysis.wrongCount || 0) === 0 ? (
          <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-5 text-center space-y-1">
            <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
              {isNe
                ? 'कुनै गलत उत्तर छैन! सबै उत्तर दिने विद्यार्थीले सही उत्तर दिएका छन्।'
                : 'Zero wrong responses for this check!'}
            </p>
            <p className="text-xs text-emerald-800 dark:text-emerald-300">
              {analysis.missingCount > 0
                ? isNe
                  ? `${analysis.missingCount} अनुपस्थित विद्यार्थीसँग अर्को चरणमा जाँच गर्नुहोस्।`
                  : `Check in with the ${analysis.missingCount} missing learner(s) in the next step.`
                : isNe
                  ? 'अर्को सीप वा पासपोर्ट समीक्षामा अघि बढ्न सक्नुहुन्छ।'
                  : 'You can proceed directly to Passport Review or an extension check.'}
            </p>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-lg border border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#18204D] p-4 text-sm text-slate-700 dark:text-slate-200 flex items-center gap-2">
            <Info className="h-5 w-5 text-[#6941D9] shrink-0" aria-hidden="true" />
            <span>
              {isNe
                ? 'तलका गलत उत्तरहरूको प्राथमिक त्रुटि कारण पुष्टि गर्नुहोस् ताकि Pareto चार्ट बनोस्।'
                : 'Confirm primary error causes for the wrong responses below to generate the Pareto chart.'}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {!showTableOnly && (
              <div className="rounded-lg border border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#0D1235] p-3 overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  role="img"
                  aria-label={
                    isNe
                      ? 'पुष्टि गरिएका त्रुटि कारणहरूको Pareto चार्ट'
                      : 'Pareto bar and cumulative percentage chart of confirmed error causes'
                  }
                  className="w-full h-auto min-w-[300px]"
                >
                  {/* 80% threshold line */}
                  <line
                    x1={padL}
                    y1={y80}
                    x2={chartW - padR}
                    y2={y80}
                    stroke="#FBBF24"
                    strokeDasharray="6 4"
                    strokeWidth="2"
                  />
                  <text x={chartW - padR + 4} y={y80 + 4} fontSize="10" fill="#D97706" fontWeight="600">
                    80%
                  </text>

                  {/* Axes */}
                  <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="currentColor" strokeOpacity="0.3" />
                  <line x1={padL} y1={padT + plotH} x2={chartW - padR} y2={padT + plotH} stroke="currentColor" strokeOpacity="0.3" />

                  {/* Bars */}
                  {items.map((item, idx) => {
                    const code = item.causeCode || item.code;
                    const count = Number(item.count || 0);
                    const slotW = plotW / items.length;
                    const barW = Math.min(72, slotW * 0.56);
                    const x = padL + idx * slotW + (slotW - barW) / 2;
                    const barH = (count / maxCount) * plotH;
                    const y = padT + plotH - barH;
                    const isVital = vitalFewCodes.has(code);
                    const label = isNe
                      ? item.causeLabelNe || item.labelNe || item.causeLabelEn || code
                      : item.causeLabelEn || item.labelEn || code;
                    const shortLabel = label.length > 20 ? `${label.slice(0, 18)}…` : label;
                    return (
                      <g key={code}>
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barH}
                          rx="4"
                          fill={isVital ? '#6941D9' : '#64748B'}
                        />
                        <text
                          x={x + barW / 2}
                          y={y - 5}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="currentColor"
                        >
                          {count}/{confirmedDenominator}
                        </text>
                        <text
                          x={x + barW / 2}
                          y={padT + plotH + 16}
                          textAnchor="middle"
                          fontSize="10"
                          fill="currentColor"
                        >
                          {shortLabel}
                        </text>
                        <text
                          x={x + barW / 2}
                          y={padT + plotH + 30}
                          textAnchor="middle"
                          fontSize="9"
                          fill={isVital ? '#6941D9' : '#64748B'}
                          fontWeight="600"
                        >
                          {isVital ? (isNe ? 'मुख्य (≥८०%)' : 'Priority') : ''}
                        </text>
                      </g>
                    );
                  })}

                  {/* Cumulative % polyline */}
                  {items.length > 0 && (
                    <>
                      <polyline
                        fill="none"
                        stroke="#FBBF24"
                        strokeWidth="2.5"
                        points={items
                          .map((item, idx) => {
                            const slotW = plotW / items.length;
                            const cx = padL + idx * slotW + slotW / 2;
                            const cum = Number(item.cumulativePercentage ?? item.cumulativePercent ?? 0);
                            const cy = padT + plotH - (cum / 100) * plotH;
                            return `${cx},${cy}`;
                          })
                          .join(' ')}
                      />
                      {items.map((item, idx) => {
                        const slotW = plotW / items.length;
                        const cx = padL + idx * slotW + slotW / 2;
                        const cum = Number(item.cumulativePercentage ?? item.cumulativePercent ?? 0);
                        const cy = padT + plotH - (cum / 100) * plotH;
                        return (
                          <g key={`pt-${idx}`}>
                            <circle cx={cx} cy={cy} r="4.5" fill="#FBBF24" stroke="#161736" strokeWidth="1.5" />
                            <text
                              x={cx}
                              y={Math.max(14, cy - 8)}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill="#B45309"
                            >
                              {cum}%
                            </text>
                          </g>
                        );
                      })}
                    </>
                  )}
                </svg>
              </div>
            )}

            {/* Accessible HTML table alternative */}
            <div className={showTableOnly ? 'lg:col-span-2 overflow-x-auto' : 'overflow-x-auto'}>
              <table className="w-full text-left text-xs sm:text-sm border border-[#E0E5F6] dark:border-[#252E63] rounded-lg overflow-hidden">
                <caption className="sr-only">
                  {isNe ? 'पुष्टि गरिएका त्रुटि कारण तालिका' : 'Confirmed Error Causes Pareto Table'}
                </caption>
                <thead className="bg-slate-100 dark:bg-[#18204D]">
                  <tr>
                    <th className="p-2.5">{isNe ? 'त्रुटि कारण' : 'Confirmed Cause'}</th>
                    <th className="p-2.5">{isNe ? 'संख्या' : 'Count'}</th>
                    <th className="p-2.5">{isNe ? 'हिस्सा' : 'Share'}</th>
                    <th className="p-2.5">{isNe ? 'संचित %' : 'Cumulative'}</th>
                    <th className="p-2.5">{isNe ? 'समूह' : 'Focus'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0E5F6] dark:divide-[#252E63]">
                  {items.map((item) => {
                    const code = item.causeCode || item.code;
                    const isVital = vitalFewCodes.has(code);
                    return (
                      <tr key={code}>
                        <td className="p-2.5 font-medium text-[#161736] dark:text-white">
                          {isNe
                            ? item.causeLabelNe || item.labelNe || item.causeLabelEn || code
                            : item.causeLabelEn || item.labelEn || code}
                        </td>
                        <td className="p-2.5">
                          {item.count}/{confirmedDenominator}
                        </td>
                        <td className="p-2.5">{item.percentage ?? item.sharePercent ?? 0}%</td>
                        <td className="p-2.5 font-semibold">
                          {item.cumulativePercentage ?? item.cumulativePercent ?? 0}%
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              isVital
                                ? 'bg-[#6941D9]/12 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#22D3EE]'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {isVital ? (isNe ? 'प्राथमिक (≥८०%)' : 'Top Priority') : isNe ? 'अन्य' : 'Secondary'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-[#F4F6FD] dark:bg-[#0D1235] text-slate-600 dark:text-slate-300">
                    <td className="p-2.5" colSpan={5}>
                      {isNe
                        ? `अलग राखिएको: ${analysis.missingCount ?? 0} अनुपस्थित/अज्ञात, ${unconfirmedWrong} अपुष्ट गलत उत्तर।`
                        : `Shown separately: ${analysis.missingCount ?? 0} missing/unknown response(s), ${unconfirmedWrong} unconfirmed wrong response(s).`}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Confirm primary error cause per wrong response */}
      {wrongResponses.length > 0 && (
        <div className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-[#161736] dark:text-white">
                {isNe
                  ? 'गलत उत्तरहरूको प्राथमिक कारण पुष्टि गर्नुहोस्'
                  : 'Confirm Primary Error Cause per Wrong Response'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isNe
                  ? 'शिक्षकले छोटो अनुगमन प्रश्न वा विद्यार्थीको काम हेरेपछि कारण पुष्टि गर्नुहोस्।'
                  : 'Confirm after a quick follow-up prompt or checking learner work.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveCauses}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-medium"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {saving
                  ? isNe
                    ? 'सुरक्षित हुँदै...'
                    : 'Saving...'
                  : isNe
                    ? 'कारणहरू सुरक्षित गर्नुहोस्'
                    : 'Save Confirmed Causes'}
              </button>
              {onNextStep && (
                <button
                  type="button"
                  onClick={onNextStep}
                  className="min-h-[44px] px-4 rounded-lg bg-[#0D1235] hover:bg-[#1b415f] text-white text-sm font-semibold"
                >
                  {isNe ? 'अर्को: सिकाऔँ साथी सहयोग →' : 'Next: Support (Sikau Sathi) →'}
                </button>
              )}
            </div>
          </div>

          {statusMsg && (
            <p role="status" className="text-xs sm:text-sm text-[#6941D9] dark:text-[#22D3EE] font-medium">
              {statusMsg}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {wrongResponses.map((r) => {
              const enrolId = r.enrolmentId || r.enrolment_id;
              const student = studentMap.get(enrolId);
              const current = draftCauses[enrolId] || { causeCode: '', notes: '' };
              return (
                <div
                  key={enrolId}
                  className="rounded-lg border border-[#E0E5F6] dark:border-[#252E63] p-3 bg-[#F4F6FD] dark:bg-[#18204D] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#161736] dark:text-white">
                      {student?.fullName || student?.localAlias || enrolId}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-xs font-bold">
                      {isNe ? 'छानिएको:' : 'Chose:'} {r.choice}
                    </span>
                  </div>
                  <select
                    aria-label={`Primary error cause for ${student?.fullName || enrolId}`}
                    value={current.causeCode}
                    onChange={(e) =>
                      setDraftCauses((prev) => ({
                        ...prev,
                        [enrolId]: { ...current, causeCode: e.target.value },
                      }))
                    }
                    className="w-full min-h-[44px] rounded-lg border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] px-2.5 text-xs sm:text-sm"
                  >
                    <option value="">{isNe ? '— कारण छान्नुहोस् (अपुष्ट) —' : '— Select confirmed cause (unconfirmed) —'}</option>
                    {CAUSE_CATALOG.map((c) => (
                      <option key={c.code} value={c.code}>
                        {isNe ? c.labelNe : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
