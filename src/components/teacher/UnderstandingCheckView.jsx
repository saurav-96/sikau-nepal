'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  EyeOff,
  FlipHorizontal2,
  HelpCircle,
  Maximize2,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useTeacherWorkspace } from '@/components/teacher/TeacherWorkspaceContext';
import {
  downloadCardPng,
  drawMarkerOverlay,
  readCustomCardAliases,
  saveCustomCardAlias,
} from '@/lib/client/card-download';
import {
  buildProjectionSafeSummary,
  compareUnderstandingRounds,
  summarizeUnderstandingCheck,
  UNDERSTANDING_LEGEND_V1,
} from '@/lib/domain/understanding';

const CHOICE_META = [
  {
    code: 'A',
    colorHex: '#34D399',
    dot: 'bg-[#34D399]',
    bar: 'bg-emerald-500 dark:bg-[#34D399]',
    badge: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-[#34D399] border-emerald-200 dark:border-emerald-800',
  },
  {
    code: 'B',
    colorHex: '#FBBF24',
    dot: 'bg-[#FBBF24]',
    bar: 'bg-amber-400 dark:bg-[#FBBF24]',
    badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-[#FBBF24] border-amber-200 dark:border-amber-800',
  },
  {
    code: 'C',
    colorHex: '#FB923C',
    dot: 'bg-orange-400',
    bar: 'bg-orange-500 dark:bg-orange-400',
    badge: 'bg-orange-50 dark:bg-orange-950/50 text-orange-900 dark:text-orange-300 border-orange-200 dark:border-orange-800',
  },
  {
    code: 'D',
    colorHex: '#F87171',
    dot: 'bg-[#F87171]',
    bar: 'bg-rose-500 dark:bg-[#F87171]',
    badge: 'bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-[#F87171] border-rose-200 dark:border-rose-800',
  },
];

function DonutSummaryChart({ bars, totalResponded, isNe }) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let offsetAccumulator = 0;

  return (
    <div className="flex items-center justify-center gap-5 flex-wrap">
      <div className="relative w-32 h-32 shrink-0">
        <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" role="img" aria-label={isNe ? 'बुझाइ वितरण चार्ट' : 'Understanding distribution chart'}>
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="16"
            className="text-slate-100 dark:text-[#18204D]"
          />
          {totalResponded > 0
            ? bars.map((bar, idx) => {
                const count = Number(bar.count ?? 0);
                if (count <= 0) return null;
                const fraction = count / totalResponded;
                const strokeLength = fraction * circumference;
                const dashOffset = -offsetAccumulator;
                offsetAccumulator += strokeLength;
                return (
                  <circle
                    key={bar.code}
                    cx="64"
                    cy="64"
                    r={radius}
                    fill="none"
                    stroke={CHOICE_META[idx].colorHex}
                    strokeWidth="16"
                    strokeDasharray={`${strokeLength} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300"
                  />
                );
              })
            : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-extrabold text-[#161736] dark:text-white leading-none">
            {totalResponded}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0] mt-0.5">
            {isNe ? 'उत्तर' : 'Replies'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        {bars.map((bar, idx) => (
          <div key={bar.code} className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${CHOICE_META[idx].dot}`} aria-hidden="true" />
            <span className="font-bold text-[#161736] dark:text-white">
              {bar.code}: {bar.suppressed ? bar.displayCount : bar.count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function UnderstandingCheckView({
  initialSessionId = '',
  autoStart = false,
  onNavigateEmbedded = null,
}) {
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
  const [cameraState, setCameraState] = useState('idle');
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
  const [customAliases, setCustomAliases] = useState({});
  const [lastScanned, setLastScanned] = useState(null);
  const [downloadingCard, setDownloadingCard] = useState(false);

  // Fullscreen Classroom Projection Mode state
  const [projectionOpen, setProjectionOpen] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState(60);
  const [countdownRunning, setCountdownRunning] = useState(false);

  // Refs for lazy-loaded ArUco & camera loop
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const arucoModRef = useRef(null);
  const stabilizerRef = useRef(null);
  const committedMapRef = useRef(new Map());
  const lastFrameTsRef = useRef(0);

  useEffect(() => {
    setCustomAliases(readCustomCardAliases());
  }, []);

  const getStudentDisplayName = useCallback(
    (markerId, fallback) => {
      const cardNum = String(Number(markerId) + 1);
      if (customAliases[cardNum]) return customAliases[cardNum];
      return fallback || `Card ${cardNum.padStart(2, '0')}`;
    },
    [customAliases]
  );

  const card01Name =
    customAliases['1'] !== undefined
      ? customAliases['1']
      : roster[0]?.fullName || 'Bikash Gurung';

  const handleCard01NameChange = (value) => {
    const next = saveCustomCardAlias(1, value);
    setCustomAliases(next);
  };

  const handleDownloadCard01 = async () => {
    setDownloadingCard(true);
    try {
      await downloadCardPng(1, card01Name);
      setStatusBanner(
        isNe
          ? `कार्ड ०१ (${card01Name || 'विद्यार्थी'}) PNG डाउनलोड भयो।`
          : `Downloaded Card 01 (${card01Name || 'Student'}) PNG for phone.`
      );
    } catch (err) {
      setStatusBanner(err?.message || 'Could not download Card 01 PNG.');
    } finally {
      setDownloadingCard(false);
    }
  };

  // Countdown tick in Classroom Projection Mode
  useEffect(() => {
    if (!projectionOpen || !countdownRunning) return;
    const id = setInterval(() => {
      setCountdownSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [projectionOpen, countdownRunning]);

  // Esc exits Classroom Projection Mode
  useEffect(() => {
    if (!projectionOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setProjectionOpen(false);
        setCountdownRunning(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [projectionOpen]);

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
    if (overlayCanvasRef.current) {
      const oCtx = overlayCanvasRef.current.getContext('2d');
      if (oCtx) {
        oCtx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
      }
    }
    setCameraState((prev) =>
      prev === 'denied' || prev === 'unsupported' ? prev : nextState
    );
  }, []);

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

  useEffect(() => {
    committedMapRef.current = new Map();
    stabilizerRef.current = null;
    setScanFlags([]);
    setLastScanned(null);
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
        allowLiveUpdate: true,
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
              ? 'नयाँ बुझाइ जाँच तयार छ। कार्ड स्क्यान वा म्यानुअल प्रवेश सुरु गर्नुहोस्।'
              : 'New Understanding Check ready. Start scanning cards or enter responses.'
        );
      } catch (err) {
        setStatusBanner(err?.message || 'Could not start understanding check.');
      } finally {
        setBusy(false);
      }
    },
    [selectedClassId, busy, stopCamera, topicInput, isNe, createSession]
  );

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
    if (now - lastFrameTsRef.current >= 180) {
      lastFrameTsRef.current = now;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const w = Math.min(640, video.videoWidth);
        const h = Math.round((video.videoHeight / video.videoWidth) * w);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          // Privacy invariant: clear captured frame immediately after reading pixels
          ctx.clearRect(0, 0, w, h);

          let detections = arucoModRef.current.detectMarkersInImageData(imageData, {
            mirrored: false,
            maxHamming: 1,
          });
          if (detections.length === 0 && mirrored) {
            detections = arucoModRef.current.detectMarkersInImageData(imageData, {
              mirrored: true,
              maxHamming: 0,
            });
          }

          drawMarkerOverlay(overlayCanvasRef.current, detections, {
            frameWidth: w,
            frameHeight: h,
            mirrored,
            resolveLabel: (det) => {
              const markerId = Number(det.id);
              const mapping = cardMappingByMarker.get(markerId);
              const student = mapping ? rosterByEnrolment.get(mapping.enrolmentId) : null;
              const name = getStudentDisplayName(markerId, student?.fullName || mapping?.localAlias);
              return `CARD ${String(markerId + 1).padStart(2, '0')} · ${name} → ${det.choice}`;
            },
          });

          if (detections.length > 0 && stabilizerRef.current && activeQuestion) {
            const nowMs = Date.now();
            for (const det of detections) {
              stabilizerRef.current.observe(det, {
                questionId: activeQuestion.id,
                now: nowMs,
              });
            }
            const snapshot = stabilizerRef.current.getSnapshot(activeQuestion.id);
            const newFlags = [];
            const entriesToSave = [];

            for (const item of snapshot) {
              const markerId = Number(item.markerId);
              const mapping = cardMappingByMarker.get(markerId);
              if (!mapping) continue;
              const student = rosterByEnrolment.get(mapping.enrolmentId);
              const displayName = getStudentDisplayName(markerId, student?.fullName || mapping.localAlias);

              if (item.status === 'conflict' || item.status === 'low_confidence') {
                if (detections.some((d) => Number(d.id) === markerId)) {
                  newFlags.push({
                    markerId,
                    enrolmentId: mapping.enrolmentId,
                    localAlias: displayName,
                    status: item.status,
                    choice: item.choice,
                    candidates:
                      Array.isArray(item.conflictingChoices) && item.conflictingChoices.length > 0
                        ? item.conflictingChoices
                        : [item.choice],
                  });
                }
              } else if (item.status === 'confirmed') {
                const prevChoice = committedMapRef.current.get(markerId);
                if (prevChoice !== item.choice) {
                  committedMapRef.current.set(markerId, item.choice);
                  entriesToSave.push({
                    enrolmentId: mapping.enrolmentId,
                    choice: item.choice,
                    evidenceType: 'scan',
                    isMissing: false,
                  });
                  const legendEntry = activeLegend?.choices?.[item.choice];
                  setLastScanned({
                    cardNumber: markerId + 1,
                    name: displayName,
                    choice: item.choice,
                    meaning: isNe ? legendEntry?.ne || item.choice : legendEntry?.en || item.choice,
                    at: nowMs,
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
    }
    rafRef.current = requestAnimationFrame(processCameraFrame);
  }, [
    mirrored,
    activeQuestion,
    cardMappingByMarker,
    rosterByEnrolment,
    getStudentDisplayName,
    activeLegend,
    isNe,
    commitEntries,
  ]);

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
        actionKey === 'explain_again'
          ? isNe
            ? 'फेरि बुझाउने कदम सुरक्षित गरियो।'
            : 'Saved action: Explaining topic again.'
          : actionKey === 'show_another_example'
            ? isNe
              ? 'अर्को उदाहरण दिने कदम सुरक्षित गरियो।'
              : 'Saved action: Giving another example.'
            : isNe
              ? 'व्यक्तिगत सहायता सूची खोलियो।'
              : 'Showing private help requests.'
      );
    } catch (err) {
      setStatusBanner(err?.message || 'Could not save action.');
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

  const toggleBrowserFullscreen = async () => {
    try {
      if (typeof document !== 'undefined') {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen?.();
        } else {
          await document.exitFullscreen?.();
        }
      }
    } catch {
      // Fullscreen API optional
    }
  };

  const isCompleted = activeSession?.status === 'completed';
  const projectionView = projectionSafe ? buildProjectionSafeSummary(summary, { minGroupSize: 3 }) : null;
  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(roster.length / pageSize));
  const pagedRoster = roster.slice(manualPage * pageSize, (manualPage + 1) * pageSize);

  const cdMin = String(Math.floor(countdownSeconds / 60)).padStart(2, '0');
  const cdSec = String(countdownSeconds % 60).padStart(2, '0');

  return (
    <div className="space-y-4">
      {/* Compact Session Bar + Quick Start + Present to Class */}
      <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[#161736] dark:text-white m-0">
              {isNe ? 'कक्षाको बुझाइ कस्तो छ?' : 'How is this lesson going?'}
            </h2>
            <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">
              {isNe
                ? 'कुनै उत्तर कुञ्जी वा अङ्क बिना विद्यार्थीको तत्काल बुझाइ सुन्नुहोस्।'
                : 'No answer key, no marks — hear how your class is responding right now.'}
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
                className="min-h-[40px] max-w-[210px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-2.5 text-xs font-bold"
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
              onClick={() => {
                setProjectionOpen(true);
                setCountdownRunning(false);
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#6941D9]/40 dark:border-[#8B5CF6]/50 bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 text-[#6941D9] dark:text-[#C4B5FD] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isNe ? 'कक्षामा देखाउनुहोस्' : 'Present to Class'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleStartFreshCheck()}
              disabled={busy}
              className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'नयाँ जाँच' : 'Start Fresh Check'}
            </button>
          </div>
        </div>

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
            className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-xs sm:text-sm"
          />
          {activeSession?.mode === 'fixture' ? (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#C4B5FD]">
              {isNe ? 'नमुना पाठ' : 'Sample Lesson'}
            </span>
          ) : null}
        </div>
      </div>

      {statusBanner ? (
        <div
          role="status"
          className="rounded-xl border border-[#6941D9]/30 dark:border-[#8B5CF6]/40 bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#161736] dark:text-white"
        >
          {statusBanner}
        </div>
      ) : null}

      {/* Readable 4-Choice Card Legend */}
      <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0]">
          {isNe
            ? 'विद्यार्थीले रोजेको अक्षर माथि पारेर कार्ड समाउँछन्'
            : 'Students rotate their printed card with their chosen letter on top'}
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

      {/* Live Check Capture */}
      {activeSession && !isCompleted ? (
        <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#59627A] dark:text-[#B8C1E0]">
                {isNe ? 'प्रत्यक्ष प्रतिक्रिया' : 'Live Responses'}
              </div>
              {summary?.respondedCount > 0 ? (
                <div className="text-2xl sm:text-3xl font-extrabold text-[#161736] dark:text-white">
                  {summary.respondedCount}
                  <span className="text-base font-semibold text-[#59627A] dark:text-[#B8C1E0]">
                    /{summary.totalRoster || roster.length} {isNe ? 'उत्तर प्राप्त' : 'Responded'}
                  </span>
                </div>
              ) : (
                <div className="text-sm font-bold text-[#59627A] dark:text-[#B8C1E0] mt-0.5">
                  {isNe ? 'विद्यार्थीको प्रतिक्रिया पर्खिँदैछ।' : 'Waiting for student responses.'}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUndoLast}
                disabled={!lastUndoBatch || busy}
                className="min-h-[40px] px-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
                {isNe ? 'पछाडि' : 'Undo'}
              </button>
              <button
                type="button"
                onClick={handleFinishCheck}
                disabled={busy}
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                {isNe ? 'जाँच समाप्त गर्नुहोस्' : 'Finish Check'}
              </button>
            </div>
          </div>

          {/* 4 Live Colored Count Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(summary?.bars || []).map((bar, idx) => (
              <div
                key={bar.code}
                className="rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold truncate">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${CHOICE_META[idx].dot}`} aria-hidden="true" />
                  <span className="truncate">{bar.code} · {isNe ? bar.shortNe : bar.shortEn}</span>
                </span>
                <span className="text-sm font-extrabold">{bar.count}</span>
              </div>
            ))}
          </div>

          {/* Input Mode Switcher */}
          <div className="flex flex-wrap gap-2 border-b border-[#E2E6F8] dark:border-[#252E63] pb-3">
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
                      ? 'bg-[#0D1235] dark:bg-[#8B5CF6] text-white border-transparent'
                      : 'border-[#E2E6F8] dark:border-[#252E63] text-[#59627A] dark:text-[#B8C1E0]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {isNe ? tab.ne : tab.en}
                </button>
              );
            })}
          </div>

          {/* Mode A: On-device Camera Scanner */}
          {inputMode === 'camera' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {cameraState !== 'live' ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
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
                      className="min-h-[44px] px-4 rounded-xl bg-[#FBBF24] text-[#161736] text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Pause className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'रोक्नुहोस्' : 'Pause'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRescan}
                      className="min-h-[44px] px-3.5 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      {isNe ? 'फेरि स्क्यान' : 'Scan Again'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setMirrored((m) => !m)}
                  aria-pressed={mirrored}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    mirrored
                      ? 'border-[#6941D9] bg-[#6941D9]/10 text-[#6941D9] dark:text-[#22D3EE]'
                      : 'border-[#E2E6F8] dark:border-[#252E63]'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" aria-hidden="true" />
                  {isNe ? 'मिरर क्यामेरा' : 'Mirrored'}
                </button>
              </div>

              {cameraError ? (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs sm:text-sm text-amber-950 dark:text-[#FBBF24] flex items-start gap-2">
                  <CameraOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-semibold m-0">{cameraError}</p>
                    <div className="flex flex-wrap gap-3 pt-1">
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

              <div className="rounded-xl border border-[#6941D9]/25 dark:border-[#8B5CF6]/35 bg-[#F4F6FD] dark:bg-[#0D1235] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#6941D9]/15 dark:bg-[#8B5CF6]/25 text-[#6941D9] dark:text-[#C4B5FD] text-xs font-extrabold whitespace-nowrap">
                    {isNe ? 'कार्ड ०१ (ID 00)' : 'Card 01 (ID 00)'}
                  </span>
                  <input
                    type="text"
                    aria-label={isNe ? 'कार्ड ०१ विद्यार्थीको नाम' : 'Card 01 assigned student name'}
                    value={card01Name}
                    onChange={(e) => handleCard01NameChange(e.target.value)}
                    placeholder={isNe ? 'विद्यार्थीको नाम' : 'Assigned student name'}
                    className="h-[36px] min-w-[160px] flex-1 max-w-[240px] rounded-lg border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#111638] px-2.5 text-xs sm:text-sm font-semibold text-[#161736] dark:text-white"
                  />
                  <span className="text-[11px] text-[#59627A] dark:text-[#B8C1E0]">
                    {isNe
                      ? 'A=माथि · B=९०° बायाँ · C=उल्टो · D=९०° दायाँ (फोन Auto-rotate बन्द राख्नुहोस्)'
                      : 'A=Top · B=90° left · C=Upside down · D=90° right (lock phone auto-rotate)'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={downloadingCard}
                  onClick={handleDownloadCard01}
                  className="min-h-[38px] px-3 rounded-lg bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {isNe ? 'कार्ड ०१ PNG डाउनलोड' : 'Download Card 01 PNG'}
                </button>
              </div>

              <div className="relative rounded-2xl overflow-hidden bg-[#080B27] aspect-video max-h-[320px] flex items-center justify-center border border-[#252E63]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraState === 'live' ? 'block' : 'hidden'} ${mirrored ? '-scale-x-100' : ''}`}
                />
                <canvas
                  ref={overlayCanvasRef}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                  aria-hidden="true"
                />
                <canvas ref={canvasRef} className="hidden" />
                {cameraState !== 'live' ? (
                  <div className="text-center text-[#B8C1E0] p-4 space-y-2">
                    <Camera className="w-9 h-9 mx-auto text-[#8B5CF6]" aria-hidden="true" />
                    <p className="text-xs sm:text-sm font-semibold m-0">
                      {isNe
                        ? 'तस्बिर वा अनुहार डेटा कहिल्यै सुरक्षित हुँदैन। स्क्यान गर्न माथि "क्यामेरा सुरु गर्नुहोस्" थिच्नुहोस्।'
                        : 'No photos or faces are ever stored. Tap Start Camera above when ready to scan cards.'}
                    </p>
                  </div>
                ) : null}
              </div>

              {lastScanned ? (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-2 font-bold text-emerald-900 dark:text-[#34D399]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isNe ? 'दर्ता भयो:' : 'Recorded:'}{' '}
                      {`CARD ${String(lastScanned.cardNumber).padStart(2, '0')} · ${lastScanned.name} → ${lastScanned.choice} (${lastScanned.meaning})`}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-800/80 dark:text-emerald-200/80">
                    {isNe ? 'नयाँ अक्षरमा घुमाए स्वतः अद्यावधिक हुन्छ' : 'Rotate card to update live'}
                  </span>
                </div>
              ) : null}

              {scanFlags.length > 0 ? (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2">
                  <div className="text-xs font-extrabold text-amber-950 dark:text-[#FBBF24] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    {isNe ? 'पुष्टि गर्नुपर्ने कार्डहरू' : 'Unresolved Card Reads — Confirm'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {scanFlags.map((flag) => (
                      <div key={flag.markerId} className="flex items-center gap-1.5 bg-white dark:bg-[#111638] px-2.5 py-1.5 rounded-lg border text-xs">
                        <span className="font-bold">{flag.localAlias}:</span>
                        {(flag.candidates || ['A', 'B', 'C', 'D']).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => {
                              commitEntries([{ enrolmentId: flag.enrolmentId, choice: c, evidenceType: 'scan', isMissing: false }]);
                              setScanFlags((prev) => prev.filter((f) => f.markerId !== flag.markerId));
                            }}
                            className="px-2 py-0.5 rounded bg-[#6941D9] text-white font-bold cursor-pointer"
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

          {/* Mode B: Manual Entry */}
          {inputMode === 'manual' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#59627A] dark:text-[#B8C1E0]">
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

              <div className="divide-y divide-[#E2E6F8] dark:divide-[#252E63] border border-[#E2E6F8] dark:border-[#252E63] rounded-xl">
                {pagedRoster.map((student) => {
                  const current = responseByEnrolment.get(student.id);
                  const currentChoice = current && !current.isMissing ? current.choice : null;
                  return (
                    <div
                      key={student.id}
                      className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-sm text-[#161736] dark:text-white">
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
                                ? 'bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-white border-transparent'
                                : 'border-[#E2E6F8] dark:border-[#252E63] hover:border-[#6941D9]'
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
                              ? 'bg-[#0D1235] text-white border-transparent'
                              : 'border-[#E2E6F8] dark:border-[#252E63]'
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
              <p className="text-xs text-[#59627A] dark:text-[#B8C1E0]">
                {isNe
                  ? 'कागजी ट्यालीले समग्र कक्षा सङ्ख्या मात्र सुरक्षित गर्छ। यसबाट व्यक्तिगत सहयोग सूची बनाइँदैन।'
                  : 'Paper tally stores anonymous class totals only and never creates individual help assignments.'}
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
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 text-sm font-bold"
                    />
                  </label>
                ))}
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold cursor-pointer"
              >
                {isNe ? 'ट्याली सुरक्षित गर्नुहोस्' : 'Save Anonymous Paper Tally'}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      {/* Finished / Live Results with Lightweight Animated Bar + Donut Chart */}
      {summary && (summary.respondedCount > 0 || isCompleted) ? (
        <section
          aria-label={isNe ? 'बुझाइ नतिजा' : 'Reported understanding results'}
          className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#161736] dark:text-white m-0">
                {activeSession?.title || (isNe ? 'बुझाइ सारांश' : 'Class Pulse Results')}
              </h3>
              <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0 mt-0.5">
                {summary.respondedCount > 0
                  ? `${summary.respondedCount}/${summary.totalRoster} ${isNe ? 'उत्तर प्राप्त' : 'responded'} • ${summary.missingCount} ${isNe ? 'रेकर्ड नभएको' : 'not captured'} • ${isNe ? 'विद्यार्थीले बताएको बुझाइ' : 'Reported understanding (ungraded)'}`
                  : isNe
                    ? 'विद्यार्थीको प्रतिक्रिया पर्खिँदैछ।'
                    : 'Waiting for student responses.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setProjectionSafe((v) => !v)}
              aria-pressed={projectionSafe}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                projectionSafe
                  ? 'bg-[#0D1235] text-white border-transparent'
                  : 'border-[#E2E6F8] dark:border-[#252E63]'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              {isNe ? 'प्रोजेक्टर-सुरक्षित दृश्य' : 'Projection-Safe View'}
            </button>
          </div>

          {projectionView?.suppressedSmallGroups ? (
            <div className="text-xs text-[#59627A] dark:text-[#B8C1E0] bg-[#F7F8FF] dark:bg-[#0D1235] px-3 py-2 rounded-lg">
              {isNe
                ? 'प्रोजेक्टर-सुरक्षित दृश्य सक्रिय छ: विद्यार्थीको नाम, कार्ड नम्बर र ३ भन्दा कम सङ्ख्या भएका समूह लुकाइएका छन्।'
                : 'Projection-Safe View: student names, card numbers, and groups under 3 learners are hidden.'}
            </div>
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 space-y-3">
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
                    <div className="h-3.5 w-full rounded-full bg-[#EEF0FF] dark:bg-[#18204D] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${meta.bar}`}
                        style={{ width: `${Math.max(pct, (bar.count ?? 0) > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center justify-between text-xs font-semibold text-[#59627A] dark:text-[#B8C1E0] pt-1 border-t border-[#E2E6F8] dark:border-[#252E63]">
                <span>{isNe ? 'रेकर्ड नभएको' : 'Missing / Not captured'}</span>
                <span>
                  {summary.missingCount} / {summary.totalRoster}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <DonutSummaryChart
                bars={projectionSafe ? projectionView.bars : summary.bars}
                totalResponded={summary.respondedCount}
                isNe={isNe}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#F7F8FF] dark:bg-[#0D1235] border border-[#E2E6F8] dark:border-[#252E63] p-4 space-y-1.5">
            <p className="text-sm font-bold text-[#161736] dark:text-white m-0">
              {isNe ? summary.summaryNe : summary.summaryEn}
            </p>
            <p className="text-xs sm:text-sm text-[#6941D9] dark:text-[#22D3EE] font-semibold m-0">
              <strong>{isNe ? 'सुझाइएको कदम:' : 'Recommended action:'}</strong>{' '}
              {isNe ? summary.recommendedActionNe : summary.recommendedActionEn}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => handleRecordTeacherAction('explain_again')}
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              {isNe ? 'फेरि बुझाउनुहोस्' : 'Explain Again'}
            </button>
            <button
              type="button"
              onClick={() => handleRecordTeacherAction('show_another_example')}
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs sm:text-sm font-bold cursor-pointer"
            >
              {isNe ? 'अर्को उदाहरण दिनुहोस्' : 'Give Another Example'}
            </button>
            <button
              type="button"
              onClick={() => handleRecordTeacherAction('check_privately')}
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              {isNe ? 'सहयोग अनुरोध हेर्नुहोस्' : 'View Help Requests'}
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
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              {isNe ? 'फेरि सोध्नुहोस् (चरण २)' : 'Ask Again'}
            </button>
          </div>

          {showPrivateList && !projectionSafe ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20 p-4 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wide text-rose-900 dark:text-[#F87171]">
                {isNe
                  ? 'गोप्य शिक्षक सूची — सहयोग मागेका विद्यार्थी'
                  : 'Private Teacher Follow-Up List'}
              </div>
              {summary.helpRequestEnrolmentIds.length === 0 ? (
                <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">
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
                        className="rounded-lg bg-white dark:bg-[#111638] border border-[#E2E6F8] dark:border-[#252E63] px-3 py-2 flex items-center gap-2.5 text-xs"
                      >
                        <span className="font-bold">{st.fullName}</span>
                        {onNavigateEmbedded ? (
                          <button
                            type="button"
                            onClick={() => onNavigateEmbedded('sathi', { sessionId: activeSession.id })}
                            className="text-[#6941D9] dark:text-[#22D3EE] font-bold underline cursor-pointer"
                          >
                            {isNe ? 'सिकाऔँ साथी' : 'Sikau Sathi'}
                          </button>
                        ) : (
                          <Link
                            href={`/teacher/sathi/?sessionId=${encodeURIComponent(activeSession.id)}`}
                            className="text-[#6941D9] dark:text-[#22D3EE] font-bold underline"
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

          {roundComparison ? (
            <div className="rounded-xl border border-[#6941D9]/30 dark:border-[#8B5CF6]/40 bg-[#6941D9]/6 dark:bg-[#8B5CF6]/12 p-4 space-y-2">
              <div className="text-xs font-extrabold text-[#6941D9] dark:text-[#22D3EE]">
                {isNe
                  ? `बताइएको बुझाइ तुलना — चरण ${parentSession.roundNumber || 1} र चरण ${activeSession.roundNumber || 2}`
                  : `Reported Understanding — Round ${parentSession.roundNumber || 1} vs Round ${activeSession.roundNumber || 2}`}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-white dark:bg-[#111638] rounded-lg p-3 border border-[#E2E6F8] dark:border-[#252E63]">
                  <div className="font-bold">Round {parentSession.roundNumber || 1}</div>
                  <div>
                    Understood: {roundComparison.round1.counts.A}/{roundComparison.round1.respondedCount} answered (
                    {roundComparison.round1.understoodPctOfResponded}%) · {roundComparison.round1.counts.A}/
                    {roundComparison.round1.totalRoster} class ({roundComparison.round1.understoodPctOfRoster}%)
                  </div>
                </div>
                <div className="bg-white dark:bg-[#111638] rounded-lg p-3 border border-[#E2E6F8] dark:border-[#252E63]">
                  <div className="font-bold">Round {activeSession.roundNumber || 2}</div>
                  <div>
                    Understood: {roundComparison.round2.counts.A}/{roundComparison.round2.respondedCount} answered (
                    {roundComparison.round2.understoodPctOfResponded}%) · {roundComparison.round2.counts.A}/
                    {roundComparison.round2.totalRoster} class ({roundComparison.round2.understoodPctOfRoster}%)
                  </div>
                </div>
              </div>
              {roundComparison.matched ? (
                <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">
                  {isNe
                    ? `दुवै चरणमा उत्तर दिएका ${roundComparison.matched.matchedCount} विद्यार्थीमध्ये ${roundComparison.matched.shiftedToUnderstood} जनाले अब बुझेको बताएका छन्।`
                    : `Matched learners (${roundComparison.matched.matchedCount} who responded in both rounds): ${roundComparison.matched.understoodBefore} -> ${roundComparison.matched.understoodAfter} reported understanding (+${roundComparison.matched.shiftedToUnderstood} shifted).`}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* FULLSCREEN CLASSROOM PROJECTION MODE (Strictly anonymous — zero student names/answers!) */}
      {projectionOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isNe ? 'कक्षाकोठा प्रोजेक्सन मोड' : 'Classroom Projection Mode'}
          className="fixed inset-0 z-50 bg-[#080B27] text-white flex flex-col justify-between p-5 sm:p-10 overflow-y-auto"
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 10% 10%, rgba(147,51,234,0.35) 0%, transparent 45%), radial-gradient(circle at 90% 90%, rgba(37,99,235,0.3) 0%, transparent 48%)',
          }}
        >
          {/* Top Projection Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-xs font-bold text-[#C4B5FD]">
              <Monitor className="w-4 h-4" aria-hidden="true" />
              <span>{isNe ? 'कक्षाकोठा प्रोजेक्सन · व्यक्तिगत विवरण लुकाइएको छ' : 'Classroom Projection · Student identities hidden'}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleBrowserFullscreen}
                className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
                <span>{isNe ? 'पूरा स्क्रिन' : 'Fullscreen'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProjectionOpen(false);
                  setCountdownRunning(false);
                }}
                aria-label={isNe ? 'प्रोजेक्सन बन्द गर्नुहोस्' : 'Close projection'}
                className="min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>{isNe ? 'बन्द गर्नुहोस्' : 'Close'}</span>
              </button>
            </div>
          </div>

          {/* Prompt + 4 Large Meaning Tiles */}
          <div className="max-w-5xl w-full mx-auto my-auto py-6 space-y-8">
            <div className="text-center space-y-2">
              <div className="text-sm uppercase tracking-widest font-bold text-[#22D3EE]">
                {topicInput.trim() || activeSession?.title || (isNe ? 'कक्षा बुझाइ जाँच' : 'Class Understanding Check')}
              </div>
              <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white m-0">
                {isNe ? 'आजको पाठ कस्तो लाग्यो? कार्ड देखाउनुहोस्' : 'How is this lesson going? Hold up your card'}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              {CHOICE_META.map((item) => {
                const leg = activeLegend?.choices?.[item.code] || UNDERSTANDING_LEGEND_V1.choices[item.code];
                return (
                  <div
                    key={item.code}
                    className="rounded-2xl border border-white/15 bg-[#111638]/90 p-5 sm:p-6 flex items-center gap-4 shadow-lg"
                  >
                    <span
                      className={`w-12 h-12 rounded-2xl ${item.dot} text-[#080B27] font-extrabold text-2xl flex items-center justify-center shrink-0`}
                    >
                      {item.code}
                    </span>
                    <div className="min-w-0">
                      <div className="text-lg sm:text-2xl font-extrabold text-white">
                        {isNe ? leg.labelNe : leg.labelEn}
                      </div>
                      <div className="text-sm text-[#B8C1E0]">
                        {isNe ? leg.labelEn : leg.labelNe}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Total Participation & Optional Countdown (NO names or breakdown!) */}
          <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4">
            <div>
              <div className="text-xs uppercase tracking-wider font-bold text-[#B8C1E0]">
                {isNe ? 'कुल सहभागिता' : 'Total Participation'}
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                {(summary?.respondedCount || 0) > 0
                  ? `${summary.respondedCount} / ${summary.totalRoster || roster.length} ${isNe ? 'जनाले देखाए' : 'Responded'}`
                  : isNe
                    ? 'विद्यार्थीको प्रतिक्रिया पर्खिँदैछ।'
                    : 'Waiting for student responses.'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-lg font-mono font-extrabold bg-[#111638] border border-[#252E63] px-3.5 py-2 rounded-xl">
                <Clock className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
                {cdMin}:{cdSec}
              </span>
              {[30, 60, 120].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setCountdownRunning(false);
                    setCountdownSeconds(sec);
                  }}
                  className="min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                >
                  {sec}s
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCountdownRunning((r) => !r)}
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs font-bold cursor-pointer"
              >
                {countdownRunning ? (isNe ? 'रोक्नुहोस्' : 'Pause') : isNe ? 'सुरु' : 'Start Timer'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
