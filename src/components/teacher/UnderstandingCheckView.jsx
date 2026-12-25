'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardList,
  EyeOff,
  FlipHorizontal2,
  HelpCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Undo2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';
import {
  buildProjectionSafeSummary,
  compareUnderstandingRounds,
  summarizeUnderstandingCheck,
  UNDERSTANDING_LEGEND_V1,
} from '@/lib/domain/understanding';

const CHOICE_META = [
  { code: 'A', dot: 'bg-[#006E64]', bar: 'bg-[#006E64] dark:bg-[#2AB3A6]', badge: 'bg-teal-50 dark:bg-teal-950/60 text-[#006E64] dark:text-[#2AB3A6] border-teal-200 dark:border-teal-800' },
  { code: 'B', dot: 'bg-amber-500', bar: 'bg-amber-500', badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-[#FFC47A] border-amber-200 dark:border-amber-800' },
  { code: 'C', dot: 'bg-orange-500', bar: 'bg-orange-500', badge: 'bg-orange-50 dark:bg-orange-950/50 text-orange-900 dark:text-orange-300 border-orange-200 dark:border-orange-800' },
  { code: 'D', dot: 'bg-rose-600', bar: 'bg-rose-600', badge: 'bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-300 border-rose-200 dark:border-rose-800' },
];

export default function UnderstandingCheckView({
  initialSessionId = '',
  autoStart = false,
  onNavigateEmbedded = null,
}) {
  const { demoMode } = useAuth();
  const { lang } = useI18n();
  const isNe = lang === 'ne';
  const {
    selectedClassId,
    workspace,
    createSession,
    updateSession,
    recordResponses,
    embedded,
  } = useTeacherWorkspace();

  const roster = useMemo(() => workspace?.roster || [], [workspace]);
  const allSessions = useMemo(() => workspace?.sessions || [], [workspace]);
  const understandingSessions = useMemo(
    () =>
      allSessions.filter(
        (s) => (s.sessionType || s.session_type) === 'understanding_check'
      ),
    [allSessions]
  );

  const [activeSessionId, setActiveSessionId] = useState(initialSessionId || '');
  const [topicInput, setTopicInput] = useState('');
  const [inputMode, setInputMode] = useState('camera'); // camera | manual | paper_tally
  const [cameraState, setCameraState] = useState('idle'); // idle | loading_sdk | requesting | live | paused | denied | unsupported | error
  const [cameraError, setCameraError] = useState('');
  const [mirrored, setMirrored] = useState(false);
  const [projectionSafe, setProjectionSafe] = useState(false);
  const [showPrivateList, setShowPrivateList] = useState(false);
  const [scanFlags, setScanFlags] = useState([]);
  const [lastUndoBatch, setLastUndoBatch] = useState(null);
  const [statusBanner, setStatusBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [manualPage, setManualPage] = useState(0);
  const [tally, setTally] = useState({ A: 0, B: 0, C: 0, D: 0, missing: 0 });
  const [autoStartedOnce, setAutoStartedOnce] = useState(false);

  // Refs for lazy-loaded ArUco & camera loop (avoids roster rerenders on every frame)
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const arucoModRef = useRef(null);
  const stabilizerRef = useRef(null);
  const committedMapRef = useRef(new Map());
  const lastFrameTsRef = useRef(0);

  // Select default understanding session
  useEffect(() => {
    if (initialSessionId && understandingSessions.some((s) => s.id === initialSessionId)) {
      setActiveSessionId(initialSessionId);
      return;
    }
    setActiveSessionId((prev) => {
      if (prev && understandingSessions.some((s) => s.id === prev)) return prev;
      const liveOne = understandingSessions.find((s) => s.mode !== 'fixture' && s.status === 'active');
      if (liveOne) return liveOne.id;
      return understandingSessions[0]?.id || '';
    });
  }, [initialSessionId, understandingSessions]);

  const activeSession = useMemo(
    () => understandingSessions.find((s) => s.id === activeSessionId) || null,
    [understandingSessions, activeSessionId]
  );

  const activeQuestion = useMemo(
    () => activeSession?.questions?.[0] || null,
    [activeSession]
  );

  const activeLegend = useMemo(
    () =>
      activeSession?.responseLegend ||
      activeQuestion?.responseLegend ||
      UNDERSTANDING_LEGEND_V1,
    [activeSession, activeQuestion]
  );

  const sessionResponses = useMemo(() => {
    if (!activeSession || !activeQuestion) return [];
    return (activeSession.responses || []).filter(
      (r) => (r.questionId || r.question_id) === activeQuestion.id
    );
  }, [activeSession, activeQuestion]);

  const responseByEnrolment = useMemo(() => {
    const m = new Map();
    for (const r of sessionResponses) {
      m.set(r.enrolmentId || r.enrolment_id, r);
    }
    return m;
  }, [sessionResponses]);

  const cardMappingByMarker = useMemo(() => {
    const m = new Map();
    for (const cm of activeSession?.cardMappings || []) {
      m.set(Number(cm.markerId ?? cm.marker_id), cm);
    }
    if (m.size === 0) {
      roster.slice(0, 40).forEach((s, idx) => {
        m.set(idx, { markerId: idx, enrolmentId: s.id, localAlias: s.localAlias });
      });
    }
    return m;
  }, [activeSession, roster]);

  const rosterByEnrolment = useMemo(() => {
    const m = new Map();
    for (const s of roster) m.set(s.id, s);
    return m;
  }, [roster]);

  const summary = useMemo(() => {
    if (!activeSession) return null;
    return summarizeUnderstandingCheck({
      totalRoster: roster.length,
      responses: sessionResponses,
      paperTally: activeQuestion?.paperTallyJson || null,
      legend: activeLegend,
    });
  }, [activeSession, roster.length, sessionResponses, activeQuestion, activeLegend]);

  const parentSession = useMemo(() => {
    if (!activeSession?.parentSessionId) return null;
    return understandingSessions.find((s) => s.id === activeSession.parentSessionId) || null;
  }, [activeSession, understandingSessions]);

  const roundComparison = useMemo(() => {
    if (!activeSession || !parentSession || !summary) return null;
    const parentQ = parentSession.questions?.[0] || null;
    const parentResponses = parentQ
      ? (parentSession.responses || []).filter((r) => (r.questionId || r.question_id) === parentQ.id)
      : parentSession.responses || [];
    const parentSummary = summarizeUnderstandingCheck({
      totalRoster: roster.length,
      responses: parentResponses,
      paperTally: parentQ?.paperTallyJson || null,
      legend: parentSession.responseLegend || UNDERSTANDING_LEGEND_V1,
    });
    return compareUnderstandingRounds({
      round1Summary: parentSummary,
      round2Summary: summary,
      round1Responses: parentResponses,
      round2Responses: sessionResponses,
    });
  }, [activeSession, parentSession, summary, roster.length, sessionResponses]);

  const stopCamera = useCallback((nextState = 'idle') => {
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
    setCameraState((prev) =>
      prev === 'denied' || prev === 'unsupported' ? prev : nextState
    );
  }, []);

  // Release camera on unmount or tab background
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && streamRef.current) {
        stopCamera('paused');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopCamera('idle');
    };
  }, [stopCamera]);

  // Reset scan stabilizer when switching active session
  useEffect(() => {
    committedMapRef.current = new Map();
    stabilizerRef.current = null;
    setScanFlags([]);
    setLastUndoBatch(null);
    setShowPrivateList(false);
    if (activeQuestion?.paperTallyJson) {
      setTally({
        A: Number(activeQuestion.paperTallyJson.A || 0),
        B: Number(activeQuestion.paperTallyJson.B || 0),
        C: Number(activeQuestion.paperTallyJson.C || 0),
        D: Number(activeQuestion.paperTallyJson.D || 0),
        missing: Number(activeQuestion.paperTallyJson.missing || 0),
      });
    } else {
      setTally({ A: 0, B: 0, C: 0, D: 0, missing: 0 });
    }
  }, [activeSession?.id, activeQuestion]);

  const loadArucoModule = useCallback(async () => {
    if (!arucoModRef.current) {
      arucoModRef.current = await import('@/lib/domain/aruco');
    }
    if (!stabilizerRef.current) {
      stabilizerRef.current = arucoModRef.current.createScanStabilizer({
        minConsistentReads: 2,
        windowMs: 4000,
      });
    }
    return arucoModRef.current;
  }, []);

  const handleStartFreshCheck = useCallback(
    async ({ parentId = null, roundNumber = 1, customTopic = '' } = {}) => {
      if (!selectedClassId || busy) return;
      stopCamera('idle');
      setBusy(true);
      setStatusBanner('');
      try {
        const cleanTopic = (customTopic || topicInput || '').trim();
        const title = cleanTopic
          ? roundNumber > 1
            ? `${cleanTopic} (Round ${roundNumber})`
            : cleanTopic
          : roundNumber > 1
            ? `Understanding Check — Round ${roundNumber}`
            : isNe
              ? 'प्रत्यक्ष बुझाइ जाँच'
              : 'Live Understanding Check';
        const created = await createSession({
          classId: selectedClassId,
          sessionType: 'understanding_check',
          mode: 'live',
          title,
          topic: cleanTopic,
          parentSessionId: parentId,
          roundNumber,
          responseLegend: UNDERSTANDING_LEGEND_V1,
        });
        if (created?.id) {
          setActiveSessionId(created.id);
        }
        setStatusBanner(
          roundNumber > 1
            ? isNe
              ? `चरण ${roundNumber} सुरु भयो। अघिल्लो चरणसँग लिङ्क गरिएको छ।`
              : `Round ${roundNumber} started and linked to the previous check.`
            : isNe
              ? 'नयाँ बुझाइ जाँच तयार छ। कार्ड स्क्यान वा छिटो ट्याप सुरु गर्नुहोस्।'
              : 'New Understanding Check ready. Start scanning cards or tap responses.'
        );
      } catch (err) {
        setStatusBanner(err?.message || 'Could not start understanding check.');
      } finally {
        setBusy(false);
      }
    },
    [selectedClassId, busy, stopCamera, topicInput, isNe, createSession]
  );

  // One-click autostart from Teacher Home "Check Understanding"
  useEffect(() => {
    if (!autoStart || autoStartedOnce || !selectedClassId || !workspace) return;
    setAutoStartedOnce(true);
    const activeLive = understandingSessions.find(
      (s) => s.mode !== 'fixture' && s.status === 'active'
    );
    if (activeLive) {
      setActiveSessionId(activeLive.id);
    } else {
      handleStartFreshCheck();
    }
  }, [autoStart, autoStartedOnce, selectedClassId, workspace, understandingSessions, handleStartFreshCheck]);

  const commitEntries = useCallback(
    async (entries, feedbackText) => {
      if (!activeSession || !activeQuestion || !entries.length) return;
      // Save previous snapshot for Undo
      const previousSnapshot = entries.map((entry) => {
        const prev = responseByEnrolment.get(entry.enrolmentId);
        return {
          enrolmentId: entry.enrolmentId,
          choice: prev ? prev.choice : null,
          isMissing: prev ? Boolean(prev.isMissing) : true,
          evidenceType: prev ? prev.evidenceType : 'manual',
        };
      });
      await recordResponses(activeSession.id, activeQuestion.id, entries);
      setLastUndoBatch(previousSnapshot);
      if (feedbackText) setStatusBanner(feedbackText);
    },
    [activeSession, activeQuestion, responseByEnrolment, recordResponses]
  );

  const handleUndoLast = async () => {
    if (!lastUndoBatch || !activeSession || !activeQuestion) return;
    setBusy(true);
    try {
      await recordResponses(activeSession.id, activeQuestion.id, lastUndoBatch);
      setLastUndoBatch(null);
      setStatusBanner(isNe ? 'पछिल्लो प्रविष्टि फिर्ता लिइयो।' : 'Undid last response update.');
    } catch (err) {
      setStatusBanner(err?.message || 'Could not undo.');
    } finally {
      setBusy(false);
    }
  };

  const processCameraFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || !streamRef.current || !arucoModRef.current) return;
    const now = performance.now();
    if (now - lastFrameTsRef.current >= 240) {
      lastFrameTsRef.current = now;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const w = Math.min(640, video.videoWidth);
        const h = Math.round((video.videoHeight / video.videoWidth) * w);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const detections = arucoModRef.current.detectMarkersInImageData(imageData, {
          mirrored,
          maxHamming: 1,
        });

        if (detections.length > 0 && stabilizerRef.current && activeQuestion) {
          const stabilized = stabilizerRef.current.observe(activeQuestion.id, detections, Date.now());
          const newFlags = [];
          const entriesToSave = [];

          for (const item of stabilized) {
            const mapping = cardMappingByMarker.get(Number(item.id));
            if (!mapping) continue;
            if (item.status === 'conflict' || item.status === 'low_confidence') {
              newFlags.push({
                markerId: item.id,
                enrolmentId: mapping.enrolmentId,
                localAlias: mapping.localAlias,
                status: item.status,
                choice: item.choice,
                candidates: item.candidates || [item.choice],
              });
            } else if (item.status === 'confirmed') {
              const prevChoice = committedMapRef.current.get(item.id);
              if (prevChoice !== item.choice) {
                committedMapRef.current.set(item.id, item.choice);
                entriesToSave.push({
                  enrolmentId: mapping.enrolmentId,
                  choice: item.choice,
                  evidenceType: 'scan',
                  isMissing: false,
                });
              }
            }
          }

          setScanFlags(newFlags);
          if (entriesToSave.length > 0) {
            commitEntries(entriesToSave).catch(() => {});
          }
        }
      }
    }
    rafRef.current = requestAnimationFrame(processCameraFrame);
  }, [mirrored, activeQuestion, cardMappingByMarker, commitEntries]);

  const startCamera = async () => {
    setCameraError('');
    if (typeof window === 'undefined' || !navigator?.mediaDevices?.getUserMedia) {
      setCameraState('unsupported');
      setCameraError(
        isNe
          ? 'यो ब्राउजरमा क्यामेरा उपलब्ध छैन। कृपया म्यानुअल वा कागजी ट्याली प्रयोग गर्नुहोस्।'
          : 'Camera scanning is not supported in this browser. Use Manual Entry or Paper Tally below.'
      );
      return;
    }
    if (!window.isSecureContext && window.location.hostname !== 'localhost') {
      setCameraState('unsupported');
      setCameraError(
        isNe
          ? 'क्यामेराका लागि HTTPS सुरक्षित लिङ्क आवश्यक छ।'
          : 'Camera scanning requires HTTPS (or localhost).'
      );
      return;
    }

    setCameraState('loading_sdk');
    try {
      await loadArucoModule();
      setCameraState('requesting');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('live');
      rafRef.current = requestAnimationFrame(processCameraFrame);
    } catch (err) {
      stopCamera('denied');
      setCameraState('denied');
      setCameraError(
        err?.name === 'NotAllowedError'
          ? isNe
            ? 'क्यामेरा अनुमति अस्वीकार भयो। अनुमति दिनुहोस् वा म्यानुअल प्रविष्टि प्रयोग गर्नुहोस्।'
            : 'Camera permission was denied. Allow camera access or use Manual Entry below.'
          : isNe
            ? 'क्यामेरा खोल्न सकिएन। म्यानुअल प्रविष्टि प्रयोग गर्नुहोस्।'
            : 'Could not open camera. Use Manual Entry or Paper Tally below.'
      );
    }
  };

  const handleRescan = () => {
    committedMapRef.current.clear();
    if (stabilizerRef.current) {
      stabilizerRef.current.reset();
    }
    setScanFlags([]);
    setStatusBanner(isNe ? 'नयाँ स्क्यान राउन्डका लागि तयार छ।' : 'Scanner reset — ready for rescan.');
    if (cameraState !== 'live') {
      startCamera();
    }
  };

  const handleFinishCheck = async () => {
    if (!activeSession) return;
    stopCamera('idle');
    setBusy(true);
    try {
      await updateSession(activeSession.id, { status: 'completed' });
      setStatusBanner(isNe ? 'बुझाइ जाँच पूरा भयो।' : 'Understanding Check finished.');
    } catch (err) {
      setStatusBanner(err?.message || 'Could not finish check.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordTeacherAction = async (actionKey) => {
    if (!activeSession) return;
    setBusy(true);
    try {
      await updateSession(activeSession.id, {
        status: 'completed',
        teacherAction: { action: actionKey },
      });
      if (actionKey === 'check_privately') {
        setShowPrivateList(true);
      }
      setStatusBanner(
        actionKey === 'show_another_example'
          ? isNe
            ? 'अर्को उदाहरण देखाउने कदम सुरक्षित गरियो।'
            : 'Saved action: Explaining with another example.'
          : isNe
            ? 'व्यक्तिगत जाँच कदम सुरक्षित गरियो।'
            : 'Saved action: Checking privately with learners who asked for help.'
      );
    } catch (err) {
      setStatusBanner(err?.message || 'Could not save action.');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateSampleScan = async () => {
    if (!activeSession || !activeQuestion || roster.length === 0) return;
    setBusy(true);
    try {
      // Lazy-load ArUco to confirm simulated scan uses exact marker codes
      await loadArucoModule();
      const pattern = ['A', 'A', 'A', 'C', 'B', 'A', 'D', 'C', 'A', 'B', 'C', 'A'];
      const entries = roster.slice(0, 12).map((student, idx) => ({
        enrolmentId: student.id,
        choice: pattern[idx % pattern.length],
        evidenceType: 'simulation',
        isMissing: false,
      }));
      await commitEntries(
        entries,
        isNe
          ? 'डेमो सिमुलेसन: १२ कार्ड स्क्यान नक्कल गरियो (वास्तविक क्यामेरा होइन)।'
          : 'Demo Simulation: recorded 12 simulated card reads (not a physical camera test).'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSavePaperTally = async (e) => {
    e.preventDefault();
    if (!activeSession || !activeQuestion) return;
    setBusy(true);
    try {
      await recordResponses(activeSession.id, activeQuestion.id, { paperTally: tally });
      setStatusBanner(
        isNe
          ? 'अज्ञात कक्षा ट्याली सुरक्षित गरियो (व्यक्तिगत सहयोग सूची बन्द)।'
          : 'Anonymous paper tally saved (individual help list not generated).'
      );
    } catch (err) {
      setStatusBanner(err?.message || 'Could not save paper tally.');
    } finally {
      setBusy(false);
    }
  };

  const isCompleted = activeSession?.status === 'completed';
  const projectionView = projectionSafe ? buildProjectionSafeSummary(summary, { minGroupSize: 3 }) : null;

  // Paginated manual roster (8 per page for low-end mobile performance)
  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(roster.length / pageSize));
  const pagedRoster = roster.slice(manualPage * pageSize, (manualPage + 1) * pageSize);

  return (
    <div className="space-y-4">
      {/* Compact Session Bar + Quick Start */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[#122F46] dark:text-white">
              {isNe ? 'कक्षाको बुझाइ कस्तो छ?' : 'How is this lesson going?'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isNe
                ? 'कुनै उत्तर कुञ्जी वा अङ्क बिना विद्यार्थीको तत्काल बुझाइ सुन्नुहोस्।'
                : 'No answer key, no marks — hear how your class is feeling right now.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {understandingSessions.length > 0 ? (
              <select
                aria-label={isNe ? 'जाँच छान्नुहोस्' : 'Select check'}
                value={activeSessionId}
                onChange={(e) => {
                  stopCamera('idle');
                  setActiveSessionId(e.target.value);
                }}
                className="min-h-[40px] max-w-[230px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-2.5 text-xs font-bold"
              >
                {understandingSessions.map((ses) => (
                  <option key={ses.id} value={ses.id}>
                    {ses.mode === 'fixture' ? '★ ' : ''}
                    {ses.title}
                  </option>
                ))}
              </select>
            ) : null}

            <button
              type="button"
              onClick={() => handleStartFreshCheck()}
              disabled={busy}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'नयाँ जाँच सुरु गर्नुहोस्' : 'Start Fresh Check'}
            </button>
          </div>
        </div>

        {/* Optional Topic Input */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            placeholder={
              isNe
                ? 'विषयवस्तु (ऐच्छिक, जस्तै: समतुल्य भिन्न)'
                : 'Optional topic (e.g. Equivalent fractions)'
            }
            aria-label={isNe ? 'विषयवस्तु' : 'Optional topic'}
            className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-xs sm:text-sm"
          />
          {activeSession?.mode === 'fixture' ? (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-[#FFC47A]">
              {isNe ? 'नमुना पाठ (अलग्गै)' : 'Sample Lesson (Isolated)'}
            </span>
          ) : null}
        </div>
      </div>

      {statusBanner ? (
        <div
          role="status"
          className="rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#122F46] dark:text-teal-100"
        >
          {statusBanner}
        </div>
      ) : null}

      {/* Readable 4-Choice Card Legend */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {isNe
            ? 'तपाईंको उत्तर अक्षर माथि पारेर कार्ड देखाउनुहोस्'
            : 'Students rotate their card with their chosen letter on top'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {CHOICE_META.map((item) => {
            const leg = activeLegend?.choices?.[item.code] || UNDERSTANDING_LEGEND_V1.choices[item.code];
            return (
              <div
                key={item.code}
                className={`rounded-xl border px-3 py-2 flex items-center gap-2.5 ${item.badge}`}
              >
                <span className={`w-3 h-3 rounded-full shrink-0 ${item.dot}`} aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold">
                    {item.code} — {isNe ? leg.labelNe : leg.labelEn}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Check Capture vs Completed Results */}
      {activeSession && !isCompleted ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-4 sm:p-5 space-y-4">
          {/* Top Counter + Action Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {isNe ? 'प्रत्यक्ष प्रतिक्रिया' : 'Live Responses'}
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#122F46] dark:text-white">
                {summary?.respondedCount || 0}
                <span className="text-base font-semibold text-slate-500 dark:text-slate-400">
                  /{summary?.totalRoster || roster.length} {isNe ? 'उत्तर प्राप्त' : 'Responded'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUndoLast}
                disabled={!lastUndoBatch || busy}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
                {isNe ? 'पछाडि' : 'Undo'}
              </button>
              <button
                type="button"
                onClick={handleFinishCheck}
                disabled={busy}
                className="min-h-[40px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                {isNe ? 'जाँच समाप्त गर्नुहोस्' : 'Finish Check'}
              </button>
            </div>
          </div>

          {/* Input Mode Switcher (Scan Cards | Manual Entry | Paper Tally) */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
            {[
              { id: 'camera', icon: Camera, en: 'Scan Cards', ne: 'कार्ड स्क्यान' },
              { id: 'manual', icon: ClipboardList, en: 'Manual Entry', ne: 'म्यानुअल प्रविष्टि' },
              { id: 'paper_tally', icon: Users, en: 'Paper Tally', ne: 'कागजी ट्याली' },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = inputMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id !== 'camera') stopCamera('idle');
                    setInputMode(tab.id);
                  }}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                    active
                      ? 'bg-[#122F46] text-white border-[#122F46]'
                      : 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {isNe ? tab.ne : tab.en}
                </button>
              );
            })}
          </div>

          {/* Mode A: On-device Camera Scanner (Lazy loaded ONLY on Start Camera) */}
          {inputMode === 'camera' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {cameraState !== 'live' ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="min-h-[44px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    {cameraState === 'loading_sdk'
                      ? isNe
                        ? 'स्क्यानर लोड हुँदैछ...'
                        : 'Loading scanner...'
                      : isNe
                        ? 'क्यामेरा सुरु गर्नुहोस्'
                        : 'Start Camera'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => stopCamera('paused')}
                      className="min-h-[44px] px-4 rounded-xl bg-amber-500 text-[#122F46] text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Pause className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'रोक्नुहोस्' : 'Pause'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRescan}
                      className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'फेरि स्क्यान' : 'Rescan'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setMirrored((m) => !m)}
                  aria-pressed={mirrored}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    mirrored
                      ? 'border-[#006E64] bg-teal-50 dark:bg-teal-950/40 text-[#006E64] dark:text-[#2AB3A6]'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" aria-hidden="true" />
                  {isNe ? 'मिरर क्यामेरा' : 'Mirrored'}
                </button>
              </div>

              {cameraError ? (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs sm:text-sm text-amber-950 dark:text-amber-100 flex items-start gap-2">
                  <CameraOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-semibold">{cameraError}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setInputMode('manual')}
                        className="underline font-bold cursor-pointer"
                      >
                        {isNe ? 'म्यानुअल प्रविष्टि खोल्नुहोस्' : 'Switch to Manual Entry'}
                      </button>
                      {embedded ? (
                        <Link href="/teacher/pulse/" target="_blank" className="underline font-bold">
                          {isNe ? 'स्ट्यान्डअलोनमा क्यामेरा खोल्नुहोस्' : 'Open camera in standalone app'}
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video max-h-[300px] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraState === 'live' ? 'block' : 'hidden'} ${mirrored ? '-scale-x-100' : ''}`}
                />
                <canvas ref={canvasRef} className="hidden" />
                {cameraState !== 'live' ? (
                  <div className="text-center text-slate-300 p-4 space-y-1">
                    <Camera className="w-8 h-8 mx-auto text-slate-400" aria-hidden="true" />
                    <p className="text-xs sm:text-sm font-semibold">
                      {isNe
                        ? 'तस्बिर वा अनुहार डेटा कहिल्यै सुरक्षित हुँदैन। स्क्यान गर्न माथि "क्यामेरा सुरु गर्नुहोस्" थिच्नुहोस्।'
                        : 'No photos or faces are ever stored. Tap Start Camera above when ready to scan cards.'}
                    </p>
                  </div>
                ) : null}
              </div>

              {scanFlags.length > 0 ? (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
                  <div className="text-xs font-extrabold text-amber-950 dark:text-amber-100 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    {isNe ? 'पुष्टि गर्नुपर्ने कार्डहरू' : 'Unresolved Card Reads — Confirm'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {scanFlags.map((flag) => (
                      <div key={flag.markerId} className="flex items-center gap-1.5 bg-white dark:bg-[#122333] px-2.5 py-1.5 rounded-lg border text-xs">
                        <span className="font-bold">{flag.localAlias}:</span>
                        {(flag.candidates || ['A', 'B', 'C', 'D']).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => {
                              commitEntries([{ enrolmentId: flag.enrolmentId, choice: c, evidenceType: 'scan', isMissing: false }]);
                              setScanFlags((prev) => prev.filter((f) => f.markerId !== flag.markerId));
                            }}
                            className="px-2 py-0.5 rounded bg-[#006E64] text-white font-bold cursor-pointer"
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Mode B: Manual Entry (Paginated + Private Help Flag) */}
          {inputMode === 'manual' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>
                  {isNe
                    ? 'कागजी पर्ची वा मौखिक अनुरोधका लागि विद्यार्थीको उत्तर छान्नुहोस्।'
                    : 'Tap each learner’s choice (supports private paper slips or spoken help requests).'}
                </span>
                {totalPages > 1 ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={manualPage === 0}
                      onClick={() => setManualPage((p) => Math.max(0, p - 1))}
                      className="px-2 py-1 rounded border disabled:opacity-40 cursor-pointer"
                    >
                      ‹
                    </button>
                    <span className="font-bold">
                      {manualPage + 1}/{totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={manualPage >= totalPages - 1}
                      onClick={() => setManualPage((p) => Math.min(totalPages - 1, p + 1))}
                      className="px-2 py-1 rounded border disabled:opacity-40 cursor-pointer"
                    >
                      ›
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl">
                {pagedRoster.map((student) => {
                  const current = responseByEnrolment.get(student.id);
                  const currentChoice = current && !current.isMissing ? current.choice : null;
                  return (
                    <div
                      key={student.id}
                      className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-sm text-[#122F46] dark:text-white">
                          {student.localAlias} · {student.fullName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {['A', 'B', 'C', 'D'].map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() =>
                              commitEntries([
                                {
                                  enrolmentId: student.id,
                                  choice: code,
                                  evidenceType: code === 'D' ? 'private' : 'manual',
                                  isMissing: false,
                                },
                              ])
                            }
                            aria-pressed={currentChoice === code}
                            className={`min-w-[40px] min-h-[40px] rounded-lg text-xs font-extrabold border cursor-pointer ${
                              currentChoice === code
                                ? 'bg-[#006E64] text-white border-[#006E64]'
                                : 'border-slate-300 dark:border-slate-600 hover:border-[#006E64]'
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            commitEntries([
                              { enrolmentId: student.id, choice: null, evidenceType: 'manual', isMissing: true },
                            ])
                          }
                          aria-pressed={current?.isMissing === true}
                          className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                            current?.isMissing
                              ? 'bg-slate-700 text-white border-slate-700'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isNe ? 'छुटेको' : 'Missed'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Mode C: Summary-Only Paper Tally */}
          {inputMode === 'paper_tally' ? (
            <form onSubmit={handleSavePaperTally} className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isNe
                  ? 'कागजी ट्यालीले समग्र कक्षा सङ्ख्या मात्र सुरक्षित गर्छ। यसबाट व्यक्तिगत सहयोग सूची बनाइँदैन।'
                  : 'Paper tally stores anonymous class totals only and never attributes responses or generates individual help assignments.'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {['A', 'B', 'C', 'D', 'missing'].map((field) => (
                  <label key={field} className="block space-y-1">
                    <span className="text-xs font-bold">
                      {field === 'missing'
                        ? isNe
                          ? 'रेकर्ड नभएको'
                          : 'Not captured'
                        : `${field} (${isNe ? UNDERSTANDING_LEGEND_V1.choices[field].shortNe : UNDERSTANDING_LEGEND_V1.choices[field].shortEn})`}
                    </span>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      value={tally[field]}
                      onChange={(e) => setTally((prev) => ({ ...prev, [field]: Number(e.target.value || 0) }))}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1620] px-3 text-sm font-bold"
                    />
                  </label>
                ))}
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-5 rounded-xl bg-[#006E64] text-white text-sm font-bold cursor-pointer"
              >
                {isNe ? 'ट्याली सुरक्षित गर्नुहोस्' : 'Save Anonymous Paper Tally'}
              </button>
            </form>
          ) : null}

          {/* Collapsed Demo Tools (strictly separated) */}
          {demoMode ? (
            <details className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/50 dark:bg-amber-950/20 px-3.5 py-2.5">
              <summary className="text-xs font-bold text-amber-900 dark:text-[#FFC47A] cursor-pointer">
                {isNe ? 'डेमो उपकरण (सिमुलेटेड स्क्यानर / नमुना)' : 'Demo Tools (Simulated Scan — Not a physical camera test)'}
              </summary>
              <div className="pt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSimulateSampleScan}
                  disabled={busy}
                  className="min-h-[40px] px-3.5 rounded-lg bg-[#FFB460] text-[#122F46] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  {isNe ? '१२ कार्ड सिमुलेट स्क्यान' : 'Simulate 12 Card Scans (Demo)'}
                </button>
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {isNe
                    ? 'डेमो सिमुलेसनले प्रत्यक्ष पाठमा मात्र अस्थायी उत्तर थप्छ।'
                    : 'Simulation populates the current check only; never mixed with Sample Lesson counts.'}
                </span>
              </div>
            </details>
          ) : null}
        </div>
      ) : null}

      {/* Live / Finished Results Summary */}
      {summary && (summary.respondedCount > 0 || isCompleted) ? (
        <section
          aria-label={isNe ? 'बुझाइ नतिजा' : 'Reported understanding results'}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#122F46] dark:text-white">
                {activeSession?.title || (isNe ? 'बुझाइ सारांश' : 'Class Pulse Results')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {summary.respondedCount}/{summary.totalRoster}{' '}
                {isNe ? 'उत्तर प्राप्त' : 'responded'} • {summary.missingCount}{' '}
                {isNe ? 'रेकर्ड नभएको' : 'not captured'} •{' '}
                {isNe
                  ? 'विद्यार्थीले बताएको बुझाइ (अङ्क होइन)'
                  : 'Reported understanding only (ungraded)'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setProjectionSafe((v) => !v)}
              aria-pressed={projectionSafe}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                projectionSafe
                  ? 'bg-[#122F46] text-white border-[#122F46]'
                  : 'border-slate-300 dark:border-slate-600'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'प्रोजेक्टर-सुरक्षित दृश्य' : 'Projection-Safe View'}
            </button>
          </div>

          {projectionView?.suppressedSmallGroups ? (
            <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-lg">
              {isNe
                ? 'प्रोजेक्टर-सुरक्षित दृश्य सक्रिय छ: विद्यार्थीको नाम, कार्ड नम्बर र ३ भन्दा कम सङ्ख्या भएका समूह लुकाइएका छन्।'
                : 'Projection-Safe View: student names, card numbers, and groups under 3 learners are hidden.'}
            </div>
          ) : null}

          {/* 4 Accessible Bars */}
          <div className="space-y-3">
            {(projectionSafe ? projectionView.bars : summary.bars).map((bar, idx) => {
              const meta = CHOICE_META[idx];
              const pct =
                projectionSafe && bar.suppressed
                  ? 8
                  : summary.respondedCount > 0
                    ? Math.round(((bar.count ?? 0) / summary.respondedCount) * 100)
                    : 0;
              return (
                <div key={bar.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
                    <span className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                      <span>
                        {bar.code} — {isNe ? bar.labelNe : bar.labelEn}
                      </span>
                    </span>
                    <span className="font-extrabold">
                      {projectionSafe
                        ? bar.displayCount
                        : `${bar.count} / ${summary.respondedCount}`}
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${meta.bar}`}
                      style={{ width: `${Math.max(pct, (bar.count ?? 0) > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700">
              <span>{isNe ? 'रेकर्ड नभएको' : 'Not captured'}</span>
              <span>
                {summary.missingCount} / {summary.totalRoster}
              </span>
            </div>
          </div>

          {/* Takeaway & Recommended Action */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#0F2130] border border-slate-200 dark:border-slate-700 p-4 space-y-2">
            <p className="text-sm font-bold text-[#122F46] dark:text-white">
              {isNe ? summary.summaryNe : summary.summaryEn}
            </p>
            <p className="text-xs sm:text-sm text-[#006E64] dark:text-[#2AB3A6] font-semibold">
              <strong>{isNe ? 'सुझाइएको कदम:' : 'Recommended action:'}</strong>{' '}
              {isNe ? summary.recommendedActionNe : summary.recommendedActionEn}
            </p>
          </div>

          {summary.isAnonymousTally ? (
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {isNe
                ? 'कागजी ट्यालीमा अज्ञात सङ्ख्या मात्र भएकाले व्यक्तिगत सहयोग सूची बनाइँदैन।'
                : 'Paper tally stores anonymous class totals only and cannot create individual help assignments.'}
            </div>
          ) : null}

          {/* Post-Check 3 Primary Teacher Actions */}
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => handleRecordTeacherAction('show_another_example')}
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              {isNe ? 'अर्को उदाहरण देखाउनुहोस्' : 'Show Another Example'}
            </button>
            <button
              type="button"
              onClick={() => handleRecordTeacherAction('check_privately')}
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              {isNe ? 'व्यक्तिगत रूपमा हेर्नुहोस्' : 'Check Privately'}
            </button>
            <button
              type="button"
              onClick={() =>
                handleStartFreshCheck({
                  parentId: activeSession.id,
                  roundNumber: (activeSession.roundNumber || 1) + 1,
                  customTopic: activeSession.title.replace(/\s*\(Round \d+\)$/i, ''),
                })
              }
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              {isNe ? 'फेरि सोध्नुहोस् (चरण २)' : 'Ask Again'}
            </button>
          </div>

          {/* Private Teacher-Only Help List (hidden when projectionSafe is on) */}
          {showPrivateList && !projectionSafe ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20 p-4 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wide text-rose-900 dark:text-rose-200">
                {isNe
                  ? 'गोप्य शिक्षक सूची — सहयोग मागेका विद्यार्थी'
                  : 'Private Teacher Follow-Up List'}
              </div>
              {summary.helpRequestEnrolmentIds.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {summary.isAnonymousTally
                    ? isNe
                      ? 'अज्ञात कागजी ट्यालीबाट व्यक्तिगत नाम देखिँदैन।'
                      : 'Anonymous paper tallies never identify individual students.'
                    : isNe
                      ? 'यस जाँचमा कसैले व्यक्तिगत सहयोग मागेका छैनन्।'
                      : 'No learners requested individual help in this check.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {summary.helpRequestEnrolmentIds.map((enrolId) => {
                    const st = rosterByEnrolment.get(enrolId);
                    if (!st) return null;
                    return (
                      <div
                        key={enrolId}
                        className="rounded-lg bg-white dark:bg-[#122333] border border-slate-200 dark:border-slate-700 px-3 py-2 flex items-center gap-2.5 text-xs"
                      >
                        <span className="font-bold">{st.fullName}</span>
                        {onNavigateEmbedded ? (
                          <button
                            type="button"
                            onClick={() => onNavigateEmbedded('sathi', { sessionId: activeSession.id })}
                            className="text-[#006E64] dark:text-[#2AB3A6] font-bold underline cursor-pointer"
                          >
                            {isNe ? 'सिकाऔँ साथी' : 'Sikau Sathi'}
                          </button>
                        ) : (
                          <Link
                            href={`/teacher/sathi/?sessionId=${encodeURIComponent(activeSession.id)}`}
                            className="text-[#006E64] dark:text-[#2AB3A6] font-bold underline"
                          >
                            {isNe ? 'सिकाऔँ साथी' : 'Sikau Sathi'}
                          </Link>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* Round 1 vs Round 2 Comparison */}
          {roundComparison ? (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-2">
              <div className="text-xs font-extrabold text-[#006E64] dark:text-[#2AB3A6]">
                {isNe
                  ? `बताइएको बुझाइ तुलना — चरण ${parentSession.roundNumber || 1} र चरण ${activeSession.roundNumber || 2}`
                  : `Reported Understanding — Round ${parentSession.roundNumber || 1} vs Round ${activeSession.roundNumber || 2}`}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-white dark:bg-[#122333] rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                  <div className="font-bold">Round {parentSession.roundNumber || 1}</div>
                  <div>
                    Understood: {roundComparison.round1.counts.A}/{roundComparison.round1.respondedCount} answered (
                    {roundComparison.round1.understoodPctOfResponded}%) · {roundComparison.round1.counts.A}/
                    {roundComparison.round1.totalRoster} class ({roundComparison.round1.understoodPctOfRoster}%)
                  </div>
                </div>
                <div className="bg-white dark:bg-[#122333] rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                  <div className="font-bold">Round {activeSession.roundNumber || 2}</div>
                  <div>
                    Understood: {roundComparison.round2.counts.A}/{roundComparison.round2.respondedCount} answered (
                    {roundComparison.round2.understoodPctOfResponded}%) · {roundComparison.round2.counts.A}/
                    {roundComparison.round2.totalRoster} class ({roundComparison.round2.understoodPctOfRoster}%)
                  </div>
                </div>
              </div>
              {roundComparison.matched ? (
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {isNe
                    ? `दुवै चरणमा उत्तर दिएका ${roundComparison.matched.matchedCount} विद्यार्थीमध्ये ${roundComparison.matched.shiftedToUnderstood} जनाले अब बुझेको बताएका छन्।`
                    : `Matched learners (${roundComparison.matched.matchedCount} who responded in both rounds): ${roundComparison.matched.understoodBefore} -> ${roundComparison.matched.understoodAfter} reported understanding (+${roundComparison.matched.shiftedToUnderstood} shifted).`}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
