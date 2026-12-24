'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  FileText,
  History,
  Printer,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';

const STATUS_OPTIONS = [
  { value: 'not_checked', en: 'Not checked', ne: 'जाँच नभएको' },
  { value: 'practising', en: 'Practising', ne: 'अभ्यास गर्दै' },
  { value: 'demonstrated', en: 'Demonstrated', ne: 'प्रदर्शन गरिएको' },
];

export default function PassportReviewPanel({
  classInfo,
  students = [],
  skills = [],
  skillReviews = [],
  termResults = [],
  onSaveReview,
}) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const defaultLearner = useMemo(() => {
    const asha = students.find((s) =>
      String(s.fullName || '').toLowerCase().includes('asha')
    );
    return asha || students[0] || null;
  }, [students]);

  const [selectedLearnerId, setSelectedLearnerId] = useState(
    defaultLearner?.learnerId || defaultLearner?.learner_id || ''
  );
  const [selectedSkillId, setSelectedSkillId] = useState(skills[0]?.id || '');
  const [status, setStatus] = useState('practising');
  const [reviewDate, setReviewDate] = useState(new Date().toISOString().slice(0, 10));
  const [strengthNote, setStrengthNote] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [nextActivity, setNextActivity] = useState('');
  const [nextReviewDate, setNextReviewDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState('');

  useEffect(() => {
    if (!selectedLearnerId && defaultLearner) {
      setSelectedLearnerId(defaultLearner.learnerId || defaultLearner.learner_id || '');
    }
  }, [defaultLearner, selectedLearnerId]);

  useEffect(() => {
    if (!selectedSkillId && skills[0]?.id) {
      setSelectedSkillId(skills[0].id);
    }
  }, [skills, selectedSkillId]);

  const learner = useMemo(
    () =>
      students.find(
        (s) => (s.learnerId || s.learner_id) === selectedLearnerId
      ) || defaultLearner,
    [students, selectedLearnerId, defaultLearner]
  );

  const learnerReviews = useMemo(() => {
    if (!learner) return [];
    const lId = learner.learnerId || learner.learner_id;
    return skillReviews.filter((r) => (r.learnerId || r.learner_id) === lId);
  }, [skillReviews, learner]);

  const learnerTermResults = useMemo(() => {
    if (!learner) return [];
    const lId = learner.learnerId || learner.learner_id;
    return termResults.filter((r) => (r.learnerId || r.learner_id) === lId);
  }, [termResults, learner]);

  const existingReview = useMemo(
    () =>
      learnerReviews.find(
        (r) => (r.skillId || r.skill_id) === selectedSkillId
      ) || null,
    [learnerReviews, selectedSkillId]
  );

  useEffect(() => {
    if (existingReview) {
      setStatus(existingReview.status || 'practising');
      setStrengthNote(
        (isNe ? existingReview.strengthNe : existingReview.strengthEn) ||
          existingReview.strengthEn ||
          existingReview.strengthNote ||
          existingReview.strength_note ||
          ''
      );
      setEvidenceSummary(
        (isNe ? existingReview.evidenceNe : existingReview.evidenceEn) ||
          existingReview.evidenceEn ||
          existingReview.evidenceSummary ||
          existingReview.evidence_summary ||
          ''
      );
      setNextActivity(
        (isNe ? existingReview.nextStepNe : existingReview.nextStepEn) ||
          existingReview.nextStepEn ||
          existingReview.nextActivity ||
          existingReview.next_activity ||
          ''
      );
      setNextReviewDate(
        existingReview.nextCheckDate ||
          existingReview.nextReviewDate ||
          existingReview.next_review_date ||
          new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
      );
    } else {
      setStatus('practising');
      setStrengthNote(
        isNe
          ? 'कागजको पट्टी पट्याएर समतुल्य भिन्न स्पष्ट रूपमा देखाउन सक्छिन्।'
          : 'Can fold paper strips clearly to verify equivalent fractions.'
      );
      setEvidenceSummary(
        isNe
          ? 'सिकाऔँ साथी अभ्यासपछि स्वतन्त्र पुनः परीक्षण (1/2 + 1/6 = 4/6) सही गरियो।'
          : 'Solved independent equivalent retest (1/2 + 1/6 = 4/6) after peer paper-strip practice.'
      );
      setNextActivity(
        isNe
          ? 'अर्को हप्ताको समीक्षा: 1/2 + 1/8 = 5/8 बिना पट्टी हल गर्ने अभ्यास।'
          : 'Next week check: solve 1/2 + 1/8 = 5/8 independently.'
      );
    }
  }, [existingReview, selectedLearnerId, selectedSkillId, isNe]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!learner || !selectedSkillId || !onSaveReview) return;
    setSaving(true);
    setSavedBanner('');
    try {
      await onSaveReview({
        id: existingReview?.id,
        learnerId: learner.learnerId || learner.learner_id,
        enrolmentId: learner.enrolmentId || learner.id,
        classId: classInfo?.id,
        skillId: selectedSkillId,
        status,
        reviewDate,
        strengthNote: strengthNote.trim(),
        evidenceSummary: evidenceSummary.trim(),
        nextActivity: nextActivity.trim(),
        nextReviewDate,
      });
      setSavedBanner(
        isNe
          ? 'शिक्षक-अनुमोदित सीप समीक्षा सुरक्षित गरियो। यसले आधिकारिक आवधिक परीक्षाको अंक परिवर्तन गर्दैन।'
          : 'Teacher-approved Skill Review saved with revision history. Official school term marks remain unchanged.'
      );
    } catch (err) {
      setSavedBanner(err?.message || 'Could not save Skill Review.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4" aria-label={isNe ? 'शिक्षा पासपोर्ट समीक्षा' : 'Shiksha Passport Review'}>
      {/* Clear boundary banner */}
      <div className="rounded-xl border border-[#006E64]/40 bg-[#006E64]/10 dark:bg-[#2AB3A6]/15 p-3.5 text-xs sm:text-sm text-[#122F46] dark:text-[#F1F5F9] flex items-start gap-2.5">
        <ShieldCheck className="h-5 w-5 shrink-0 text-[#006E64] dark:text-[#2AB3A6] mt-0.5" aria-hidden="true" />
        <p>
          <strong>{isNe ? 'आधिकारिक अंक सुरक्षा:' : 'Grade Separation Guarantee:'}</strong>{' '}
          {isNe
            ? 'कक्षाको सीप समीक्षाले कहिल्यै पनि विद्यालयको आधिकारिक आवधिक अंक स्वतः परिवर्तन गर्दैन।'
            : 'Classroom skill reviews never automatically change official school term grades.'}
        </p>
      </div>

      {/* Learner picker & print links */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs sm:text-sm font-semibold text-[#122F46] dark:text-white">
            {isNe ? 'विद्यार्थी छान्नुहोस्:' : 'Assigned Learner:'}
          </label>
          <select
            value={selectedLearnerId}
            onChange={(e) => setSelectedLearnerId(e.target.value)}
            className="min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm font-medium"
          >
            {students.map((s) => (
              <option key={s.learnerId || s.learner_id || s.id} value={s.learnerId || s.learner_id || s.id}>
                {s.fullName} ({s.learnerRef || s.learner_ref || s.rollNumber || 'Pupil'})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/print/cards"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-medium hover:border-[#006E64]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            {isNe ? 'कार्ड प्रिन्ट (०१–४०)' : 'Print Cards (01–40)'}
          </Link>
          {learner && (
            <Link
              href={`/print/passport/${learner.learnerId || learner.learner_id}`}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-[#006E64] text-[#006E64] dark:text-[#2AB3A6] text-xs sm:text-sm font-medium hover:bg-[#006E64]/10"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {isNe ? 'पासपोर्ट प्रिन्ट' : 'Printable Passport'}
            </Link>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-[#122F46] text-white text-xs sm:text-sm font-medium hover:bg-[#1a4160]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            {isNe ? 'अफलाइन कार्यपत्र प्रिन्ट' : 'Print Worksheet'}
          </button>
        </div>
      </div>

      {/* Main 2-column grid: Teacher-approved SkillReview form + Passport preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-3"
        >
          <h2 className="text-base font-semibold text-[#122F46] dark:text-white flex items-center gap-2">
            <Award className="h-5 w-5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
            {isNe ? '४. शिक्षक-अनुमोदित सीप समीक्षा' : '4. Save Teacher-Approved Skill Review'}
          </h2>

          {savedBanner && (
            <div
              role="status"
              className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-2.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200"
            >
              {savedBanner}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'सीप' : 'Skill'}
              </label>
              <select
                value={selectedSkillId}
                onChange={(e) => setSelectedSkillId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-sm"
              >
                {skills.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {isNe ? sk.titleNe || sk.title_ne || sk.titleEn : sk.titleEn || sk.title_en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'सीप स्थिति' : 'Skill Status'}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-sm"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isNe ? opt.ne : opt.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'समीक्षा मिति' : 'Review Date'}
              </label>
              <input
                type="date"
                value={reviewDate}
                onChange={(e) => setReviewDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'अर्को समीक्षा मिति' : 'Next Review Date'}
              </label>
              <input
                type="date"
                value={nextReviewDate}
                onChange={(e) => setNextReviewDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              {isNe ? 'सबैभन्दा राम्रो पक्ष (Strength)' : 'Observed Strength'}
            </label>
            <input
              type="text"
              value={strengthNote}
              onChange={(e) => setStrengthNote(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              {isNe ? 'प्रमाण सारांश (Evidence)' : 'Evidence Summary'}
            </label>
            <textarea
              rows={2}
              value={evidenceSummary}
              onChange={(e) => setEvidenceSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] p-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
              {isNe ? 'अर्को अभ्यास / चरण (Next Activity)' : 'Next Activity / Follow-Up'}
            </label>
            <input
              type="text"
              value={nextActivity}
              onChange={(e) => setNextActivity(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !learner}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-sm font-semibold disabled:opacity-50"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving
              ? isNe
                ? 'सुरक्षित हुँदै...'
                : 'Saving Review...'
              : isNe
                ? 'पासपोर्ट समीक्षा सुरक्षित गर्नुहोस्'
                : 'Save Teacher-Approved Review'}
          </button>
        </form>

        {/* Passport preview + Revision History */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-4">
          <div className="border-b border-slate-200 dark:border-slate-700 pb-3">
            <p className="text-xs uppercase tracking-wider text-[#006E64] dark:text-[#2AB3A6] font-semibold">
              {isNe ? 'शिक्षा पासपोर्ट पूर्वावलोकन' : 'Shiksha Passport Preview'}
            </p>
            <h3 className="text-lg font-bold text-[#122F46] dark:text-white mt-0.5">
              {learner?.fullName || '—'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Ref: <span className="font-mono">{learner?.learnerRef || learner?.learner_ref || '—'}</span> •{' '}
              {classInfo?.name || 'Class'}
            </p>
          </div>

          {/* Saved Skill Reviews + Revisions */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              {isNe ? 'अनुमोदित सीप समीक्षा र इतिहास' : 'Approved Skill Reviews & Revision History'}
            </h4>
            {learnerReviews.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isNe ? 'अहिलेसम्म कुनै सीप समीक्षा सुरक्षित भएको छैन।' : 'No saved skill reviews yet for this learner.'}
              </p>
            ) : (
              learnerReviews.map((rev) => {
                const sk = skills.find((s) => s.id === (rev.skillId || rev.skill_id));
                const revisions = Array.isArray(rev.revisionsJson || rev.revisions || rev.revisions_json)
                  ? rev.revisionsJson || rev.revisions || rev.revisions_json
                  : [];
                const strengthText =
                  (isNe ? rev.strengthNe : rev.strengthEn) || rev.strengthEn || rev.strengthNote || rev.strength_note;
                const evidenceText =
                  (isNe ? rev.evidenceNe : rev.evidenceEn) || rev.evidenceEn || rev.evidenceSummary || rev.evidence_summary;
                const nextStepText =
                  (isNe ? rev.nextStepNe : rev.nextStepEn) || rev.nextStepEn || rev.nextActivity || rev.next_activity;
                const revDateText = rev.reviewDate || rev.review_date || (rev.updatedAt ? String(rev.updatedAt).slice(0, 10) : '—');
                const nextDateText = rev.nextCheckDate || rev.nextReviewDate || rev.next_review_date || '—';
                return (
                  <div
                    key={rev.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 bg-slate-50 dark:bg-[#183044] space-y-1.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#122F46] dark:text-white">
                        {isNe ? sk?.titleNe || sk?.titleEn || rev.skillId : sk?.titleEn || rev.skillId}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          rev.status === 'demonstrated'
                            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200'
                            : rev.status === 'practising'
                              ? 'bg-[#FFB460]/35 text-[#122F46] dark:text-[#FFC47A]'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {rev.status}
                      </span>
                    </div>
                    {strengthText && (
                      <p>
                        <strong>{isNe ? 'सबैभन्दा राम्रो:' : 'Strength:'}</strong> {strengthText}
                      </p>
                    )}
                    {evidenceText && (
                      <p>
                        <strong>{isNe ? 'प्रमाण:' : 'Evidence:'}</strong> {evidenceText}
                      </p>
                    )}
                    {nextStepText && (
                      <p>
                        <strong>{isNe ? 'अर्को अभ्यास:' : 'Next step:'}</strong> {nextStepText}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isNe ? 'समीक्षा मिति:' : 'Reviewed:'} {revDateText} •{' '}
                      {isNe ? 'अर्को समीक्षा:' : 'Next review:'} {nextDateText} •{' '}
                      v{rev.revision || revisions.length || 1}
                    </p>
                    {revisions.length > 0 && (
                      <details className="pt-1">
                        <summary className="cursor-pointer text-[11px] font-medium text-[#006E64] dark:text-[#2AB3A6]">
                          {isNe
                            ? `संशोधन इतिहास हेर्नुहोस् (${revisions.length})`
                            : `View revision history (${revisions.length})`}
                        </summary>
                        <ul className="mt-1 space-y-1 pl-3 border-l-2 border-slate-300 dark:border-slate-600 text-[11px] text-slate-600 dark:text-slate-300">
                          {revisions.map((item, idx) => (
                            <li key={idx}>
                              v{item.revision || idx + 1} ({item.at || item.updatedAt || item.date || 'saved'}): {item.status} —{' '}
                              {item.nextStepEn || item.nextActivity || item.evidenceSummary || 'updated'}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Official Term Results (read-only context) */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {isNe ? 'आधिकारिक विद्यालय आवधिक नतिजा (पढ्न मात्र)' : 'Official School Term Results (Read-Only)'}
            </h4>
            {learnerTermResults.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isNe ? 'आवधिक नतिजा दर्ता भएको छैन।' : 'No official term results recorded yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                      <th className="py-1.5 pr-2">{isNe ? 'अवधि' : 'Term'}</th>
                      <th className="py-1.5 pr-2">{isNe ? 'विषय' : 'Subject'}</th>
                      <th className="py-1.5 pr-2">{isNe ? 'अंक' : 'Marks'}</th>
                      <th className="py-1.5">{isNe ? 'स्रोत' : 'Source'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {learnerTermResults.map((res) => (
                      <tr key={res.id}>
                        <td className="py-1.5 pr-2">{res.termName || res.term_name}</td>
                        <td className="py-1.5 pr-2 font-medium">{res.subjectName || res.subject_name}</td>
                        <td className="py-1.5 pr-2">
                          {res.marksObtained ?? res.marks}/{res.maxMarks || res.max_marks || 100}
                        </td>
                        <td className="py-1.5 text-[11px] text-slate-500">
                          {isNe ? 'विद्यालय आवधिक नतिजा' : 'School Term Result'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
