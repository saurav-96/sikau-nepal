'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardList,
  FlipHorizontal2,
  History,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';

const CHOICES = ['A', 'B', 'C', 'D'];

function tr(t, key, fallback) {
  if (typeof t !== 'function') return fallback;
  const val = t(key);
  return val && val !== key ? val : fallback;
}

export default function ClassPulsePanel({
  session,
  students = [],
  cardMappings = [],
  questions = [],
  selectedQuestionId,
  onSelectQuestion,
  responses = [],
  skills = [],
  embedded = false,
  onRecordResponses,
  onCreateQuestion,
  onOpenStandalone,
  onNextStep,
}) {
  const { lang, t } = useI18n();
  const isNe = lang === 'ne';

  const activeQuestion = useMemo(
    () => questions.find((q) => q.id === selectedQuestionId) || questions[0] || null,
    [questions, selectedQuestionId]
  );

  const [inputMode, setInputMode] = useState('camera'); // camera | manual | simulation | paper_tally
  const [cameraState, setCameraState] = useState('idle'); // idle | requesting | live | denied | unsupported | error
  const [cameraError, setCameraError] = useState('');
  const [mirrored, setMirrored] = useState(false);
  const [liveDetections, setLiveDetections] = useState([]);
  const [scanFlags, setScanFlags] = useState([]);
  const [privateMode, setPrivateMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [showNewQuestion, setShowNewQuestion] = useState(false);
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [overrideChoice, setOverrideChoice] = useState('A');
  const [overrideReason, setOverrideReason] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState(null);

  // Paper tally state
  const [paperTally, setPaperTally] = useState({ A: 0, B: 0, C: 0, D: 0, missing: 0 });

  // New question form state
  const [newQuestion, setNewQuestion] = useState({
    questionType: 'knowledge_check',
    promptEn: '',
    promptNe: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    answerKey: 'A',
    skillId: skills[0]?.id || '',
  });

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastFrameTimeRef = useRef(0);
  const arucoModRef = useRef(null);
  const stabilizerRef = useRef(null);
  const committedKeysRef = useRef(new Set());

  const questionResponses = useMemo(() => {
    if (!activeQuestion) return [];
    return responses.filter((r) => (r.questionId || r.question_id) === activeQuestion.id);
  }, [responses, activeQuestion]);

  const responseByEnrolment = useMemo(() => {
    const map = new Map();
    for (const r of questionResponses) {
      map.set(r.enrolmentId || r.enrolment_id, r);
    }
    return map;
  }, [questionResponses]);

  const mappingByMarker = useMemo(() => {
    const map = new Map();
    for (const m of cardMappings) {
      map.set(Number(m.markerId ?? m.marker_id), m);
    }
    // Fallback deterministic 1:1 mapping if session has no explicit mappings
    if (map.size === 0) {
      students.forEach((student, idx) => {
        if (idx < 40) {
          map.set(idx, {
            markerId: idx,
            enrolmentId: student.enrolmentId || student.id,
            localAlias: student.localAlias || student.fullName || `Card ${String(idx + 1).padStart(2, '0')}`,
          });
        }
      });
    }
    return map;
  }, [cardMappings, students]);

  const studentByEnrolment = useMemo(() => {
    const map = new Map();
    for (const s of students) {
      map.set(s.enrolmentId || s.id, s);
    }
    return map;
  }, [students]);

  const activeQuestionTally =
    activeQuestion?.paperTally || activeQuestion?.paper_tally_json || null;

  useEffect(() => {
    if (activeQuestionTally) {
      setPaperTally({
        A: Number(activeQuestionTally.A || 0),
        B: Number(activeQuestionTally.B || 0),
        C: Number(activeQuestionTally.C || 0),
        D: Number(activeQuestionTally.D || 0),
        missing: Number(activeQuestionTally.missing || 0),
      });
    } else {
      setPaperTally({ A: 0, B: 0, C: 0, D: 0, missing: 0 });
    }
    committedKeysRef.current = new Set();
    stabilizerRef.current = arucoModRef.current
      ? arucoModRef.current.createScanStabilizer({ minConsistentReads: 2, windowMs: 4000 })
      : null;
    setLiveDetections([]);
    setScanFlags([]);
  }, [activeQuestion?.id, activeQuestionTally]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState((prev) => (prev === 'live' || prev === 'requesting' ? 'idle' : prev));
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && streamRef.current) {
        stopCamera();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopCamera();
    };
  }, [stopCamera]);

  const commitScanBatch = useCallback(
    async (entries, label) => {
      if (!activeQuestion || !entries.length || !onRecordResponses) return;
      setSaving(true);
      try {
        await onRecordResponses(activeQuestion.id, entries);
        setFeedbackMsg(label || (isNe ? 'उत्तरहरू सुरक्षित गरियो।' : 'Responses saved.'));
      } catch (err) {
        setFeedbackMsg(err?.message || 'Could not save responses.');
      } finally {
        setSaving(false);
      }
    },
    [activeQuestion, onRecordResponses, isNe]
  );

  const processFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !streamRef.current) return;
    const now = performance.now();
    if (now - lastFrameTimeRef.current >= 220) {
      lastFrameTimeRef.current = now;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const targetW = Math.min(640, video.videoWidth);
        const scale = targetW / video.videoWidth;
        const targetH = Math.round(video.videoHeight * scale);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, targetW, targetH);
          const imageData = ctx.getImageData(0, 0, targetW, targetH);
          // Immediately clear canvas after extracting ImageData so no classroom image persists
          ctx.clearRect(0, 0, targetW, targetH);

          try {
            if (!arucoModRef.current) return;
            const rawDetections = arucoModRef.current.detectMarkersInImageData(imageData, { mirrored });
            if (!stabilizerRef.current) {
              stabilizerRef.current = arucoModRef.current.createScanStabilizer({
                minConsistentReads: 2,
                windowMs: 4000,
              });
            }
            const qId = activeQuestion?.id || 'q';
            const nowMs = Date.now();
            for (const det of rawDetections) {
              stabilizerRef.current.observe(qId, det, nowMs);
            }
            const snapshot = stabilizerRef.current.getSnapshot(qId);

            const readyEntries = [];
            const flags = [];
            const displayList = [];

            for (const item of snapshot) {
              const markerId = Number(item.markerId ?? item.id);
              const mapping = mappingByMarker.get(markerId);
              const cardNum = String(markerId + 1).padStart(2, '0');
              if (item.status === 'confirmed') {
                displayList.push({
                  markerId,
                  cardNum,
                  choice: item.choice,
                  alias: mapping?.localAlias || `Card ${cardNum}`,
                  confidenceFlag: 'confirmed',
                });

                const dedupKey = `${qId}:${markerId}:${item.choice}`;
                if (mapping && !committedKeysRef.current.has(dedupKey)) {
                  committedKeysRef.current.add(dedupKey);
                  readyEntries.push({
                    enrolmentId: mapping.enrolmentId || mapping.enrolment_id,
                    choice: item.choice,
                    evidenceType: 'scan',
                    confidenceFlag: 'confirmed',
                    isMissing: false,
                  });
                }
              } else if (item.status === 'conflict' || item.status === 'low_confidence') {
                flags.push({
                  markerId,
                  cardNum,
                  alias: mapping?.localAlias || `Card ${cardNum}`,
                  reason: item.status,
                  choices:
                    Array.isArray(item.conflictingChoices) && item.conflictingChoices.length > 0
                      ? item.conflictingChoices
                      : [item.choice].filter(Boolean),
                });
              }
            }

            if (displayList.length > 0) {
              setLiveDetections(displayList);
            }
            setScanFlags(flags);
            if (readyEntries.length > 0) {
              commitScanBatch(
                readyEntries,
                isNe
                  ? `${readyEntries.length} कार्ड स्क्यान सुरक्षित गरियो।`
                  : `Saved ${readyEntries.length} stabilized card scan(s).`
              );
            }
          } catch {
            // Ignore transient frame decode issues
          }
        }
      }
    }
    rafRef.current = requestAnimationFrame(processFrame);
  }, [activeQuestion?.id, mirrored, mappingByMarker, commitScanBatch, isNe]);

  const startCamera = useCallback(async () => {
    setCameraError('');
    if (typeof window === 'undefined') return;
    if (!window.isSecureContext && window.location.hostname !== 'localhost') {
      setCameraState('unsupported');
      setCameraError(
        isNe
          ? 'क्यामेरा स्क्यान गर्न HTTPS (सुरक्षित जडान) चाहिन्छ। म्यानुअल प्रवेश प्रयोग गर्नुहोस्।'
          : 'Camera scanning requires HTTPS (secure origin). Use Manual Entry or open on HTTPS.'
      );
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setCameraState('unsupported');
      setCameraError(
        isNe
          ? 'यस ब्राउजरमा क्यामेरा API उपलब्ध छैन। म्यानुअल प्रवेश प्रयोग गर्नुहोस्।'
          : 'Camera access is not supported in this browser. Use Manual Entry below.'
      );
      return;
    }

    stopCamera();
    setCameraState('requesting');
    try {
      if (!arucoModRef.current) {
        arucoModRef.current = await import('@/lib/domain/aruco');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('live');
      rafRef.current = requestAnimationFrame(processFrame);
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setCameraState('denied');
        setCameraError(
          isNe
            ? 'क्यामेरा अनुमति अस्वीकृत गरियो। ब्राउजर सेटिङमा अनुमति दिनुहोस् वा म्यानुअल प्रवेश प्रयोग गर्नुहोस्।'
            : 'Camera permission was denied. Allow camera access in browser settings or use Manual Entry.'
        );
      } else {
        setCameraState('error');
        setCameraError(
          err?.message ||
            (isNe ? 'क्यामेरा सुरु गर्न सकिएन।' : 'Unable to start camera stream.')
        );
      }
    }
  }, [isNe, processFrame, stopCamera]);

  const handleManualPick = async (enrolmentId, choice, isMissing = false) => {
    if (!activeQuestion) return;
    await commitScanBatch(
      [
        {
          enrolmentId,
          choice: isMissing ? null : choice,
          evidenceType: privateMode ? 'private' : 'manual',
          confidenceFlag: 'verified',
          isMissing,
        },
      ],
      isNe ? 'उत्तर अद्यावधिक गरियो।' : 'Response recorded.'
    );
  };

  const handleSimulatedCard = async (studentIndex, simulatedChoice) => {
    const student = students[studentIndex];
    if (!student || !activeQuestion) return;
    await commitScanBatch(
      [
        {
          enrolmentId: student.enrolmentId || student.id,
          choice: simulatedChoice,
          evidenceType: 'simulation',
          confidenceFlag: 'verified',
          isMissing: false,
        },
      ],
      isNe
        ? `नमुना कार्ड ${String(studentIndex + 1).padStart(2, '0')} (${simulatedChoice}) दर्ता गरियो।`
        : `Simulated Card ${String(studentIndex + 1).padStart(2, '0')} (${simulatedChoice}) recorded.`
    );
  };

  const handleSimulateQuickClass = async () => {
    if (!activeQuestion || students.length === 0) return;
    const sampleChoices = ['C', 'B', 'C', 'B', 'A', 'C', 'D', 'C'];
    const batch = students.slice(0, Math.min(8, students.length)).map((student, idx) => ({
      enrolmentId: student.enrolmentId || student.id,
      choice: sampleChoices[idx % sampleChoices.length],
      evidenceType: 'simulation',
      confidenceFlag: idx === 3 ? 'low_confidence' : 'verified',
      isMissing: false,
    }));
    await commitScanBatch(
      batch,
      isNe
        ? `${batch.length} नमुना कार्ड स्क्यान दर्ता गरियो (वास्तविक क्यामेरा होइन)।`
        : `Recorded ${batch.length} simulated card scans (not a physical camera test).`
    );
  };

  const handleSavePaperTally = async (e) => {
    e.preventDefault();
    if (!activeQuestion || !onRecordResponses) return;
    setSaving(true);
    try {
      await onRecordResponses(activeQuestion.id, null, paperTally);
      setFeedbackMsg(
        isNe
          ? 'कागजको सारांश गणना सुरक्षित गरियो (व्यक्तिगत विद्यार्थीसँग जोडिएको छैन)।'
          : 'Summary-only paper tally saved without attributing individual students.'
      );
    } catch (err) {
      setFeedbackMsg(err?.message || 'Failed to save paper tally.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmOverride = async (e) => {
    e.preventDefault();
    if (!overrideTarget || !activeQuestion) return;
    const isMissing = overrideChoice === 'MISSING';
    await commitScanBatch(
      [
        {
          enrolmentId: overrideTarget.enrolmentId || overrideTarget.enrolment_id,
          choice: isMissing ? null : overrideChoice,
          evidenceType: 'manual',
          confidenceFlag: 'confirmed',
          isMissing,
          overrideReason: overrideReason.trim() || 'Teacher review override',
        },
      ],
      isNe ? 'शिक्षक पुष्टि सुरक्षित गरियो।' : 'Teacher confirmation/override saved.'
    );
    setOverrideTarget(null);
    setOverrideReason('');
  };

  const handleCreateQuestionSubmit = async (e) => {
    e.preventDefault();
    if (!newQuestion.promptEn.trim() || !onCreateQuestion) return;
    setSaving(true);
    try {
      await onCreateQuestion({
        questionType: newQuestion.questionType,
        promptEn: newQuestion.promptEn.trim(),
        promptNe: newQuestion.promptNe.trim() || newQuestion.promptEn.trim(),
        skillId: newQuestion.skillId || skills[0]?.id || null,
        answerKey:
          newQuestion.questionType === 'confidence_poll' ? null : newQuestion.answerKey,
        options:
          newQuestion.questionType === 'confidence_poll'
            ? {
                A: newQuestion.optA.trim() || 'Very confident / पूर्ण विश्वस्त',
                B: newQuestion.optB.trim() || 'Mostly sure / धेरैजसो पक्का',
                C: newQuestion.optC.trim() || 'Need a hint / संकेत चाहिन्छ',
                D: newQuestion.optD.trim() || 'Unsure / अन्योलमा छु',
              }
            : {
                A: newQuestion.optA.trim() || 'Option A',
                B: newQuestion.optB.trim() || 'Option B',
                C: newQuestion.optC.trim() || 'Option C',
                D: newQuestion.optD.trim() || 'Option D',
              },
      });
      setShowNewQuestion(false);
      setNewQuestion({
        questionType: 'knowledge_check',
        promptEn: '',
        promptNe: '',
        optA: '',
        optB: '',
        optC: '',
        optD: '',
        answerKey: 'A',
        skillId: skills[0]?.id || '',
      });
      setFeedbackMsg(isNe ? 'नयाँ प्रश्न थपियो।' : 'New question added to session.');
    } catch (err) {
      setFeedbackMsg(err?.message || 'Could not create question.');
    } finally {
      setSaving(false);
    }
  };

  const answeredCount = questionResponses.filter((r) => !r.isMissing && !r.is_missing && r.choice).length;
  const missingCount = Math.max(0, students.length - answeredCount);
  const flaggedCount = questionResponses.filter(
    (r) =>
      r.confidenceFlag === 'conflict' ||
      r.confidenceFlag === 'low_confidence' ||
      r.confidence_flag === 'conflict' ||
      r.confidence_flag === 'low_confidence'
  ).length;

  return (
    <section className="space-y-4" aria-label={tr(t, 'teacher.classpulse', 'ClassPulse Check')}>
      {/* Pedagogical safeguard notice */}
      <div className="rounded-xl border border-[#FFB460]/60 bg-[#FFB460]/15 dark:bg-[#FFB460]/10 p-3.5 text-sm text-[#122F46] dark:text-[#F1F5F9] flex items-start gap-2.5">
        <ShieldAlert className="h-5 w-5 shrink-0 text-[#B45309] dark:text-[#FFC47A] mt-0.5" aria-hidden="true" />
        <p>
          <strong>{isNe ? 'शिक्षक निर्णय सिद्धान्त:' : 'Diagnostic Note:'}</strong>{' '}
          {isNe
            ? 'गलत विकल्पले सम्भावित भ्रम मात्र संकेत गर्छ — यो प्रमाण होइन। पुष्टि सधैँ शिक्षकले गर्नुहुन्छ।'
            : 'A wrong option suggests a possible misconception for confirmation — it never proves one.'}
        </p>
      </div>

      {/* Question selector & Create Question */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#122F46] dark:text-[#F1F5F9]">
              {isNe ? '१. ClassPulse प्रश्न छान्नुहोस्' : '1. Active Check Question'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isNe
                ? 'ज्ञान जाँच र आत्मविश्वास सर्वेक्षण सधैँ छुट्टाछुट्टै भण्डारण गरिन्छ।'
                : 'Knowledge Checks and Confidence Polls are always stored separately.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewQuestion((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#FFB460]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {isNe ? 'नयाँ प्रश्न' : 'New Question'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {questions.map((q, idx) => {
            const qType = q.questionType || q.question_type || 'knowledge_check';
            const isSelected = activeQuestion?.id === q.id;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onSelectQuestion?.(q.id)}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-left text-xs sm:text-sm border transition focus:outline-none focus:ring-2 focus:ring-[#FFB460] ${
                  isSelected
                    ? 'border-[#006E64] bg-[#006E64]/10 dark:bg-[#2AB3A6]/20 text-[#122F46] dark:text-white font-semibold'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#183044] text-slate-700 dark:text-slate-200 hover:border-[#006E64]/50'
                }`}
              >
                <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wide bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100">
                  {qType === 'confidence_poll'
                    ? isNe
                      ? 'आत्मविश्वास'
                      : 'Confidence Poll'
                    : qType === 'retest'
                      ? isNe
                        ? 'पुनः परीक्षण'
                        : 'Retest'
                      : qType === 'followup'
                        ? isNe
                          ? 'अनुगमन'
                          : 'Follow-up'
                        : isNe
                          ? 'ज्ञान जाँच'
                          : 'Knowledge'}
                </span>
                Q{idx + 1}: {isNe ? q.promptNe || q.prompt_ne || q.promptEn || q.prompt_en : q.promptEn || q.prompt_en}
              </button>
            );
          })}
          {questions.length === 0 && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {isNe
                ? 'यस सत्रमा अझै कुनै प्रश्न छैन। माथि "नयाँ प्रश्न" थिचेर सुरु गर्नुहोस्।'
                : 'No questions in this session yet. Click "New Question" to add your first check.'}
            </p>
          )}
        </div>

        {/* Create new question form */}
        {showNewQuestion && (
          <form
            onSubmit={handleCreateQuestionSubmit}
            className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'प्रश्न प्रकार' : 'Question Type'}
              </label>
              <select
                value={newQuestion.questionType}
                onChange={(e) => setNewQuestion({ ...newQuestion, questionType: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
              >
                <option value="knowledge_check">{isNe ? 'ज्ञान जाँच (Knowledge Check)' : 'Knowledge Check (with Answer Key)'}</option>
                <option value="confidence_poll">{isNe ? 'आत्मविश्वास सर्वेक्षण (Confidence Poll)' : 'Confidence Poll (stored separately)'}</option>
                <option value="followup">{isNe ? 'अनुगमन प्रश्न (Follow-up)' : 'Follow-up Diagnostic Prompt'}</option>
                <option value="retest">{isNe ? 'स्वतन्त्र पुनः परीक्षण (Retest)' : 'Independent Equivalent Retest'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'सीप (Skill)' : 'Target Skill'}
              </label>
              <select
                value={newQuestion.skillId}
                onChange={(e) => setNewQuestion({ ...newQuestion, skillId: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
              >
                {skills.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {isNe ? sk.titleNe || sk.title_ne || sk.titleEn || sk.title_en : sk.titleEn || sk.title_en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'प्रश्न (English)' : 'Prompt (English)'}
              </label>
              <input
                type="text"
                required
                placeholder="e.g. What is 1/2 + 1/4?"
                value={newQuestion.promptEn}
                onChange={(e) => setNewQuestion({ ...newQuestion, promptEn: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'प्रश्न (नेपाली)' : 'Prompt (Nepali — optional)'}
              </label>
              <input
                type="text"
                placeholder="जस्तै: १/२ + १/४ कति हुन्छ?"
                value={newQuestion.promptNe}
                onChange={(e) => setNewQuestion({ ...newQuestion, promptNe: e.target.value })}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
              />
            </div>
            {CHOICES.map((letter) => (
              <div key={letter}>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {isNe ? `विकल्प ${letter}` : `Option ${letter}`}
                </label>
                <input
                  type="text"
                  value={newQuestion[`opt${letter}`]}
                  onChange={(e) => setNewQuestion({ ...newQuestion, [`opt${letter}`]: e.target.value })}
                  placeholder={letter === 'A' ? 'e.g. 2/4' : letter === 'B' ? 'e.g. 2/6' : letter === 'C' ? 'e.g. 3/4' : 'e.g. 1/6'}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
                />
              </div>
            ))}
            {newQuestion.questionType !== 'confidence_poll' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {isNe ? 'सही उत्तर (Answer Key)' : 'Correct Answer Key'}
                </label>
                <select
                  value={newQuestion.answerKey}
                  onChange={(e) => setNewQuestion({ ...newQuestion, answerKey: e.target.value })}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm"
                >
                  {CHOICES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="sm:col-span-2 flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowNewQuestion(false)}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 dark:border-slate-600 text-sm"
              >
                {isNe ? 'रद्द गर्नुहोस्' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-4 rounded-lg bg-[#006E64] text-white text-sm font-medium hover:bg-[#005951] disabled:opacity-50"
              >
                {isNe ? 'प्रश्न सुरक्षित गर्नुहोस्' : 'Save Question'}
              </button>
            </div>
          </form>
        )}

        {/* Active question details */}
        {activeQuestion && (
          <div className="rounded-lg bg-slate-50 dark:bg-[#183044] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#122F46] dark:text-white text-sm sm:text-base">
                {isNe
                  ? activeQuestion.promptNe || activeQuestion.prompt_ne || activeQuestion.promptEn || activeQuestion.prompt_en
                  : activeQuestion.promptEn || activeQuestion.prompt_en}
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2 py-1 rounded-full bg-[#006E64]/15 text-[#006E64] dark:text-[#2AB3A6] font-medium">
                  {answeredCount}/{students.length} {isNe ? 'उत्तर दिएका' : 'answered'}
                </span>
                <span className="px-2 py-1 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                  {missingCount} {isNe ? 'छुटेका/अनुपस्थित' : 'missing'}
                </span>
                {(activeQuestion.answerKey || activeQuestion.answer_key) && (
                  <span className="px-2 py-1 rounded-full bg-[#FFB460]/30 text-[#122F46] dark:text-[#FFC47A] font-medium">
                    {isNe ? 'सही:' : 'Key:'} {activeQuestion.answerKey || activeQuestion.answer_key}
                  </span>
                )}
              </div>
            </div>
            {(activeQuestion.options || activeQuestion.options_json) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {CHOICES.map((letter) => {
                  const opts = activeQuestion.options || activeQuestion.options_json || {};
                  const isKey = (activeQuestion.answerKey || activeQuestion.answer_key) === letter;
                  return (
                    <div
                      key={letter}
                      className={`rounded-md p-2 border ${
                        isKey
                          ? 'border-[#006E64] bg-[#006E64]/10 dark:bg-[#2AB3A6]/15 font-semibold'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333]'
                      }`}
                    >
                      <span className="font-bold mr-1">{letter}.</span>
                      <span>{opts[letter] || '—'}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mode tabs: Real Camera | Manual Entry | Demo Card Simulation | Paper Tally */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-4">
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          role="tablist"
          aria-label={isNe ? 'उत्तर संकलन माध्यम' : 'Response capture method'}
        >
          {[
            { id: 'camera', icon: Camera, label: isNe ? 'वास्तविक क्यामेरा' : 'Camera Scan' },
            { id: 'manual', icon: UserCheck, label: isNe ? 'म्यानुअल प्रवेश' : 'Manual Entry' },
            { id: 'simulation', icon: Sparkles, label: isNe ? 'नमुना स्क्यान' : 'Demo Simulation' },
            { id: 'paper_tally', icon: ClipboardList, label: isNe ? 'कागज गणना' : 'Paper Tally' },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = inputMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (tab.id !== 'camera') stopCamera();
                  setInputMode(tab.id);
                }}
                className={`min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium border transition focus:outline-none focus:ring-2 focus:ring-[#FFB460] ${
                  active
                    ? 'bg-[#122F46] text-white border-[#122F46] dark:bg-[#2AB3A6] dark:text-[#0B1620] dark:border-[#2AB3A6]'
                    : 'bg-slate-50 dark:bg-[#183044] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#006E64]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {feedbackMsg && (
          <div
            role="status"
            className="rounded-lg bg-[#006E64]/10 dark:bg-[#2AB3A6]/15 border border-[#006E64]/30 px-3 py-2 text-xs sm:text-sm text-[#006E64] dark:text-[#2AB3A6] flex items-center justify-between gap-2"
          >
            <span>{feedbackMsg}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg('')}
              className="text-xs underline px-2 py-1"
            >
              {isNe ? 'बन्द' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* 1. REAL CAMERA SCANNER */}
        {inputMode === 'camera' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isNe
                  ? 'फ्रेमहरू उपकरणमै प्रशोधन गरी तुरुन्त मेटिन्छन्। कुनै तस्बिर, भिडियो वा अनुहार सुरक्षित गरिँदैन।'
                  : 'Frames are processed on-device and discarded immediately — NO images, video, or faces are stored.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {cameraState !== 'live' ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    disabled={cameraState === 'requesting'}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#FFB460]"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    {cameraState === 'requesting'
                      ? isNe
                        ? 'क्यामेरा खुल्दै...'
                        : 'Requesting Camera...'
                      : isNe
                        ? 'क्यामेरा सुरु गर्नुहोस्'
                        : 'Start Real Camera'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium"
                    >
                      <CameraOff className="h-4 w-4" aria-hidden="true" />
                      {isNe ? 'रोक्नुहोस्' : 'Stop'}
                    </button>
                    <button
                      type="button"
                      onClick={startCamera}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-600 text-sm"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      {isNe ? 'पुनः सुरु' : 'Restart'}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setMirrored((m) => !m)}
                  aria-pressed={mirrored}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-lg border text-sm ${
                    mirrored
                      ? 'border-[#006E64] bg-[#006E64]/10 text-[#006E64] dark:text-[#2AB3A6]'
                      : 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
                  {isNe ? 'मिरर' : 'Mirror'}
                </button>
              </div>
            </div>

            {cameraError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-sm text-rose-800 dark:text-rose-200 space-y-2"
              >
                <p>{cameraError}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setInputMode('manual')}
                    className="min-h-[40px] px-3 rounded-md bg-[#122F46] text-white text-xs font-medium"
                  >
                    {isNe ? 'म्यानुअल प्रवेशमा जानुहोस्' : 'Switch to Manual Entry'}
                  </button>
                  {embedded && onOpenStandalone && (
                    <button
                      type="button"
                      onClick={onOpenStandalone}
                      className="min-h-[40px] px-3 rounded-md border border-[#122F46] dark:border-slate-400 text-xs font-medium"
                    >
                      {isNe ? 'Standalone एपमा खोल्नुहोस्' : 'Open in Standalone App'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video max-h-[340px] flex items-center justify-center border border-slate-700">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${mirrored ? 'scale-x-[-1]' : ''} ${
                  cameraState === 'live' ? 'block' : 'hidden'
                }`}
              />
              <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
              {cameraState !== 'live' && (
                <div className="text-center p-6 text-slate-200 space-y-2">
                  <Camera className="h-10 w-10 mx-auto text-[#FFB460]" aria-hidden="true" />
                  <p className="text-sm font-medium">
                    {isNe
                      ? 'प्रिन्ट गरिएका ArUco कार्ड (०१–४०) स्क्यान गर्न क्यामेरा सुरु गर्नुहोस्'
                      : 'Start the camera to scan printed ArUco cards (01–40) upright: A top, B right, C bottom, D left.'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {isNe
                      ? 'कार्ड नहुँदा "म्यानुअल प्रवेश" वा "नमुना स्क्यान" ट्याब प्रयोग गर्नुहोस्।'
                      : 'No printed cards handy? Use Manual Entry or the clearly labelled Demo Simulation tab.'}
                  </p>
                </div>
              )}
            </div>

            {liveDetections.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {liveDetections.map((det) => (
                  <span
                    key={`${det.markerId}-${det.choice}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#006E64]/15 text-[#006E64] dark:text-[#2AB3A6]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Card {det.cardNum} ({det.alias}): <strong>{det.choice}</strong>
                  </span>
                ))}
              </div>
            )}

            {scanFlags.length > 0 && (
              <div className="rounded-lg border border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-1">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {isNe
                    ? 'शिक्षक पुष्टि आवश्यक (विवादित वा कम विश्वसनीय स्क्यान):'
                    : 'Flagged for teacher confirmation (conflict or low-confidence read):'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {scanFlags.map((fl) => (
                    <span
                      key={fl.markerId}
                      className="text-xs px-2 py-1 rounded bg-amber-200/70 dark:bg-amber-900/60 text-amber-950 dark:text-amber-100"
                    >
                      Card {fl.cardNum} ({fl.alias}) — {fl.reason} ({fl.choices.join('/')})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. MANUAL ENTRY FALLBACK */}
        {inputMode === 'manual' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {isNe
                  ? 'प्रत्येक विद्यार्थी वा कार्डको उत्तर सिधै चयन गर्नुहोस्।'
                  : 'Tap A, B, C, D, or Missing for each student/card.'}
              </p>
              <label className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#183044] text-xs sm:text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={privateMode}
                  onChange={(e) => setPrivateMode(e.target.checked)}
                  className="h-4 w-4 accent-[#006E64]"
                />
                <span>
                  {isNe ? 'गोप्य उत्तर मोड (Private response)' : 'Private response (no raised card)'}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {students.map((student, idx) => {
                const enrolId = student.enrolmentId || student.id;
                const resp = responseByEnrolment.get(enrolId);
                const currentChoice = resp?.isMissing || resp?.is_missing ? 'MISSING' : resp?.choice || '';
                return (
                  <div
                    key={enrolId}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#183044]/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#122F46] dark:text-white truncate">
                        <span className="text-xs text-slate-500 mr-1.5">
                          #{String(idx + 1).padStart(2, '0')}
                        </span>
                        {student.fullName || student.localAlias}
                      </p>
                      {resp && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {resp.evidenceType || resp.evidence_type || 'manual'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {CHOICES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          disabled={saving}
                          onClick={() => handleManualPick(enrolId, c, false)}
                          className={`min-w-[38px] min-h-[38px] rounded-md text-xs font-bold border transition focus:outline-none focus:ring-2 focus:ring-[#FFB460] ${
                            currentChoice === c
                              ? 'bg-[#006E64] text-white border-[#006E64]'
                              : 'bg-white dark:bg-[#122333] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:border-[#006E64]'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleManualPick(enrolId, null, true)}
                        className={`min-h-[38px] px-2 rounded-md text-xs font-medium border ${
                          currentChoice === 'MISSING'
                            ? 'bg-slate-700 text-white border-slate-700'
                            : 'bg-white dark:bg-[#122333] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {isNe ? 'छैन' : 'Miss'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. DEMO CARD SIMULATION (explicitly labelled) */}
        {inputMode === 'simulation' && (
          <div className="space-y-3">
            <div className="rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs sm:text-sm text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>
                  {isNe
                    ? 'नमुना क्यामेरा स्क्यान — वास्तविक क्यामेरा परीक्षण होइन'
                    : 'Simulated Camera Scan — Not a physical camera test'}
                </strong>
                <p className="text-xs mt-0.5 opacity-90">
                  {isNe
                    ? 'यो केवल डेमो र कार्यप्रवाह परीक्षणको लागि हो। वास्तविक कक्षाको लागि "वास्तविक क्यामेरा" प्रयोग गर्नुहोस्।'
                    : 'Use this to test the classroom response workflow when no printed cards are present.'}
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleSimulateQuickClass}
                className="min-h-[44px] px-3.5 rounded-lg bg-[#122F46] text-white text-xs sm:text-sm font-medium hover:bg-[#1c4260]"
              >
                {isNe ? '८ नमुना कार्ड स्क्यान गर्नुहोस्' : 'Simulate 8 Card Scans'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {students.slice(0, 6).map((st, idx) => (
                <div
                  key={st.enrolmentId || st.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 space-y-2 bg-slate-50 dark:bg-[#183044]"
                >
                  <p className="text-xs font-semibold text-[#122F46] dark:text-white">
                    Card {String(idx + 1).padStart(2, '0')} — {st.fullName || st.localAlias}
                  </p>
                  <div className="flex gap-1.5">
                    {CHOICES.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        disabled={saving}
                        onClick={() => handleSimulatedCard(idx, ch)}
                        className="flex-1 min-h-[38px] rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#122333] hover:bg-[#006E64] hover:text-white text-xs font-bold"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. SUMMARY-ONLY PAPER TALLY */}
        {inputMode === 'paper_tally' && (
          <form onSubmit={handleSavePaperTally} className="space-y-3">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {isNe
                ? 'सारांश मात्र कागज गणना: कक्षाको जम्मा A/B/C/D/छुटेका संख्या सुरक्षित गर्छ, कुनै पनि व्यक्तिगत विद्यार्थीसँग जोड्दैन।'
                : 'Summary-only Paper Tally: saves class totals for A/B/C/D/Missed without attributing responses to individual pupils.'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {['A', 'B', 'C', 'D', 'missing'].map((k) => (
                <div key={k}>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {k === 'missing' ? (isNe ? 'छुटेका' : 'Missed') : `${isNe ? 'विकल्प' : 'Option'} ${k}`}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    value={paperTally[k]}
                    onChange={(e) =>
                      setPaperTally({ ...paperTally, [k]: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm font-semibold"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-4 rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-sm font-medium"
              >
                {isNe ? 'सारांश गणना सुरक्षित गर्नुहोस्' : 'Save Summary Tally'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Response review list with confirmation, override, and revision history */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-[#122F46] dark:text-white">
              {isNe ? 'उत्तर समीक्षा र संशोधन इतिहास' : 'Response Review & Revision History'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {flaggedCount > 0
                ? isNe
                  ? `${flaggedCount} उत्तरमा शिक्षक पुष्टि आवश्यक छ।`
                  : `${flaggedCount} response(s) flagged for teacher review.`
                : isNe
                  ? 'शिक्षकले कुनै पनि उत्तर पुष्टि वा संशोधन गर्न सक्नुहुन्छ।'
                  : 'Confirm or override any scanned/manual response with full audit history.'}
            </p>
          </div>
          {onNextStep &&
            (activeQuestion?.questionType || activeQuestion?.question_type) !== 'confidence_poll' && (
              <button
                type="button"
                onClick={onNextStep}
                className="min-h-[44px] px-4 rounded-lg bg-[#006E64] hover:bg-[#005951] text-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFB460]"
              >
                {isNe ? 'अर्को: सिकाइ कठिनाइ पत्ता लगाउनुहोस् →' : 'Next: Find Learning Difficulties →'}
              </button>
            )}
        </div>

        {overrideTarget && (
          <form
            onSubmit={handleConfirmOverride}
            className="rounded-lg border border-[#006E64] bg-[#006E64]/5 dark:bg-[#2AB3A6]/10 p-3 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end"
          >
            <div>
              <p className="text-xs font-semibold text-[#122F46] dark:text-white">
                {isNe ? 'संशोधन:' : 'Override for:'}{' '}
                {studentByEnrolment.get(overrideTarget.enrolmentId || overrideTarget.enrolment_id)?.fullName ||
                  overrideTarget.enrolmentId}
              </p>
              <select
                value={overrideChoice}
                onChange={(e) => setOverrideChoice(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2 text-sm"
              >
                {CHOICES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="MISSING">{isNe ? 'छुटेको (Missing)' : 'Missing / Absent'}</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-700 dark:text-slate-200 mb-1">
                {isNe ? 'कारण (वैकल्पिक)' : 'Teacher note / reason'}
              </label>
              <input
                type="text"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder={isNe ? 'जस्तै: कार्ड उल्टो देखिएको थियो' : 'e.g. Card was tilted under glare'}
                className="w-full min-h-[40px] rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded bg-[#006E64] text-white text-xs font-semibold"
              >
                {isNe ? 'पुष्टि' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                className="min-h-[40px] px-2.5 rounded border border-slate-300 dark:border-slate-600 text-xs"
              >
                {isNe ? 'रद्द' : 'Cancel'}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <th className="py-2 pr-3">{isNe ? 'विद्यार्थी' : 'Learner'}</th>
                <th className="py-2 pr-3">{isNe ? 'उत्तर' : 'Choice'}</th>
                <th className="py-2 pr-3">{isNe ? 'स्रोत' : 'Evidence'}</th>
                <th className="py-2 pr-3">{isNe ? 'स्थिति' : 'Status'}</th>
                <th className="py-2 text-right">{isNe ? 'कार्य' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {questionResponses.map((r) => {
                const enrolId = r.enrolmentId || r.enrolment_id;
                const student = studentByEnrolment.get(enrolId);
                const key = activeQuestion?.answerKey || activeQuestion?.answer_key;
                const isMissing = Boolean(r.isMissing || r.is_missing);
                const isCorrect = key && !isMissing && r.choice === key;
                const flag = r.confidenceFlag || r.confidence_flag || 'verified';
                const revisions = Array.isArray(r.revisionsJson || r.revisions || r.revisions_json)
                  ? r.revisionsJson || r.revisions || r.revisions_json
                  : [];
                return (
                  <tr key={r.id || enrolId} className="align-top">
                    <td className="py-2 pr-3 font-medium text-[#122F46] dark:text-white">
                      {student?.fullName || student?.localAlias || enrolId}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-bold text-xs ${
                          isMissing
                            ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                            : isCorrect
                              ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200'
                              : key
                                ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200'
                                : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        {isMissing ? (isNe ? 'छुटेको' : 'Missing') : r.choice || '—'}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-600 dark:text-slate-300">
                      {r.evidenceType || r.evidence_type || 'manual'}
                    </td>
                    <td className="py-2 pr-3">
                      {flag === 'conflict' || flag === 'low_confidence' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          {flag}
                        </span>
                      ) : (
                        <span className="text-xs text-emerald-700 dark:text-emerald-300">
                          {isNe ? 'पुष्टि' : 'Confirmed'}
                        </span>
                      )}
                      {expandedHistoryId === (r.id || enrolId) && (
                        <div className="mt-1.5 p-2 rounded bg-slate-50 dark:bg-[#0B1620] text-[11px] space-y-1">
                          {revisions.length === 0 ? (
                            <p className="text-slate-500">
                              {isNe ? 'अहिलेसम्म संशोधन भएको छैन (संस्करण १)।' : 'No overrides yet (Revision 1).'}
                            </p>
                          ) : (
                            revisions.map((rev, idx) => (
                              <p key={idx} className="text-slate-600 dark:text-slate-300">
                                Rev {rev.revision || idx + 1}: {rev.previousChoice || '—'} → {rev.newChoice || '—'} ({rev.reason || 'override'})
                              </p>
                            ))
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideTarget(r);
                          setOverrideChoice(isMissing ? 'MISSING' : r.choice || 'A');
                        }}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-xs mr-1.5 hover:border-[#006E64]"
                      >
                        {isNe ? 'संशोधन' : 'Override'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistoryId((cur) => (cur === (r.id || enrolId) ? null : r.id || enrolId))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
                        aria-label={isNe ? 'इतिहास हेर्नुहोस्' : 'View revision history'}
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>v{r.revision || 1}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
              {questionResponses.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-slate-400">
                    {isNe
                      ? 'अहिलेसम्म कुनै उत्तर दर्ता भएको छैन। क्यामेरा स्क्यान वा म्यानुअल प्रवेश प्रयोग गर्नुहोस्।'
                      : 'No responses recorded for this question yet. Use Camera Scan, Manual Entry, or Demo Simulation above.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
