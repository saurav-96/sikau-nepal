'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PortalShell from '@/components/layout/PortalShell';
import StatusBanner from '@/components/layout/StatusBanner';
import RosterImportModal from '@/components/school/RosterImportModal';
import TransferManager from '@/components/school/TransferManager';
import IntegrationSettings from '@/components/school/IntegrationSettings';
import { useAuth } from '@/components/providers/AppProviders';
import { useI18n } from '@/lib/i18n';
import {
  LayoutDashboard,
  BookOpen,
  Users,
  GraduationCap,
  ClipboardList,
  QrCode,
  ArrowRightLeft,
  History,
  Settings,
  BarChart3,
  Search,
  Plus,
  Archive,
  Pencil,
  Upload,
  KeyRound,
  Printer,
  RefreshCw,
  Copy,
  CheckCircle2,
  XCircle,
  Ban,
} from 'lucide-react';

export default function SchoolWorkspace({ embedded = false }) {
  const { user, loading: authLoading } = useAuth();
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // School data state
  const [overview, setOverview] = useState(null);
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [termResults, setTermResults] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [auditEvents, setAuditEvents] = useState([]);
  const [corrections, setCorrections] = useState([]);

  // Modals & inline editors
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  // Class CRUD form
  const [className, setClassName] = useState('');
  const [classGrade, setClassGrade] = useState('6');
  const [classSection, setClassSection] = useState('B');
  const [classYear, setClassYear] = useState('2082');
  const [editingClassId, setEditingClassId] = useState(null);

  // Teacher assignment drafts: membershipId -> { classIds, subjectIds }
  const [teacherDrafts, setTeacherDrafts] = useState({});

  // Student enrolment / edit form
  const [stName, setStName] = useState('');
  const [stClassId, setStClassId] = useState('');
  const [stRoll, setStRoll] = useState('');
  const [stBirthYear, setStBirthYear] = useState('2014');
  const [stAlias, setStAlias] = useState('');
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [issuedInvite, setIssuedInvite] = useState(null);

  // Term result form
  const [resLearnerId, setResLearnerId] = useState('');
  const [resTermName, setResTermName] = useState('First Term');
  const [resSubjectName, setResSubjectName] = useState('Mathematics');
  const [resYear, setResYear] = useState('2082');
  const [resMarks, setResMarks] = useState('');
  const [resMaxMarks, setResMaxMarks] = useState('100');
  const [resVerified, setResVerified] = useState(true);

  // Search, filter & pagination controls
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherStatusFilter, setTeacherStatusFilter] = useState('all');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('all');
  const [studentPage, setStudentPage] = useState(0);
  const [resultSearch, setResultSearch] = useState('');
  const [credSearch, setCredSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');

  // Reissued QR alert
  const [reissuedQr, setReissuedQr] = useState(null);

  // Emit safe postMessage resize height when embedded inside a partner ERP iframe
  useEffect(() => {
    if (!embedded || typeof window === 'undefined' || window.parent === window) return;
    const sendHeight = () => {
      try {
        const h = document.documentElement.scrollHeight;
        window.parent.postMessage({ type: 'sikau:resize', height: h }, window.location.origin);
      } catch {
        // Ignore cross-origin parent errors
      }
    };
    sendHeight();
    const id = setInterval(sendHeight, 900);
    return () => clearInterval(id);
  }, [embedded, activeTab, classes.length, students.length, teachers.length]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ovRes, clsRes, tRes, stRes, rRes, cRes, aRes, corrRes] = await Promise.all([
        fetch('/api/school/overview', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/school/classes', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/school/teachers', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/school/students', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/school/results', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/school/credentials', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/school/audit?limit=50', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/student/corrections', { credentials: 'same-origin', cache: 'no-store' }),
      ]);

      const ovJson = await ovRes.json();
      if (!ovRes.ok) {
        setError(ovJson.message || (isNe ? 'विद्यालय डेटा लोड हुन सकेन।' : 'Failed to load school workspace.'));
        return;
      }

      const [clsJson, tJson, stJson, rJson, cJson, aJson, corrJson] = await Promise.all([
        clsRes.json(),
        tRes.json(),
        stRes.json(),
        rRes.json(),
        cRes.json(),
        aRes.json(),
        corrRes.json(),
      ]);

      setOverview(ovJson);
      const clsList = Array.isArray(clsJson.classes) ? clsJson.classes : [];
      setClasses(clsList);
      setTeachers(Array.isArray(tJson.teachers) ? tJson.teachers : []);
      const stList = Array.isArray(stJson.students) ? stJson.students : [];
      setStudents(stList);
      setTermResults(Array.isArray(rJson.results) ? rJson.results : []);
      setCredentials(Array.isArray(cJson.credentials) ? cJson.credentials : []);
      setAuditEvents(Array.isArray(aJson.events) ? aJson.events : []);
      setCorrections(Array.isArray(corrJson.requests) ? corrJson.requests : []);

      const firstActiveClass = clsList.find((c) => !c.archivedAt);
      if (firstActiveClass && !stClassId) {
        setStClassId(firstActiveClass.id);
      }
      const firstActiveStudent = stList.find((s) => s.status === 'active');
      if (firstActiveStudent && !resLearnerId) {
        setResLearnerId(firstActiveStudent.learnerId);
      }
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि। पुनः प्रयास गर्नुहोस्।' : 'Network error loading school workspace.');
    } finally {
      setLoading(false);
    }
  }, [isNe, stClassId, resLearnerId]);

  useEffect(() => {
    if (!authLoading && user && user.role === 'school') {
      loadAll();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user, loadAll]);

  // --- Handlers ---
  const handleSaveClass = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!className.trim() || !classGrade.trim()) return;

    const method = editingClassId ? 'PATCH' : 'POST';
    const body = editingClassId
      ? { classId: editingClassId, name: className.trim(), grade: classGrade.trim(), section: classSection.trim(), academicYear: classYear.trim() }
      : { name: className.trim(), grade: classGrade.trim(), section: classSection.trim(), academicYear: classYear.trim() };

    const res = await fetch('/api/school/classes', {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Could not save class.');
      return;
    }
    setClassName('');
    setEditingClassId(null);
    setFeedback(editingClassId ? (isNe ? 'कक्षा अद्यावधिक गरियो।' : 'Class updated.') : isNe ? 'नयाँ कक्षा सिर्जना गरियो।' : 'Class created.');
    await loadAll();
  };

  const handleArchiveClass = async (cls) => {
    const ok = window.confirm(
      isNe
        ? `के तपाईं "${cls.name}" कक्षा अभिलेख (archive) गर्न चाहनुहुन्छ? शिक्षक तोकिएको हट्नेछ।`
        : `Archive class "${cls.name}"? Active teacher assignments for this class will be deactivated.`
    );
    if (!ok) return;
    setError('');
    setFeedback('');
    const res = await fetch(`/api/school/classes?classId=${encodeURIComponent(cls.id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Could not archive class.');
      return;
    }
    setFeedback(isNe ? 'कक्षा अभिलेख (archived) गरियो।' : 'Class archived.');
    await loadAll();
  };

  const getTeacherDraft = (t) => {
    if (teacherDrafts[t.membershipId]) return teacherDrafts[t.membershipId];
    const currentClassIds = [...new Set((t.assignments || []).map((a) => a.classId))];
    const currentSubjectIds = [...new Set((t.assignments || []).map((a) => a.subjectId))];
    return { classIds: currentClassIds, subjectIds: currentSubjectIds };
  };

  const toggleTeacherClass = (t, classId) => {
    const d = getTeacherDraft(t);
    const next = d.classIds.includes(classId)
      ? d.classIds.filter((id) => id !== classId)
      : [...d.classIds, classId];
    setTeacherDrafts((prev) => ({ ...prev, [t.membershipId]: { ...d, classIds: next } }));
  };

  const toggleTeacherSubject = (t, subjectId) => {
    const d = getTeacherDraft(t);
    const next = d.subjectIds.includes(subjectId)
      ? d.subjectIds.filter((id) => id !== subjectId)
      : [...d.subjectIds, subjectId];
    setTeacherDrafts((prev) => ({ ...prev, [t.membershipId]: { ...d, subjectIds: next } }));
  };

  const handleTeacherAction = async (t, action) => {
    setError('');
    setFeedback('');
    if (action === 'revoke' || action === 'reject') {
      const ok = window.confirm(
        action === 'revoke'
          ? isNe
            ? `के तपाईं "${t.fullName}" को पहुँच तुरुन्त खारेज गर्न चाहनुहुन्छ? यो अर्को अनुरोधमै लागू हुन्छ।`
            : `Revoke access for ${t.fullName}? This takes effect on their very next online request.`
          : isNe
            ? `के तपाईं "${t.fullName}" को अनुरोध अस्वीकार गर्न चाहनुहुन्छ?`
            : `Reject teacher request from ${t.fullName}?`
      );
      if (!ok) return;
    }

    const d = getTeacherDraft(t);
    const res = await fetch('/api/school/teachers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        membershipId: t.membershipId,
        action,
        classIds: d.classIds,
        subjectIds: d.subjectIds,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Teacher review action failed.');
      return;
    }
    setFeedback(
      isNe
        ? `${t.fullName} को स्थिति अद्यावधिक गरियो (${action})।`
        : `Updated teacher ${t.fullName} (${action}).`
    );
    await loadAll();
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!stName.trim() || !stClassId) return;

    const method = editingStudentId ? 'PATCH' : 'POST';
    const body = editingStudentId
      ? {
          learnerId: editingStudentId,
          fullName: stName.trim(),
          classId: stClassId,
          rollNumber: stRoll.trim() || undefined,
          birthYear: stBirthYear ? Number(stBirthYear) : undefined,
          localAlias: stAlias.trim() || undefined,
        }
      : {
          fullName: stName.trim(),
          classId: stClassId,
          rollNumber: stRoll.trim() || undefined,
          birthYear: stBirthYear ? Number(stBirthYear) : undefined,
          localAlias: stAlias.trim() || undefined,
        };

    const res = await fetch('/api/school/students', {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Could not save student.');
      return;
    }
    setStName('');
    setStRoll('');
    setStAlias('');
    setEditingStudentId(null);
    setFeedback(editingStudentId ? (isNe ? 'विद्यार्थी विवरण अद्यावधिक गरियो।' : 'Student record updated.') : isNe ? 'नयाँ विद्यार्थी भर्ना गरियो।' : 'Student enrolled.');
    await loadAll();
  };

  const handleArchiveEnrolment = async (st) => {
    const ok = window.confirm(
      isNe
        ? `के तपाईं "${st.fullName}" को भर्ना अभिलेख (archive) गर्न चाहनुहुन्छ?`
        : `Archive enrolment for ${st.fullName}?`
    );
    if (!ok) return;
    setError('');
    const res = await fetch('/api/school/students', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ action: 'archive', enrolmentId: st.id }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Could not archive enrolment.');
      return;
    }
    setFeedback(isNe ? 'भर्ना अभिलेख गरियो।' : 'Enrolment archived.');
    await loadAll();
  };

  const handleIssueInvite = async (st) => {
    setError('');
    setFeedback('');
    const res = await fetch('/api/school/students', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ learnerId: st.learnerId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Could not issue invitation.');
      return;
    }
    setIssuedInvite({
      studentName: st.fullName,
      code: json.invitation?.invitationCode || json.invitation?.code,
      expiresAt: json.invitation?.expiresAt,
    });
  };

  const handleSaveTermResult = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!resLearnerId || !resSubjectName.trim() || !resTermName.trim() || resMarks === '') return;

    const res = await fetch('/api/school/results', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        learnerId: resLearnerId,
        academicYear: resYear.trim() || '2082',
        termName: resTermName.trim(),
        subjectName: resSubjectName.trim(),
        marks: Number(resMarks),
        marksObtained: Number(resMarks),
        maxMarks: Number(resMaxMarks || 100),
        verified: resVerified,
        verificationStatus: resVerified ? 'verified' : 'draft',
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Could not save term result.');
      return;
    }
    setResMarks('');
    setFeedback(isNe ? 'विद्यालय त्रैमासिक नतिजा सुरक्षित गरियो।' : 'School Term Result saved.');
    await loadAll();
  };

  const handleReissueQr = async (cred) => {
    const ok = window.confirm(
      isNe
        ? `के तपाईं ${cred.learnerName} (${cred.learnerRef}) को पुरानो QR खारेज गरी नयाँ QR जारी गर्न चाहनुहुन्छ? पुरानो कार्ड तुरुन्त निष्क्रिय हुनेछ तर स्थायी सन्दर्भ (${cred.learnerRef}) उही रहनेछ।`
        : `Revoke lost QR for ${cred.learnerName} (${cred.learnerRef}) and issue a fresh opaque QR? The old card stops working immediately while ${cred.learnerRef} stays unchanged.`
    );
    if (!ok) return;
    setError('');
    setFeedback('');
    const res = await fetch('/api/school/credentials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ learnerId: cred.learnerId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || 'Could not reissue QR credential.');
      return;
    }
    setReissuedQr({
      learnerName: cred.learnerName,
      learnerRef: cred.learnerRef,
      rawToken: json.credential?.rawToken || json.rawToken,
      tokenPreview: json.credential?.credential?.tokenPreview || json.credential?.tokenPreview,
    });
    await loadAll();
  };

  const handleResolveCorrection = async (c, status) => {
    setError('');
    const note = window.prompt(
      isNe ? 'समाधान टिप्पणी लेख्नुहोस्:' : 'Resolution note for the student:',
      status === 'resolved' ? 'Verified and updated in school register.' : 'Checked against original register; mark confirmed.'
    );
    if (note === null) return;
    const res = await fetch('/api/student/corrections', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ requestId: c.id, status, resolutionNote: note }),
    });
    if (!res.ok) {
      const json = await res.json();
      setError(json.message || 'Could not update correction request.');
      return;
    }
    setFeedback(isNe ? 'सच्याउने अनुरोध अद्यावधिक गरियो।' : 'Correction request updated.');
    await loadAll();
  };

  const copyText = (text) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  };

  if (!authLoading && (!user || user.role !== 'school')) {
    return (
      <PortalShell
        portal="school"
        embedded={embedded}
        standaloneUrl="/school"
        title={isNe ? 'विद्यालय प्रशासक कार्यक्षेत्र' : 'School Admin Workspace'}
      >
        <StatusBanner
          variant="forbidden"
          title={isNe ? 'प्रमाणित विद्यालय प्रशासक साइन इन आवश्यक छ' : 'Verified school admin sign-in required'}
          message={
            isNe
              ? 'यो कार्यक्षेत्र केवल प्रमाणित विद्यालय प्रशासकका लागि हो। कृपया विद्यालय पोर्टलबाट साइन इन गर्नुहोस्।'
              : 'This workspace is restricted to verified school administrators. Please sign in through the School tab.'
          }
          action={
            <Link
              href="/login?tab=school"
              className="inline-flex items-center min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-sm font-bold no-underline"
            >
              {isNe ? 'विद्यालय साइन इन' : 'School Sign in'}
            </Link>
          }
        />
      </PortalShell>
    );
  }

  const school = overview?.school || {};
  const subjects = overview?.subjects || [];
  const counts = overview?.counts || {};
  const activeClasses = classes.filter((c) => !c.archivedAt);
  const activeStudents = students.filter((s) => s.status === 'active');

  const filteredTeachers = teachers.filter((t) => {
    const matchesStatus = teacherStatusFilter === 'all' || t.status === teacherStatusFilter;
    const q = teacherSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      String(t.fullName || '').toLowerCase().includes(q) ||
      String(t.email || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const filteredStudents = students.filter((st) => {
    const matchesClass = studentClassFilter === 'all' || st.classId === studentClassFilter;
    const q = studentSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      String(st.fullName || '').toLowerCase().includes(q) ||
      String(st.learnerRef || '').toLowerCase().includes(q) ||
      String(st.localAlias || '').toLowerCase().includes(q);
    return matchesClass && matchesQuery;
  });
  const studentPageSize = 10;
  const totalStudentPages = Math.max(1, Math.ceil(filteredStudents.length / studentPageSize));
  const pagedStudents = filteredStudents.slice(
    studentPage * studentPageSize,
    (studentPage + 1) * studentPageSize
  );

  const filteredResults = termResults.filter((tr) => {
    const q = resultSearch.trim().toLowerCase();
    return (
      !q ||
      String(tr.learnerName || '').toLowerCase().includes(q) ||
      String(tr.learnerRef || '').toLowerCase().includes(q) ||
      String(tr.subjectName || '').toLowerCase().includes(q)
    );
  });

  const filteredCredentials = credentials.filter((c) => {
    const q = credSearch.trim().toLowerCase();
    return (
      !q ||
      String(c.learnerName || '').toLowerCase().includes(q) ||
      String(c.learnerRef || '').toLowerCase().includes(q)
    );
  });

  const filteredAudit = auditEvents.filter((ev) => {
    const q = auditSearch.trim().toLowerCase();
    return (
      !q ||
      String(ev.action || '').toLowerCase().includes(q) ||
      String(ev.actorRole || '').toLowerCase().includes(q) ||
      String(ev.resourceType || '').toLowerCase().includes(q)
    );
  });

  const navItems = [
    { id: 'overview', icon: LayoutDashboard, label: isNe ? 'सारांश' : 'Overview' },
    { id: 'classes', icon: BookOpen, label: isNe ? 'कक्षाहरू' : 'Classes' },
    { id: 'teachers', icon: Users, label: isNe ? 'शिक्षकहरू' : 'Teachers', badge: counts.pendingTeachers },
    { id: 'students', icon: GraduationCap, label: isNe ? 'विद्यार्थी' : 'Students' },
    { id: 'results', icon: ClipboardList, label: isNe ? 'त्रैमासिक अङ्क' : 'Academic Records' },
    { id: 'credentials', icon: QrCode, label: isNe ? 'ID कार्ड' : 'ID Cards' },
    { id: 'transfers', icon: ArrowRightLeft, label: isNe ? 'स्थानान्तरण' : 'Transfers', badge: counts.pendingTransfers },
    { id: 'reports', icon: BarChart3, label: isNe ? 'प्रतिवेदन' : 'Reports' },
    { id: 'audit', icon: History, label: isNe ? 'गतिविधि लग' : 'School Settings & Log' },
    { id: 'integration', icon: Settings, label: isNe ? 'एकीकरण' : 'Integration' },
  ];

  return (
    <PortalShell
      portal="school"
      embedded={embedded}
      standaloneUrl="/school"
      title={school.name || (isNe ? 'विद्यालय कार्यक्षेत्र' : 'School Admin Workspace')}
      subtitle={
        school.iemisCode
          ? `IEMIS ${school.iemisCode} · ${school.campusName || ''} · ${school.municipality || ''}`
          : user?.schoolName || ''
      }
      navItems={navItems}
      activeNav={activeTab}
      onSelectNav={(id) => {
        setActiveTab(id);
        setError('');
        setFeedback('');
      }}
      headerActions={
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#111638] text-xs sm:text-sm font-bold cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>{isNe ? 'रिफ्रेस' : 'Refresh'}</span>
        </button>
      }
      statusBanner={
        error ? (
          <StatusBanner variant="error" message={error} onRetry={loadAll} />
        ) : feedback ? (
          <StatusBanner variant="success" message={feedback} />
        ) : loading ? (
          <StatusBanner variant="loading" message={isNe ? 'विद्यालय डेटा लोड हुँदैछ...' : 'Loading school data...'} />
        ) : null
      }
    >
      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              { labelEn: 'Active Classes', labelNe: 'सक्रिय कक्षा', value: counts.classes ?? activeClasses.length, tab: 'classes' },
              { labelEn: 'Enrolled Students', labelNe: 'भर्ना विद्यार्थी', value: counts.students ?? activeStudents.length, tab: 'students' },
              { labelEn: 'Pending Teachers', labelNe: 'स्वीकृति बाँकी शिक्षक', value: counts.pendingTeachers ?? 0, tab: 'teachers' },
              { labelEn: 'Pending Transfers', labelNe: 'बाँकी स्थानान्तरण', value: counts.pendingTransfers ?? 0, tab: 'transfers' },
            ].map((kpi) => (
              <button
                key={kpi.labelEn}
                type="button"
                onClick={() => setActiveTab(kpi.tab)}
                className="text-left rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4 hover:border-[#6941D9] transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {isNe ? kpi.labelNe : kpi.labelEn}
                </div>
                <div className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#161736] dark:text-white">
                  {kpi.value}
                </div>
              </button>
            ))}
          </div>

          {/* Open student correction requests */}
          <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3">
            <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
              {isNe ? 'विद्यार्थी विवरण सच्याउने अनुरोधहरू' : 'Student Record Correction Requests'}
            </h2>
            {corrections.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {isNe ? 'कुनै खुला सच्याउने अनुरोध छैन।' : 'No correction requests right now.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {corrections.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <div className="font-bold text-[#161736] dark:text-white">
                        {c.learnerName || c.learnerId} ({c.learnerRef || '—'}) · {c.targetType || c.fieldName}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{c.description || c.details}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold uppercase bg-slate-100 dark:bg-slate-800">
                        {c.status}
                      </span>
                      {c.status === 'open' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleResolveCorrection(c, 'resolved')}
                            className="min-h-[36px] px-3 rounded-lg bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs font-bold cursor-pointer"
                          >
                            {isNe ? 'समाधान' : 'Resolve'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResolveCorrection(c, 'rejected')}
                            className="min-h-[36px] px-3 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
                          >
                            {isNe ? 'अस्वीकार' : 'Reject'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: CLASSES CRUD */}
      {activeTab === 'classes' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveClass}
            className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-3"
          >
            <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
              {editingClassId ? (isNe ? 'कक्षा सम्पादन गर्नुहोस्' : 'Edit Class') : isNe ? 'नयाँ कक्षा थप्नुहोस्' : 'Create New Class'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="cls-name" className="block text-xs font-bold mb-1">{isNe ? 'कक्षाको नाम' : 'Class Name'}</label>
                <input
                  id="cls-name"
                  type="text"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Grade 6 - Section B"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
              <div>
                <label htmlFor="cls-grade" className="block text-xs font-bold mb-1">{isNe ? 'तह / कक्षा' : 'Grade'}</label>
                <input
                  id="cls-grade"
                  type="text"
                  required
                  value={classGrade}
                  onChange={(e) => setClassGrade(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
              <div>
                <label htmlFor="cls-sec" className="block text-xs font-bold mb-1">{isNe ? 'सेक्सन' : 'Section'}</label>
                <input
                  id="cls-sec"
                  type="text"
                  value={classSection}
                  onChange={(e) => setClassSection(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
              <div>
                <label htmlFor="cls-yr" className="block text-xs font-bold mb-1">{isNe ? 'शैक्षिक वर्ष' : 'Academic Year'}</label>
                <input
                  id="cls-yr"
                  type="text"
                  value={classYear}
                  onChange={(e) => setClassYear(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{editingClassId ? (isNe ? 'परिवर्तन सुरक्षित गर्नुहोस्' : 'Update class') : isNe ? 'कक्षा थप्नुहोस्' : 'Create class'}</span>
              </button>
              {editingClassId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingClassId(null);
                    setClassName('');
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] text-sm font-bold cursor-pointer"
                >
                  {isNe ? 'रद्द गर्नुहोस्' : 'Cancel'}
                </button>
              )}
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {classes.map((cls) => (
              <div
                key={cls.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                  cls.archivedAt
                    ? 'border-[#E0E5F6] dark:border-[#252E63] bg-[#EEF1FC] dark:bg-[#0D1235] opacity-75'
                    : 'border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-[#161736] dark:text-white">{cls.name}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Grade {cls.grade} · Section {cls.section} · {cls.academicYear}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#22D3EE]">
                    {cls.archivedAt ? (isNe ? 'अभिलेखित' : 'Archived') : `${cls.studentCount ?? 0} ${isNe ? 'विद्यार्थी' : 'students'}`}
                  </span>
                </div>

                {!cls.archivedAt && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingClassId(cls.id);
                        setClassName(cls.name);
                        setClassGrade(cls.grade);
                        setClassSection(cls.section);
                        setClassYear(cls.academicYear);
                      }}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg border border-[#DCE1F7] dark:border-[#252E63] text-xs font-bold cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isNe ? 'सम्पादन' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchiveClass(cls)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isNe ? 'अभिलेख गर्नुहोस्' : 'Archive'}</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: TEACHER REQUESTS & ASSIGNMENTS */}
      {activeTab === 'teachers' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                placeholder={isNe ? 'शिक्षकको नाम वा इमेल खोज्नुहोस्...' : 'Search teacher name or email...'}
                aria-label={isNe ? 'शिक्षक खोज्नुहोस्' : 'Search teachers'}
                className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'pending', 'approved', 'revoked'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTeacherStatusFilter(st)}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border uppercase cursor-pointer ${
                    teacherStatusFilter === st
                      ? 'bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-white border-transparent'
                      : 'bg-white dark:bg-[#111638] border-[#E2E6F8] dark:border-[#252E63]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {filteredTeachers.length === 0 ? (
            <StatusBanner variant="empty" message={isNe ? 'कुनै शिक्षक सदस्यता भेटिएन।' : 'No matching teacher memberships found.'} />
          ) : (
            filteredTeachers.map((t) => {
              const draft = getTeacherDraft(t);
              return (
                <section
                  key={t.membershipId}
                  className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-extrabold text-base text-[#161736] dark:text-white">{t.fullName}</h2>
                      <div className="text-xs text-slate-600 dark:text-slate-300">{t.email}</div>
                      {t.requestedClasses?.length > 0 && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {isNe ? 'अनुरोध गरिएका कक्षा:' : 'Requested:'} {t.requestedClasses.join(', ')} ({(t.requestedSubjects || []).join(', ')})
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                        t.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                          : t.status === 'pending'
                            ? 'bg-amber-100 text-amber-950 dark:bg-amber-900/40 dark:text-amber-200'
                            : 'bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-200'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>

                  {/* Class & Subject Assignment checkboxes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl bg-[#F4F6FD] dark:bg-[#18204D] p-3.5 border border-[#E0E5F6] dark:border-[#252E63]">
                    <div>
                      <div className="text-xs font-bold mb-2">{isNe ? 'तोकिएका कक्षाहरू:' : 'Assigned classes:'}</div>
                      <div className="flex flex-wrap gap-2">
                        {activeClasses.map((cls) => (
                          <label
                            key={cls.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111638] border border-[#DCE1F7] dark:border-[#252E63] text-xs font-semibold cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={draft.classIds.includes(cls.id)}
                              onChange={() => toggleTeacherClass(t, cls.id)}
                            />
                            <span>{cls.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-bold mb-2">{isNe ? 'तोकिएका विषयहरू:' : 'Assigned subjects:'}</div>
                      <div className="flex flex-wrap gap-2">
                        {subjects.map((subj) => (
                          <label
                            key={subj.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111638] border border-[#DCE1F7] dark:border-[#252E63] text-xs font-semibold cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={draft.subjectIds.includes(subj.id)}
                              onChange={() => toggleTeacherSubject(t, subj.id)}
                            />
                            <span>{isNe ? subj.nameNe || subj.nameEn : subj.nameEn}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {t.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleTeacherAction(t, 'approve')}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>{isNe ? 'स्वीकृत गरी कक्षा तोक्नुहोस्' : 'Approve & Assign'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTeacherAction(t, 'reject')}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          <span>{isNe ? 'अस्वीकार' : 'Reject'}</span>
                        </button>
                      </>
                    )}
                    {t.status === 'approved' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleTeacherAction(t, 'update_assignments')}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#0D1235] dark:bg-[#18204D] hover:brightness-110 text-white text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          <span>{isNe ? 'कक्षा असाइनमेन्ट सुरक्षित गर्नुहोस्' : 'Save Assignments'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTeacherAction(t, 'revoke')}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          <Ban className="w-4 h-4" aria-hidden="true" />
                          <span>{isNe ? 'पहुँच खारेज गर्नुहोस्' : 'Revoke Access'}</span>
                        </button>
                      </>
                    )}
                    {(t.status === 'revoked' || t.status === 'rejected') && (
                      <button
                        type="button"
                        onClick={() => handleTeacherAction(t, 'approve')}
                        className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white text-xs sm:text-sm font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>{isNe ? 'पुनः स्वीकृत गर्नुहोस्' : 'Re-approve Teacher'}</span>
                      </button>
                    )}
                  </div>
                </section>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: STUDENTS & ENROLMENT */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          {issuedInvite && (
            <div className="rounded-2xl border-2 border-[#6941D9] bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 p-4 space-y-2">
              <div className="text-sm font-extrabold text-[#6941D9] dark:text-[#22D3EE]">
                {isNe
                  ? `${issuedInvite.studentName} का लागि एकपटकको सक्रियता निमन्त्रणा कोड:`
                  : `Expiring single-use activation code for ${issuedInvite.studentName}:`}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D1235] border border-[#6941D9]/35 dark:border-[#8B5CF6]/45 font-mono text-sm font-bold select-all">
                  {issuedInvite.code}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(issuedInvite.code)}
                  className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-[#0D1235] text-white text-xs font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isNe ? 'कपी गर्नुहोस्' : 'Copy'}</span>
                </button>
              </div>
              {issuedInvite.expiresAt && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {isNe ? 'म्याद:' : 'Expires:'} {new Date(issuedInvite.expiresAt).toLocaleString()}
                </div>
              )}
            </div>
          )}

          {/* Enrol / Edit student form + CSV Import trigger */}
          <form
            onSubmit={handleSaveStudent}
            className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
                {editingStudentId ? (isNe ? 'विद्यार्थी विवरण सम्पादन' : 'Edit Learner Record') : isNe ? 'नयाँ विद्यार्थी भर्ना' : 'Enrol Student'}
              </h2>
              <button
                type="button"
                onClick={() => setCsvModalOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#0D1235] dark:bg-[#18204D] hover:brightness-110 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
                <span>{isNe ? 'रोस्टर CSV आयात' : 'Import Roster CSV'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2">
                <label htmlFor="st-fullname" className="block text-xs font-bold mb-1">{isNe ? 'पूरा नाम' : 'Full Name'}</label>
                <input
                  id="st-fullname"
                  type="text"
                  required
                  value={stName}
                  onChange={(e) => setStName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
              <div>
                <label htmlFor="st-cls" className="block text-xs font-bold mb-1">{isNe ? 'कक्षा' : 'Class'}</label>
                <select
                  id="st-cls"
                  value={stClassId}
                  onChange={(e) => setStClassId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                >
                  {activeClasses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="st-roll" className="block text-xs font-bold mb-1">{isNe ? 'रोल नं.' : 'Roll No.'}</label>
                <input
                  id="st-roll"
                  type="text"
                  value={stRoll}
                  onChange={(e) => setStRoll(e.target.value)}
                  placeholder="25"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
              <div>
                <label htmlFor="st-byear" className="block text-xs font-bold mb-1">{isNe ? 'जन्म वर्ष' : 'Birth Year'}</label>
                <input
                  id="st-byear"
                  type="number"
                  value={stBirthYear}
                  onChange={(e) => setStBirthYear(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{editingStudentId ? (isNe ? 'अद्यावधिक गर्नुहोस्' : 'Save changes') : isNe ? 'भर्ना गर्नुहोस्' : 'Enrol learner'}</span>
              </button>
              {editingStudentId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingStudentId(null);
                    setStName('');
                    setStRoll('');
                    setStAlias('');
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] text-sm font-bold cursor-pointer"
                >
                  {isNe ? 'रद्द गर्नुहोस्' : 'Cancel'}
                </button>
              )}
            </div>
          </form>

          {/* Search & Class Filter + Paginated Roster Table */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={studentSearch}
                onChange={(e) => {
                  setStudentSearch(e.target.value);
                  setStudentPage(0);
                }}
                placeholder={isNe ? 'विद्यार्थीको नाम वा सन्दर्भ खोज्नुहोस्...' : 'Search student name, learner ref, or alias...'}
                aria-label={isNe ? 'विद्यार्थी खोज्नुहोस्' : 'Search students'}
                className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm"
              />
            </div>
            <select
              aria-label={isNe ? 'कक्षा फिल्टर' : 'Filter by class'}
              value={studentClassFilter}
              onChange={(e) => {
                setStudentClassFilter(e.target.value);
                setStudentPage(0);
              }}
              className="min-h-[42px] rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] px-3 text-sm font-semibold"
            >
              <option value="all">{isNe ? 'सबै कक्षा' : 'All classes'}</option>
              {activeClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#E2E6F8] dark:border-[#252E63] flex items-center justify-between text-xs font-bold text-[#59627A] dark:text-[#B8C1E0]">
              <span>{filteredStudents.length} {isNe ? 'विद्यार्थी' : 'students'}</span>
              {totalStudentPages > 1 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={studentPage === 0}
                    onClick={() => setStudentPage((p) => Math.max(0, p - 1))}
                    className="px-2 py-1 rounded border disabled:opacity-40 cursor-pointer"
                  >
                    ‹
                  </button>
                  <span>{studentPage + 1} / {totalStudentPages}</span>
                  <button
                    type="button"
                    disabled={studentPage >= totalStudentPages - 1}
                    onClick={() => setStudentPage((p) => Math.min(totalStudentPages - 1, p + 1))}
                    className="px-2 py-1 rounded border disabled:opacity-40 cursor-pointer"
                  >
                    ›
                  </button>
                </div>
              ) : null}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#18204D] text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4 font-bold">{isNe ? 'विद्यार्थी र स्थायी सन्दर्भ' : 'Learner & Ref'}</th>
                    <th className="py-3 px-3 font-bold">{isNe ? 'कक्षा / रोल' : 'Class / Roll'}</th>
                    <th className="py-3 px-3 font-bold">{isNe ? 'स्थिति' : 'Status'}</th>
                    <th className="py-3 px-4 font-bold">{isNe ? 'कार्यहरू' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0E5F6] dark:divide-[#252E63]">
                  {pagedStudents.map((st) => (
                    <tr key={st.id}>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#161736] dark:text-white">{st.fullName}</div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {st.learnerRef} · Alias {st.localAlias}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div>{st.className}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">Roll #{st.rollNumber}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold uppercase bg-slate-100 dark:bg-slate-800">
                          {st.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {st.status === 'active' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudentId(st.learnerId);
                                  setStName(st.fullName);
                                  setStClassId(st.classId);
                                  setStRoll(st.rollNumber || '');
                                  setStBirthYear(st.birthYear ? String(st.birthYear) : '');
                                  setStAlias(st.localAlias || '');
                                }}
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#DCE1F7] dark:border-[#252E63] text-xs font-bold cursor-pointer"
                              >
                                {isNe ? 'सम्पादन' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleIssueInvite(st)}
                                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#22D3EE] border border-[#6941D9]/25 dark:border-[#8B5CF6]/40 text-xs font-bold cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isNe ? 'निमन्त्रणा' : 'Invite'}</span>
                              </button>
                              <Link
                                href={`/print/passport/${encodeURIComponent(st.learnerId)}`}
                                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-[#0D1235] text-white text-xs font-bold no-underline"
                              >
                                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>ID</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleArchiveEnrolment(st)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
                              >
                                {isNe ? 'अभिलेख' : 'Archive'}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: TERM RESULTS */}
      {activeTab === 'results' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveTermResult}
            className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-extrabold text-[#161736] dark:text-white">
                {isNe ? 'विद्यालय त्रैमासिक विषयगत अङ्क प्रविष्टि' : 'Enter / Verify School Term Result'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {isNe
                  ? 'यी अङ्कहरू "विद्यालय त्रैमासिक नतिजा (School Term Result)" का रूपमा चिन्हित हुन्छन् र कक्षा अभ्यास वा NEB नतिजाभन्दा अलग राखिन्छन्।'
                  : 'Tagged explicitly as School Term Result — kept distinct from classroom practice checks and future NEB records.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2">
                <label htmlFor="res-student" className="block text-xs font-bold mb-1">{isNe ? 'विद्यार्थी' : 'Learner'}</label>
                <select
                  id="res-student"
                  value={resLearnerId}
                  onChange={(e) => setResLearnerId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                >
                  {activeStudents.map((s) => (
                    <option key={s.learnerId} value={s.learnerId}>
                      {s.fullName} ({s.learnerRef})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="res-term" className="block text-xs font-bold mb-1">{isNe ? 'त्रैमासिक' : 'Term'}</label>
                <input
                  id="res-term"
                  type="text"
                  required
                  value={resTermName}
                  onChange={(e) => setResTermName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
              <div>
                <label htmlFor="res-subject" className="block text-xs font-bold mb-1">{isNe ? 'विषय' : 'Subject'}</label>
                <input
                  id="res-subject"
                  type="text"
                  required
                  value={resSubjectName}
                  onChange={(e) => setResSubjectName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
              <div>
                <label htmlFor="res-marks" className="block text-xs font-bold mb-1">{isNe ? 'प्राप्ताङ्क' : 'Marks'}</label>
                <input
                  id="res-marks"
                  type="number"
                  min={0}
                  max={Number(resMaxMarks || 100)}
                  required
                  value={resMarks}
                  onChange={(e) => setResMarks(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
              <div>
                <label htmlFor="res-max" className="block text-xs font-bold mb-1">{isNe ? 'पूर्णाङ्क' : 'Max'}</label>
                <input
                  id="res-max"
                  type="number"
                  min={1}
                  required
                  value={resMaxMarks}
                  onChange={(e) => setResMaxMarks(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold">
                  <span>{isNe ? 'वर्ष:' : 'Year:'}</span>
                  <input
                    type="text"
                    value={resYear}
                    onChange={(e) => setResYear(e.target.value)}
                    className="w-24 min-h-[38px] px-2.5 rounded-lg border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-xs"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resVerified}
                    onChange={(e) => setResVerified(e.target.checked)}
                  />
                  <span>{isNe ? 'प्रमाणित (विद्यार्थी पोर्टलमा देखिने)' : 'Mark as Verified (visible to student)'}</span>
                </label>
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold cursor-pointer"
              >
                {isNe ? 'नतिजा सुरक्षित गर्नुहोस्' : 'Save School Term Result'}
              </button>
            </div>
          </form>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={resultSearch}
              onChange={(e) => setResultSearch(e.target.value)}
              placeholder={isNe ? 'विद्यार्थी वा विषय खोज्नुहोस्...' : 'Search by learner or subject...'}
              aria-label={isNe ? 'नतिजा खोज्नुहोस्' : 'Search academic results'}
              className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm"
            />
          </div>

          <div className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#18204D]">
                    <th className="py-3 px-4 font-bold">{isNe ? 'विद्यार्थी' : 'Learner'}</th>
                    <th className="py-3 px-3 font-bold">{isNe ? 'वर्ष / त्रैमासिक' : 'Year / Term'}</th>
                    <th className="py-3 px-3 font-bold">{isNe ? 'विषय' : 'Subject'}</th>
                    <th className="py-3 px-3 font-bold">{isNe ? 'अङ्क' : 'Marks'}</th>
                    <th className="py-3 px-4 font-bold">{isNe ? 'स्रोत र स्थिति' : 'Source & Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0E5F6] dark:divide-[#252E63]">
                  {filteredResults.map((tr) => (
                    <tr key={tr.id}>
                      <td className="py-3 px-4 font-semibold">{tr.learnerName} ({tr.learnerRef})</td>
                      <td className="py-3 px-3">{tr.academicYear} · {tr.termName}</td>
                      <td className="py-3 px-3">{tr.subjectName}</td>
                      <td className="py-3 px-3 font-mono font-bold">{tr.marksObtained} / {tr.maxMarks}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 mr-1.5">
                          School Term Result
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                          {tr.verificationStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: ID CARDS & QR CREDENTIALS */}
      {activeTab === 'credentials' && (
        <div className="space-y-4">
          {reissuedQr && (
            <div className="rounded-2xl border-2 border-[#6941D9] bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 p-4 space-y-2">
              <div className="text-sm font-extrabold text-[#6941D9] dark:text-[#22D3EE]">
                {isNe
                  ? `${reissuedQr.learnerName} (${reissuedQr.learnerRef}) को नयाँ QR जारी भयो — पुरानो QR तुरुन्त खारेज गरियो!`
                  : `New QR issued for ${reissuedQr.learnerName} (${reissuedQr.learnerRef}) — lost QR revoked immediately!`}
              </div>
              {reissuedQr.rawToken && (
                <div className="flex flex-wrap items-center gap-2">
                  <code className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D1235] border border-[#6941D9]/40 dark:border-[#8B5CF6]/40 font-mono text-xs sm:text-sm font-bold">
                    {reissuedQr.rawToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(reissuedQr.rawToken)}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-[#0D1235] text-white text-xs font-bold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isNe ? 'कपी' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={credSearch}
              onChange={(e) => setCredSearch(e.target.value)}
              placeholder={isNe ? 'विद्यार्थीको नाम वा ID खोज्नुहोस्...' : 'Search ID card by learner name or ref...'}
              aria-label={isNe ? 'ID कार्ड खोज्नुहोस्' : 'Search ID cards'}
              className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm"
            />
          </div>

          <div className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#18204D]">
                    <th className="py-3 px-4 font-bold">{isNe ? 'विद्यार्थी' : 'Learner'}</th>
                    <th className="py-3 px-3 font-bold">{isNe ? 'गोप्य टोकन पूर्वावलोकन' : 'Opaque Token Preview'}</th>
                    <th className="py-3 px-3 font-bold">{isNe ? 'स्थिति' : 'Status'}</th>
                    <th className="py-3 px-4 font-bold">{isNe ? 'कार्यहरू' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0E5F6] dark:divide-[#252E63]">
                  {filteredCredentials.map((cred) => (
                    <tr key={cred.id}>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#161736] dark:text-white">{cred.learnerName}</div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{cred.learnerRef}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs">{cred.tokenPreview}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                            cred.status === 'active'
                              ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200'
                              : 'bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-200'
                          }`}
                        >
                          {cred.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={`/print/passport/${encodeURIComponent(cred.learnerId)}`}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#0D1235] text-white text-xs font-bold no-underline"
                          >
                            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isNe ? 'ID छाप्नुहोस्' : 'Print ID'}</span>
                          </Link>
                          {cred.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => handleReissueQr(cred)}
                              className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg border border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200 text-xs font-bold cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{isNe ? 'हराएको QR पुनः जारी' : 'Reissue Lost QR'}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: TRANSFERS */}
      {activeTab === 'transfers' && (
        <TransferManager classes={classes} onTransferRedeemed={loadAll} />
      )}

      {/* TAB 8: REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#161736] dark:text-white m-0">
                {isNe ? 'विद्यालय सारांश प्रतिवेदन' : 'School Administration Summary Report'}
              </h2>
              <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0 mt-0.5">
                {school.name} · {school.iemisCode ? `IEMIS ${school.iemisCode}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print min-h-[40px] px-4 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              {isNe ? 'प्रतिवेदन प्रिन्ट' : 'Print Summary'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4">
              <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">{isNe ? 'सक्रिय कक्षा' : 'Active Classes'}</div>
              <div className="text-2xl font-extrabold mt-1">{activeClasses.length}</div>
            </div>
            <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4">
              <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">{isNe ? 'स्वीकृत शिक्षक' : 'Approved Teachers'}</div>
              <div className="text-2xl font-extrabold mt-1">{teachers.filter((t) => t.status === 'approved').length}</div>
            </div>
            <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4">
              <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">{isNe ? 'भर्ना विद्यार्थी' : 'Enrolled Students'}</div>
              <div className="text-2xl font-extrabold mt-1">{activeStudents.length}</div>
            </div>
            <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-4">
              <div className="text-xs text-[#59627A] dark:text-[#B8C1E0]">{isNe ? 'प्रमाणित नतिजा' : 'Verified Term Marks'}</div>
              <div className="text-2xl font-extrabold mt-1">{termResults.filter((r) => r.verificationStatus === 'verified').length}</div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: SCHOOL SETTINGS & ACTIVITY LOG */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-2">
            <h2 className="text-base font-extrabold text-[#161736] dark:text-white m-0">
              {isNe ? 'विद्यालय विवरण र सेटिङ' : 'School Profile & Isolation Settings'}
            </h2>
            <p className="text-xs text-[#59627A] dark:text-[#B8C1E0] m-0">
              {school.name} · IEMIS: {school.iemisCode || '—'} · {school.campusName || 'Main Campus'} · {school.municipality || ''}
            </p>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder={isNe ? 'गतिविधि वा प्रयोगकर्ता खोज्नुहोस्...' : 'Filter audit log by action or actor...'}
              aria-label={isNe ? 'गतिविधि खोज्नुहोस्' : 'Filter audit log'}
              className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-[#E2E6F8] dark:border-[#252E63] bg-white dark:bg-[#111638] text-sm"
            />
          </div>

          <div className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] overflow-hidden">
            {filteredAudit.length === 0 ? (
              <div className="p-5">
                <StatusBanner variant="empty" message={isNe ? 'कुनै गतिविधि अभिलेख छैन।' : 'No matching audit events found.'} />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#18204D]">
                      <th className="py-3 px-4 font-bold">{isNe ? 'समय' : 'Time'}</th>
                      <th className="py-3 px-3 font-bold">{isNe ? 'भूमिका' : 'Actor'}</th>
                      <th className="py-3 px-3 font-bold">{isNe ? 'कार्य' : 'Action'}</th>
                      <th className="py-3 px-4 font-bold">{isNe ? 'स्रोत' : 'Resource'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E0E5F6] dark:divide-[#252E63]">
                    {filteredAudit.map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2.5 px-4 text-xs font-mono whitespace-nowrap">
                          {ev.createdAt ? new Date(ev.createdAt).toLocaleString() : '—'}
                        </td>
                        <td className="py-2.5 px-3 uppercase text-xs font-bold">{ev.actorRole}</td>
                        <td className="py-2.5 px-3 font-mono text-xs font-semibold text-[#6941D9] dark:text-[#22D3EE]">
                          {ev.action}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {ev.resourceType} {ev.resourceId ? `(${ev.resourceId})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 9: INTEGRATION SETTINGS */}
      {activeTab === 'integration' && <IntegrationSettings />}

      {/* ROSTER CSV IMPORT MODAL */}
      <RosterImportModal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        classes={classes}
        existingStudents={activeStudents}
        onImported={loadAll}
      />
    </PortalShell>
  );
}
