import { generateOpaqueToken as generateDomainOpaqueToken, hashToken } from '../domain/passport.js';
import { LEGACY_CONFIDENCE_LEGEND_V0, UNDERSTANDING_LEGEND_V1 } from '../domain/understanding.js';

export const DEMO_PASSWORD = 'DemoPass#2026';

export const DEMO_TOKENS = {
  ASHA_ACTIVE: 'SKN-QR-DEMO-ASHA-2026A',
  ASHA_REVOKED: 'SKN-QR-DEMO-ASHA-REVOKED',
  BIKASH_ACTIVE: 'SKN-QR-DEMO-BIKASH-2026A',
  SAMPLE_STUDENT_INVITE: 'SKN-INV-DEMO-S02',
};

const passwordHashCache = new Map();

function randomHex(byteCount = 16) {
  const bytes = new Uint8Array(byteCount);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Secure Web Crypto API (crypto.getRandomValues) is required.');
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeStrEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function sha256Hex(value) {
  return hashToken(String(value ?? ''));
}

function deriveIteratedHash(password, salt, rounds = 1500) {
  let digest = hashToken(`${salt}:${String(password)}`);
  for (let i = 1; i < rounds; i++) {
    digest = hashToken(`${digest}:${salt}`);
  }
  return digest;
}

export function hashPassword(password, saltHex) {
  const salt = saltHex || randomHex(16);
  const cacheKey = `${salt}:${password}`;
  if (passwordHashCache.has(cacheKey)) {
    return passwordHashCache.get(cacheKey);
  }
  const derived = deriveIteratedHash(password, salt, 1500);
  const encoded = `sha256-v1$${salt}$${derived}`;
  if (saltHex) {
    passwordHashCache.set(cacheKey, encoded);
  }
  return encoded;
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'sha256-v1') return false;
  const [, salt, expectedHex] = parts;
  const derived = deriveIteratedHash(password, salt, 1500);
  return timingSafeStrEqual(derived, expectedHex);
}

export function generateOpaqueToken(prefix = 'SKN') {
  return generateDomainOpaqueToken(prefix);
}

export function makeTokenPreview(rawToken) {
  const str = String(rawToken || '');
  if (str.length <= 10) return 'SKN-...';
  return `${str.slice(0, 6)}...${str.slice(-5)}`;
}

export function maskPan(pan) {
  const str = String(pan || '');
  if (str.length <= 4) return '****';
  return `${'*'.repeat(str.length - 4)}${str.slice(-4)}`;
}

export function isoDateOffset(daysOffset = 0, baseDate = new Date()) {
  const d = new Date(baseDate.getTime() + daysOffset * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

const GRADE_6A_PUPILS = [
  { id: 'learner-bikash', ref: 'SKN-LRN-0001', alias: 'S01', roll: '01', name: 'Bikash Gurung', birthYear: 2014, studentUserId: 'user-bikash-student' },
  { id: 'learner-a6-02', ref: 'SKN-LRN-0002', alias: 'S02', roll: '02', name: 'Prakash Shrestha', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-03', ref: 'SKN-LRN-0003', alias: 'S03', roll: '03', name: 'Sunita Maharjan', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-04', ref: 'SKN-LRN-0004', alias: 'S04', roll: '04', name: 'Dipesh Thapa', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-05', ref: 'SKN-LRN-0005', alias: 'S05', roll: '05', name: 'Srijana Karki', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-06', ref: 'SKN-LRN-0006', alias: 'S06', roll: '06', name: 'Rohan Adhikari', birthYear: 2014, studentUserId: null },
  { id: 'learner-asha', ref: 'SKN-LRN-0007', alias: 'S07', roll: '07', name: 'Asha Tamang', birthYear: 2014, studentUserId: 'user-asha-student' },
  { id: 'learner-a6-08', ref: 'SKN-LRN-0008', alias: 'S08', roll: '08', name: 'Manish Basnet', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-09', ref: 'SKN-LRN-0009', alias: 'S09', roll: '09', name: 'Kabita Poudel', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-10', ref: 'SKN-LRN-0010', alias: 'S10', roll: '10', name: 'Suman Lama', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-11', ref: 'SKN-LRN-0011', alias: 'S11', roll: '11', name: 'Anita Bhandari', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-12', ref: 'SKN-LRN-0012', alias: 'S12', roll: '12', name: 'Ramesh Khadka', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-13', ref: 'SKN-LRN-0013', alias: 'S13', roll: '13', name: 'Sabina Magar', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-14', ref: 'SKN-LRN-0014', alias: 'S14', roll: '14', name: 'Kiran Limbu', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-15', ref: 'SKN-LRN-0015', alias: 'S15', roll: '15', name: 'Pooja Chaudhary', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-16', ref: 'SKN-LRN-0016', alias: 'S16', roll: '16', name: 'Santosh Yadav', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-17', ref: 'SKN-LRN-0017', alias: 'S17', roll: '17', name: 'Mina Bista', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-18', ref: 'SKN-LRN-0018', alias: 'S18', roll: '18', name: 'Bibek Dahal', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-19', ref: 'SKN-LRN-0019', alias: 'S19', roll: '19', name: 'Nisha Subedi', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-20', ref: 'SKN-LRN-0020', alias: 'S20', roll: '20', name: 'Arjun Rimal', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-21', ref: 'SKN-LRN-0021', alias: 'S21', roll: '21', name: 'Laxmi Pariyar', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-22', ref: 'SKN-LRN-0022', alias: 'S22', roll: '22', name: 'Sagar Koirala', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-23', ref: 'SKN-LRN-0023', alias: 'S23', roll: '23', name: 'Kopila Magar', birthYear: 2014, studentUserId: null },
  { id: 'learner-a6-24', ref: 'SKN-LRN-0024', alias: 'S24', roll: '24', name: 'Nabin Rai', birthYear: 2014, studentUserId: null },
];

const GRADE_7B_PUPILS = [
  { id: 'learner-a7-01', ref: 'SKN-LRN-0025', alias: '7B-01', roll: '01', name: 'Ritu Regmi', birthYear: 2013 },
  { id: 'learner-a7-02', ref: 'SKN-LRN-0026', alias: '7B-02', roll: '02', name: 'Sujan Neupane', birthYear: 2013 },
  { id: 'learner-a7-03', ref: 'SKN-LRN-0027', alias: '7B-03', roll: '03', name: 'Prativa Gautam', birthYear: 2013 },
  { id: 'learner-a7-04', ref: 'SKN-LRN-0028', alias: '7B-04', roll: '04', name: 'Kamal Pokhrel', birthYear: 2013 },
];

const SCHOOL_B_PUPILS = [
  { id: 'learner-b6-01', ref: 'SKN-LRN-0029', alias: 'H01', roll: '01', name: 'Aarav Pun', birthYear: 2014 },
  { id: 'learner-b6-02', ref: 'SKN-LRN-0030', alias: 'H02', roll: '02', name: 'Smita Sherpa', birthYear: 2014 },
  { id: 'learner-b6-03', ref: 'SKN-LRN-0031', alias: 'H03', roll: '03', name: 'Bishal Gharti', birthYear: 2014 },
  { id: 'learner-b6-04', ref: 'SKN-LRN-0032', alias: 'H04', roll: '04', name: 'Anjali Thakuri', birthYear: 2014 },
  { id: 'learner-b6-05', ref: 'SKN-LRN-0033', alias: 'H05', roll: '05', name: 'Niraj Chhetri', birthYear: 2014 },
  { id: 'learner-b6-06', ref: 'SKN-LRN-0034', alias: 'H06', roll: '06', name: 'Deepa Sunar', birthYear: 2014 },
];

export function createInitialDemoStore() {
  const now = new Date();
  const nowIso = now.toISOString();
  const sevenDaysAhead = isoDateOffset(7, now);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 86400000).toISOString();
  const sixtyDaysAgo = new Date(now.getTime() - 60 * 86400000).toISOString();
  const fifteenDaysAgo = new Date(now.getTime() - 15 * 86400000).toISOString();
  const inviteExpires = new Date(now.getTime() + 14 * 86400000).toISOString();

  const demoUserList = [
    { id: 'user-admin-janata', email: 'admin.janata@sikau.demo', fullName: 'Hari Prasad Sharma (Demo Admin)', preferredLang: 'en' },
    { id: 'user-sita-teacher', email: 'sita.teacher@sikau.demo', fullName: 'Sita Devi Paudel', preferredLang: 'en' },
    { id: 'user-pending-teacher', email: 'pending.teacher@sikau.demo', fullName: 'Binod Koirala (Pending Teacher)', preferredLang: 'en' },
    { id: 'user-revoked-teacher', email: 'revoked.teacher@sikau.demo', fullName: 'Former Staff Demo (Revoked)', preferredLang: 'en' },
    { id: 'user-asha-student', email: 'asha.student@sikau.demo', fullName: 'Asha Tamang', preferredLang: 'en' },
    { id: 'user-bikash-student', email: 'bikash.student@sikau.demo', fullName: 'Bikash Gurung', preferredLang: 'en' },
    { id: 'user-admin-himalaya', email: 'admin.himalaya@sikau.demo', fullName: 'Maya Gurung (Demo Admin)', preferredLang: 'en' },
    { id: 'user-ram-teacher', email: 'ram.teacher@sikau.demo', fullName: 'Ram Bahadur Thapa', preferredLang: 'en' },
  ];

  const users = demoUserList.map((u) => ({
    ...u,
    passwordHash: hashPassword(DEMO_PASSWORD, sha256Hex(`demo-salt:${u.id}`).slice(0, 32)),
    createdAt: sixtyDaysAgo,
  }));

  const schoolDirectory = [
    {
      id: 'dir-janata',
      iemisCode: '27010001',
      pan: '601234501',
      name: 'Janata Secondary School (Demo)',
      campusName: 'Main Campus',
      ward: '4',
      municipality: 'Lalitpur',
      district: 'Lalitpur',
      status: 'active',
    },
    {
      id: 'dir-himalaya',
      iemisCode: '35020002',
      pan: '609876502',
      name: 'Himalaya Model School (Demo)',
      campusName: 'Main Campus',
      ward: '2',
      municipality: 'Pokhara',
      district: 'Kaski',
      status: 'active',
    },
    {
      id: 'dir-everest-main',
      iemisCode: '14030010',
      pan: '605551100',
      name: 'Everest Public School - Main Campus',
      campusName: 'Main Campus',
      ward: '3',
      municipality: 'Kathmandu',
      district: 'Kathmandu',
      status: 'active',
    },
    {
      id: 'dir-everest-east',
      iemisCode: '14030011',
      pan: '605551100',
      name: 'Everest Public School - East Campus',
      campusName: 'East Campus',
      ward: '7',
      municipality: 'Kathmandu',
      district: 'Kathmandu',
      status: 'active',
    },
  ];

  const schools = [
    {
      id: 'school-a',
      directoryId: 'dir-janata',
      iemisCode: '27010001',
      pan: '601234501',
      name: 'Janata Secondary School (Demo)',
      campusName: 'Main Campus',
      ward: '4',
      municipality: 'Lalitpur',
      district: 'Lalitpur',
      verifiedStatus: 'verified',
      allowedEmbedOrigins: ['http://localhost:3000'],
      createdAt: sixtyDaysAgo,
    },
    {
      id: 'school-b',
      directoryId: 'dir-himalaya',
      iemisCode: '35020002',
      pan: '609876502',
      name: 'Himalaya Model School (Demo)',
      campusName: 'Main Campus',
      ward: '2',
      municipality: 'Pokhara',
      district: 'Kaski',
      verifiedStatus: 'verified',
      allowedEmbedOrigins: ['http://localhost:3000'],
      createdAt: sixtyDaysAgo,
    },
  ];

  const memberships = [
    {
      id: 'mem-admin-janata',
      userId: 'user-admin-janata',
      schoolId: 'school-a',
      role: 'school',
      status: 'approved',
      requestedSubjects: [],
      requestedClasses: [],
      approvedBy: 'operator-seed',
      expiresAt: null,
      createdAt: sixtyDaysAgo,
      updatedAt: sixtyDaysAgo,
    },
    {
      id: 'mem-sita-teacher',
      userId: 'user-sita-teacher',
      schoolId: 'school-a',
      role: 'teacher',
      status: 'approved',
      requestedSubjects: ['Mathematics'],
      requestedClasses: ['Grade 6 - Section A'],
      approvedBy: 'user-admin-janata',
      expiresAt: null,
      createdAt: sixtyDaysAgo,
      updatedAt: fourteenDaysAgo,
    },
    {
      id: 'mem-pending-teacher',
      userId: 'user-pending-teacher',
      schoolId: 'school-a',
      role: 'teacher',
      status: 'pending',
      requestedSubjects: ['Science'],
      requestedClasses: ['Grade 7 - Section B'],
      approvedBy: null,
      expiresAt: null,
      createdAt: fourteenDaysAgo,
      updatedAt: fourteenDaysAgo,
    },
    {
      id: 'mem-revoked-teacher',
      userId: 'user-revoked-teacher',
      schoolId: 'school-a',
      role: 'teacher',
      status: 'revoked',
      requestedSubjects: ['Mathematics'],
      requestedClasses: ['Grade 6 - Section A'],
      approvedBy: 'user-admin-janata',
      expiresAt: null,
      createdAt: sixtyDaysAgo,
      updatedAt: fifteenDaysAgo,
    },
    {
      id: 'mem-asha-student',
      userId: 'user-asha-student',
      schoolId: 'school-a',
      role: 'student',
      status: 'approved',
      requestedSubjects: [],
      requestedClasses: [],
      approvedBy: 'user-admin-janata',
      expiresAt: null,
      createdAt: sixtyDaysAgo,
      updatedAt: sixtyDaysAgo,
    },
    {
      id: 'mem-bikash-student',
      userId: 'user-bikash-student',
      schoolId: 'school-a',
      role: 'student',
      status: 'approved',
      requestedSubjects: [],
      requestedClasses: [],
      approvedBy: 'user-admin-janata',
      expiresAt: null,
      createdAt: sixtyDaysAgo,
      updatedAt: sixtyDaysAgo,
    },
    {
      id: 'mem-admin-himalaya',
      userId: 'user-admin-himalaya',
      schoolId: 'school-b',
      role: 'school',
      status: 'approved',
      requestedSubjects: [],
      requestedClasses: [],
      approvedBy: 'operator-seed',
      expiresAt: null,
      createdAt: sixtyDaysAgo,
      updatedAt: sixtyDaysAgo,
    },
    {
      id: 'mem-ram-teacher',
      userId: 'user-ram-teacher',
      schoolId: 'school-b',
      role: 'teacher',
      status: 'approved',
      requestedSubjects: ['Mathematics'],
      requestedClasses: ['Grade 6 - Section A'],
      approvedBy: 'user-admin-himalaya',
      expiresAt: null,
      createdAt: sixtyDaysAgo,
      updatedAt: fourteenDaysAgo,
    },
  ];

  const classes = [
    {
      id: 'class-a-6a',
      schoolId: 'school-a',
      name: 'Grade 6 - Section A',
      grade: '6',
      section: 'A',
      academicYear: '2082',
      archivedAt: null,
      createdAt: sixtyDaysAgo,
    },
    {
      id: 'class-a-7b',
      schoolId: 'school-a',
      name: 'Grade 7 - Section B',
      grade: '7',
      section: 'B',
      academicYear: '2082',
      archivedAt: null,
      createdAt: sixtyDaysAgo,
    },
    {
      id: 'class-b-6a',
      schoolId: 'school-b',
      name: 'Grade 6 - Section A',
      grade: '6',
      section: 'A',
      academicYear: '2082',
      archivedAt: null,
      createdAt: sixtyDaysAgo,
    },
  ];

  const subjects = [
    { id: 'subj-a-math', schoolId: 'school-a', code: 'MATH', nameEn: 'Mathematics', nameNe: 'गणित' },
    { id: 'subj-a-sci', schoolId: 'school-a', code: 'SCI', nameEn: 'Science', nameNe: 'विज्ञान' },
    { id: 'subj-b-math', schoolId: 'school-b', code: 'MATH', nameEn: 'Mathematics', nameNe: 'गणित' },
  ];

  const teacherAssignments = [
    {
      id: 'ta-sita-6a-math',
      schoolId: 'school-a',
      membershipId: 'mem-sita-teacher',
      classId: 'class-a-6a',
      subjectId: 'subj-a-math',
      active: true,
      assignedBy: 'user-admin-janata',
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'ta-ram-6a-math',
      schoolId: 'school-b',
      membershipId: 'mem-ram-teacher',
      classId: 'class-b-6a',
      subjectId: 'subj-b-math',
      active: true,
      assignedBy: 'user-admin-himalaya',
      createdAt: fourteenDaysAgo,
    },
  ];

  const learners = [
    ...GRADE_6A_PUPILS.map((p) => ({
      id: p.id,
      learnerRef: p.ref,
      fullName: p.name,
      birthYear: p.birthYear,
      iemisStudentId: null,
      studentUserId: p.studentUserId,
      createdAt: sixtyDaysAgo,
    })),
    ...GRADE_7B_PUPILS.map((p) => ({
      id: p.id,
      learnerRef: p.ref,
      fullName: p.name,
      birthYear: p.birthYear,
      iemisStudentId: null,
      studentUserId: null,
      createdAt: sixtyDaysAgo,
    })),
    ...SCHOOL_B_PUPILS.map((p) => ({
      id: p.id,
      learnerRef: p.ref,
      fullName: p.name,
      birthYear: p.birthYear,
      iemisStudentId: null,
      studentUserId: null,
      createdAt: sixtyDaysAgo,
    })),
  ];

  const enrolments = [
    ...GRADE_6A_PUPILS.map((p, idx) => ({
      id: `enrol-a-s${String(idx + 1).padStart(2, '0')}`,
      schoolId: 'school-a',
      classId: 'class-a-6a',
      learnerId: p.id,
      academicYear: '2082',
      localAlias: p.alias,
      rollNumber: p.roll,
      status: 'active',
      createdAt: sixtyDaysAgo,
    })),
    ...GRADE_7B_PUPILS.map((p, idx) => ({
      id: `enrol-a-7b-${idx + 1}`,
      schoolId: 'school-a',
      classId: 'class-a-7b',
      learnerId: p.id,
      academicYear: '2082',
      localAlias: p.alias,
      rollNumber: p.roll,
      status: 'active',
      createdAt: sixtyDaysAgo,
    })),
    ...SCHOOL_B_PUPILS.map((p, idx) => ({
      id: `enrol-b-6a-${idx + 1}`,
      schoolId: 'school-b',
      classId: 'class-b-6a',
      learnerId: p.id,
      academicYear: '2082',
      localAlias: p.alias,
      rollNumber: p.roll,
      status: 'active',
      createdAt: sixtyDaysAgo,
    })),
  ];

  const studentInvitations = [
    {
      id: 'inv-demo-s02',
      schoolId: 'school-a',
      learnerId: 'learner-a6-02',
      enrolmentId: 'enrol-a-s02',
      tokenHash: sha256Hex(DEMO_TOKENS.SAMPLE_STUDENT_INVITE),
      codePreview: 'SKN-INV-...-S02',
      expiresAt: inviteExpires,
      redeemedAt: null,
      redeemedBy: null,
      createdBy: 'user-admin-janata',
      createdAt: nowIso,
    },
  ];

  const idCredentials = [
    {
      id: 'cred-asha-active',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      tokenHash: sha256Hex(DEMO_TOKENS.ASHA_ACTIVE),
      demoRawToken: DEMO_TOKENS.ASHA_ACTIVE,
      tokenPreview: makeTokenPreview(DEMO_TOKENS.ASHA_ACTIVE),
      status: 'active',
      issuedAt: fourteenDaysAgo,
      revokedAt: null,
      reissuedFromId: 'cred-asha-revoked',
    },
    {
      id: 'cred-asha-revoked',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      tokenHash: sha256Hex(DEMO_TOKENS.ASHA_REVOKED),
      demoRawToken: null,
      tokenPreview: makeTokenPreview(DEMO_TOKENS.ASHA_REVOKED),
      status: 'revoked',
      issuedAt: sixtyDaysAgo,
      revokedAt: fifteenDaysAgo,
      reissuedFromId: null,
    },
    {
      id: 'cred-bikash-active',
      schoolId: 'school-a',
      learnerId: 'learner-bikash',
      tokenHash: sha256Hex(DEMO_TOKENS.BIKASH_ACTIVE),
      demoRawToken: DEMO_TOKENS.BIKASH_ACTIVE,
      tokenPreview: makeTokenPreview(DEMO_TOKENS.BIKASH_ACTIVE),
      status: 'active',
      issuedAt: fourteenDaysAgo,
      revokedAt: null,
      reissuedFromId: null,
    },
  ];

  const skills = [
    {
      id: 'skill-frac-equiv',
      code: 'MATH-G6-FRAC-EQUIV',
      subjectCode: 'MATH',
      grade: '6',
      version: 1,
      titleEn: 'Equivalent fractions with visual strips',
      titleNe: 'चित्र र कागज पट्टीबाट समतुल्य भिन्न',
      prerequisiteSkillId: null,
      workedActivityEn: 'Fold two equal paper strips into halves and quarters to see why 1/2 = 2/4.',
      workedActivityNe: 'दुई बराबर कागज पट्टीलाई आधा र चौथाइमा पट्याएर १/२ = २/४ कसरी हुन्छ हेर्नुहोस्।',
    },
    {
      id: 'skill-frac-unlike',
      code: 'MATH-G6-FRAC-UNLIKE',
      subjectCode: 'MATH',
      grade: '6',
      version: 1,
      titleEn: 'Adding fractions with unlike denominators',
      titleNe: 'असमान हर भएका भिन्नहरूको जोड',
      prerequisiteSkillId: 'skill-frac-equiv',
      workedActivityEn:
        'Fold Strip 1 into 2 equal parts and shade 1/2. Fold Strip 2 into 4 equal parts and shade 1/4. Refold Strip 1 into 4 equal parts to see 1/2 = 2/4, then count shaded quarters: 2/4 + 1/4 = 3/4. Next try 1/2 + 1/6 by folding halves into sixths (3/6 + 1/6 = 4/6).',
      workedActivityNe:
        'पट्टी १ लाई २ बराबर भागमा पट्याएर १/२ रंगाउनुहोस्। पट्टी २ लाई ४ बराबर भागमा पट्याएर १/४ रंगाउनुहोस्। अब पट्टी १ लाई फेरि ४ बराबर भागमा पट्याउँदा १/२ = २/४ देखिन्छ। जम्मा रंगाएका चौथाइ गन्नुहोस्: २/४ + १/४ = ३/४। त्यसपछि १/२ + १/६ = ३/६ + १/६ = ४/६ अभ्यास गर्नुहोस्।',
    },
    {
      id: 'skill-sci-matter',
      code: 'SCI-G7-MATTER',
      subjectCode: 'SCI',
      grade: '7',
      version: 1,
      titleEn: 'States of matter and phase change',
      titleNe: 'पदार्थका अवस्था र रूपान्तरण',
      prerequisiteSkillId: null,
      workedActivityEn: 'Compare solid, liquid, and gas particle spacing using ice, water, and steam.',
      workedActivityNe: 'बरफ, पानी र बाफको उदाहरणबाट ठोस, तरल र ग्यासको कण दूरी तुलना गर्नुहोस्।',
    },
  ];

  const sessions = [
    {
      id: 'session-a-understanding-sample',
      schoolId: 'school-a',
      classId: 'class-a-6a',
      subjectId: 'subj-a-math',
      teacherUserId: 'user-sita-teacher',
      title: 'Sample Check — Equivalent Fractions',
      skillId: 'skill-frac-equiv',
      mode: 'fixture',
      sessionType: 'understanding_check',
      responseLegend: UNDERSTANDING_LEGEND_V1,
      parentSessionId: null,
      roundNumber: 1,
      teacherAction: {
        action: 'show_another_example',
        noteEn: 'Explained equivalent fractions with folded paper strips.',
        at: fourteenDaysAgo,
      },
      status: 'completed',
      createdAt: fourteenDaysAgo,
      completedAt: fourteenDaysAgo,
    },
    {
      id: 'session-a-understanding-live',
      schoolId: 'school-a',
      classId: 'class-a-6a',
      subjectId: 'subj-a-math',
      teacherUserId: 'user-sita-teacher',
      title: 'Live Understanding Check — Ready to Scan',
      skillId: 'skill-frac-equiv',
      mode: 'live',
      sessionType: 'understanding_check',
      responseLegend: UNDERSTANDING_LEGEND_V1,
      parentSessionId: null,
      roundNumber: 1,
      teacherAction: null,
      status: 'active',
      createdAt: nowIso,
      completedAt: null,
    },
    {
      id: 'session-a-reviewed',
      schoolId: 'school-a',
      classId: 'class-a-6a',
      subjectId: 'subj-a-math',
      teacherUserId: 'user-sita-teacher',
      title: 'Sample Lesson — Grade 6 Fractions Quiz',
      skillId: 'skill-frac-unlike',
      mode: 'fixture',
      sessionType: 'quiz',
      responseLegend: null,
      parentSessionId: null,
      roundNumber: 1,
      teacherAction: null,
      status: 'completed',
      createdAt: fourteenDaysAgo,
      completedAt: fourteenDaysAgo,
    },
    {
      id: 'session-a-live',
      schoolId: 'school-a',
      classId: 'class-a-6a',
      subjectId: 'subj-a-math',
      teacherUserId: 'user-sita-teacher',
      title: "Today's Blank Quiz Session — Real Input",
      skillId: 'skill-frac-unlike',
      mode: 'live',
      sessionType: 'quiz',
      responseLegend: null,
      parentSessionId: null,
      roundNumber: 1,
      teacherAction: null,
      status: 'active',
      createdAt: nowIso,
      completedAt: null,
    },
  ];

  const questions = [
    {
      id: 'q-understand-sample',
      schoolId: 'school-a',
      sessionId: 'session-a-understanding-sample',
      skillId: 'skill-frac-equiv',
      questionType: 'understanding_check',
      promptEn: 'How is this lesson going? (Equivalent Fractions)',
      promptNe: 'यो पाठ कस्तो लागिरहेको छ? (समतुल्य भिन्न)',
      optionsJson: {
        A: 'I understand',
        B: 'Please slow down',
        C: 'Show another example',
        D: 'I need help',
      },
      responseLegend: UNDERSTANDING_LEGEND_V1,
      answerKey: null,
      orderIndex: 1,
      paperTallyJson: null,
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'q-understand-live',
      schoolId: 'school-a',
      sessionId: 'session-a-understanding-live',
      skillId: 'skill-frac-equiv',
      questionType: 'understanding_check',
      promptEn: 'How is this lesson going? (Hold up Card 01–24)',
      promptNe: 'यो पाठ कस्तो लागिरहेको छ? (कार्ड ०१–२४ देखाउनुहोस्)',
      optionsJson: {
        A: 'I understand',
        B: 'Please slow down',
        C: 'Show another example',
        D: 'I need help',
      },
      responseLegend: UNDERSTANDING_LEGEND_V1,
      answerKey: null,
      orderIndex: 1,
      paperTallyJson: null,
      createdAt: nowIso,
    },
    {
      id: 'q-initial',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      skillId: 'skill-frac-unlike',
      questionType: 'knowledge_check',
      promptEn: '1/2 + 1/4 = ?',
      promptNe: '१/२ + १/४ = ?',
      optionsJson: { A: '2/6', B: '2/4', C: '3/4', D: '1/4' },
      answerKey: 'C',
      orderIndex: 1,
      paperTallyJson: null,
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'q-followup',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      skillId: 'skill-frac-equiv',
      questionType: 'followup',
      promptEn: 'Which fraction equals 1/2?',
      promptNe: 'कुन भिन्न १/२ बराबर हुन्छ?',
      optionsJson: { A: '1/4', B: '2/4', C: '2/3', D: '3/4' },
      answerKey: 'B',
      orderIndex: 2,
      paperTallyJson: null,
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'q-retest',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      skillId: 'skill-frac-unlike',
      questionType: 'retest',
      promptEn: '1/2 + 1/6 = ?',
      promptNe: '१/२ + १/६ = ?',
      optionsJson: { A: '2/8', B: '3/6', C: '1/6', D: '4/6' },
      answerKey: 'D',
      orderIndex: 3,
      paperTallyJson: null,
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'q-confidence',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      skillId: 'skill-frac-unlike',
      questionType: 'confidence_poll',
      promptEn: 'How confident do you feel adding fractions with unlike denominators?',
      promptNe: 'असमान हर भएका भिन्न जोड्न तपाईं कति विश्वस्त हुनुहुन्छ?',
      optionsJson: {
        A: 'Very confident / धेरै विश्वस्त',
        B: 'Mostly sure / लगभग पक्का',
        C: 'Need practice / अभ्यास चाहिन्छ',
        D: 'Need help / सहयोग चाहिन्छ',
      },
      responseLegend: LEGACY_CONFIDENCE_LEGEND_V0,
      answerKey: null,
      orderIndex: 4,
      paperTallyJson: null,
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'q-live-1',
      schoolId: 'school-a',
      sessionId: 'session-a-live',
      skillId: 'skill-frac-unlike',
      questionType: 'knowledge_check',
      promptEn: '1/2 + 1/4 = ?',
      promptNe: '१/२ + १/४ = ?',
      optionsJson: { A: '2/6', B: '2/4', C: '3/4', D: '1/4' },
      answerKey: 'C',
      orderIndex: 1,
      paperTallyJson: null,
      createdAt: nowIso,
    },
  ];

  const cardMappings = [];
  for (const sessionId of [
    'session-a-understanding-sample',
    'session-a-understanding-live',
    'session-a-reviewed',
    'session-a-live',
  ]) {
    GRADE_6A_PUPILS.forEach((p, idx) => {
      cardMappings.push({
        id: `cm-${sessionId}-${String(idx + 1).padStart(2, '0')}`,
        schoolId: 'school-a',
        sessionId,
        markerId: idx,
        enrolmentId: `enrol-a-s${String(idx + 1).padStart(2, '0')}`,
        localAlias: p.alias,
        active: true,
      });
    });
  }

  // Exact 24-pupil responses for q-initial:
  // 12 correct (C): S01..S06, S08..S13
  // 10 wrong: S07 (Asha -> A), S14 (A), S15 (A), S16 (B), S17 (A), S18 (A), S19 (A), S20 (B), S21 (D), S22 (D)
  // 2 missing: S23 (Kopila), S24 (Nabin)
  const initialChoiceByIndex = {
    1: 'C', 2: 'C', 3: 'C', 4: 'C', 5: 'C', 6: 'C',
    7: 'A', // Asha Tamang
    8: 'C', 9: 'C', 10: 'C', 11: 'C', 12: 'C', 13: 'C',
    14: 'A', 15: 'A', 16: 'B', 17: 'A',
    18: 'A', 19: 'A', 20: 'B',
    21: 'D', 22: 'D',
    23: null, // Missing
    24: null, // Missing
  };

  const responses = [];
  // Sample Understanding Check responses (24 pupils: 10 A, 4 B, 6 C, 2 D [S07 Asha, S14 Kiran], 2 missing [S23, S24])
  const understandingSampleChoiceByIndex = {
    1: 'A', 2: 'A', 3: 'A', 4: 'A', 5: 'A', 6: 'A', 8: 'A', 9: 'A', 10: 'A', 11: 'A',
    12: 'B', 13: 'B', 15: 'B', 16: 'B',
    17: 'C', 18: 'C', 19: 'C', 20: 'C', 21: 'C', 22: 'C',
    7: 'D', // Asha Tamang
    14: 'D', // Kiran Limbu
    23: null,
    24: null,
  };
  for (let i = 1; i <= 24; i += 1) {
    const pad = String(i).padStart(2, '0');
    const choice = understandingSampleChoiceByIndex[i];
    const isMissing = choice === null;
    responses.push({
      id: `resp-understand-s${pad}`,
      eventId: `seed-ev-understand-s${pad}`,
      schoolId: 'school-a',
      sessionId: 'session-a-understanding-sample',
      questionId: 'q-understand-sample',
      enrolmentId: `enrol-a-s${pad}`,
      choice,
      evidenceType: isMissing ? 'manual' : 'scan',
      confidenceFlag: isMissing ? 'missing' : 'confirmed',
      isMissing,
      revision: 1,
      revisionsJson: [{ revision: 1, choice, isMissing, evidenceType: isMissing ? 'manual' : 'scan', by: 'user-sita-teacher', at: fourteenDaysAgo }],
      recordedBy: 'user-sita-teacher',
      updatedAt: fourteenDaysAgo,
    });
  }

  for (let i = 1; i <= 24; i += 1) {
    const pad = String(i).padStart(2, '0');
    const choice = initialChoiceByIndex[i];
    const isMissing = choice === null;
    responses.push({
      id: `resp-initial-s${pad}`,
      eventId: `seed-ev-initial-s${pad}`,
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      questionId: 'q-initial',
      enrolmentId: `enrol-a-s${pad}`,
      choice,
      evidenceType: isMissing ? 'manual' : 'scan',
      confidenceFlag: isMissing ? 'missing' : 'confirmed',
      isMissing,
      revision: 1,
      revisionsJson: [{ revision: 1, choice, isMissing, evidenceType: isMissing ? 'manual' : 'scan', by: 'user-sita-teacher', at: fourteenDaysAgo }],
      recordedBy: 'user-sita-teacher',
      updatedAt: fourteenDaysAgo,
    });
  }

  // Follow-up & retest & confidence poll (separate from graded check!)
  responses.push(
    {
      id: 'resp-followup-s07',
      eventId: 'seed-ev-followup-s07',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      questionId: 'q-followup',
      enrolmentId: 'enrol-a-s07',
      choice: 'B',
      evidenceType: 'scan',
      confidenceFlag: 'confirmed',
      isMissing: false,
      revision: 1,
      revisionsJson: [{ revision: 1, choice: 'B', isMissing: false, evidenceType: 'scan', by: 'user-sita-teacher', at: fourteenDaysAgo }],
      recordedBy: 'user-sita-teacher',
      updatedAt: fourteenDaysAgo,
    },
    {
      id: 'resp-retest-s07',
      eventId: 'seed-ev-retest-s07',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      questionId: 'q-retest',
      enrolmentId: 'enrol-a-s07',
      choice: 'D',
      evidenceType: 'manual',
      confidenceFlag: 'confirmed',
      isMissing: false,
      revision: 1,
      revisionsJson: [{ revision: 1, choice: 'D', isMissing: false, evidenceType: 'manual', by: 'user-sita-teacher', at: fourteenDaysAgo }],
      recordedBy: 'user-sita-teacher',
      updatedAt: fourteenDaysAgo,
    },
    {
      id: 'resp-retest-s01',
      eventId: 'seed-ev-retest-s01',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      questionId: 'q-retest',
      enrolmentId: 'enrol-a-s01',
      choice: 'D',
      evidenceType: 'scan',
      confidenceFlag: 'confirmed',
      isMissing: false,
      revision: 1,
      revisionsJson: [{ revision: 1, choice: 'D', isMissing: false, evidenceType: 'scan', by: 'user-sita-teacher', at: fourteenDaysAgo }],
      recordedBy: 'user-sita-teacher',
      updatedAt: fourteenDaysAgo,
    },
    {
      id: 'resp-conf-s07',
      eventId: 'seed-ev-conf-s07',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      questionId: 'q-confidence',
      enrolmentId: 'enrol-a-s07',
      choice: 'C',
      evidenceType: 'private',
      confidenceFlag: 'confirmed',
      isMissing: false,
      revision: 1,
      revisionsJson: [{ revision: 1, choice: 'C', isMissing: false, evidenceType: 'private', by: 'user-sita-teacher', at: fourteenDaysAgo }],
      recordedBy: 'user-sita-teacher',
      updatedAt: fourteenDaysAgo,
    }
  );

  // Exact 10 confirmed causes across the 10 wrong answers:
  // 5 equivalent_fractions (S07 Asha, S14, S15, S16, S17)
  // 3 adding_denominators (S18, S19, S20)
  // 2 reading_question (S21, S22)
  const confirmedCauseSpecs = [
    { idx: 7, code: 'equivalent_fractions', en: 'Equivalent fractions gap', ne: 'समतुल्य भिन्न नबुझेको', notes: 'Converted 1/2 + 1/4 directly without matching denominator size.' },
    { idx: 14, code: 'equivalent_fractions', en: 'Equivalent fractions gap', ne: 'समतुल्य भिन्न नबुझेको', notes: 'Needed visual strip check for 1/2 = 2/4.' },
    { idx: 15, code: 'equivalent_fractions', en: 'Equivalent fractions gap', ne: 'समतुल्य भिन्न नबुझेको', notes: 'Unsure how halves map to quarters.' },
    { idx: 16, code: 'equivalent_fractions', en: 'Equivalent fractions gap', ne: 'समतुल्य भिन्न नबुझेको', notes: 'Kept numerator 1+1 over denominator 4.' },
    { idx: 17, code: 'equivalent_fractions', en: 'Equivalent fractions gap', ne: 'समतुल्य भिन्न नबुझेको', notes: 'Did not rewrite 1/2 before adding.' },
    { idx: 18, code: 'adding_denominators', en: 'Adding denominators directly', ne: 'हर सिधै जोडेको', notes: 'Added 1+1 and 2+4 to get 2/6.' },
    { idx: 19, code: 'adding_denominators', en: 'Adding denominators directly', ne: 'हर सिधै जोडेको', notes: 'Treated numerator and denominator as separate whole numbers.' },
    { idx: 20, code: 'adding_denominators', en: 'Adding denominators directly', ne: 'हर सिधै जोडेको', notes: 'Combined bottom numbers directly.' },
    { idx: 21, code: 'reading_question', en: 'Misread operation or option', ne: 'प्रश्न वा विकल्प गलत पढेको', notes: 'Subtracted instead of adding.' },
    { idx: 22, code: 'reading_question', en: 'Misread operation or option', ne: 'प्रश्न वा विकल्प गलत पढेको', notes: 'Selected 1/4 after rushing.' },
  ];

  const confirmedCauses = confirmedCauseSpecs.map((c) => {
    const pad = String(c.idx).padStart(2, '0');
    return {
      id: `cause-initial-s${pad}`,
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      questionId: 'q-initial',
      enrolmentId: `enrol-a-s${pad}`,
      causeCode: c.code,
      causeLabelEn: c.en,
      causeLabelNe: c.ne,
      notes: c.notes,
      confirmedBy: 'user-sita-teacher',
      confirmedAt: fourteenDaysAgo,
    };
  });

  const peerActivities = [
    {
      id: 'peer-asha-bikash',
      schoolId: 'school-a',
      sessionId: 'session-a-reviewed',
      skillId: 'skill-frac-unlike',
      activityType: 'pair',
      tutorEnrolmentId: 'enrol-a-s01',
      learnerEnrolmentId: 'enrol-a-s07',
      explanationReason:
        'Matched for this fractions task: Bikash (S01) demonstrated 1/2 + 1/4 cleanly with light tutoring load this week, and Asha (S07) requested hands-on visual practice.',
      status: 'completed',
      teacherEdited: false,
      retestBeforeChoice: 'A',
      retestAfterChoice: 'D',
      retestPassed: true,
      nextReviewDate: sevenDaysAhead,
      createdAt: fourteenDaysAgo,
      completedAt: fourteenDaysAgo,
    },
  ];

  const skillReviews = [
    {
      id: 'review-asha-1',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      enrolmentId: 'enrol-a-s07',
      skillId: 'skill-frac-unlike',
      sessionId: 'session-a-reviewed',
      status: 'practising',
      strengthEn: 'Visual models and drawing equal parts',
      strengthNe: 'चित्र र बराबर भाग देखाउने सीप',
      evidenceEn: 'Folded paper strips with a peer and independently solved 1/2 + 1/6 = 4/6 by converting 1/2 to 3/6.',
      evidenceNe: 'साथीसँग कागज पट्टी पट्याएर अभ्यास गरेपछि १/२ लाई ३/६ बनाएर आफैँ १/२ + १/६ = ४/६ हल गरिन्।',
      nextStepEn: 'Check 1/2 + 1/8 = 5/8 independently next week without paper strips.',
      nextStepNe: 'अर्को हप्ता कागज पट्टी बिना आफैँ १/२ + १/८ = ५/८ जाँच गर्ने।',
      nextCheckDate: sevenDaysAhead,
      verifiedBy: 'user-sita-teacher',
      verifiedByName: 'Sita Devi Paudel',
      revision: 1,
      revisionsJson: [
        {
          revision: 1,
          status: 'practising',
          nextStepEn: 'Check 1/2 + 1/8 = 5/8 independently next week without paper strips.',
          verifiedBy: 'user-sita-teacher',
          at: fourteenDaysAgo,
        },
      ],
      updatedAt: fourteenDaysAgo,
    },
  ];

  const termResults = [
    {
      id: 'tr-asha-g5-math',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      enrolmentId: 'enrol-a-s07',
      academicYear: '2081',
      termName: 'Grade 5 Annual',
      subjectName: 'Mathematics',
      marksObtained: 76,
      maxMarks: 100,
      sourceType: 'school_term',
      examSymbolNo: null,
      verificationStatus: 'verified',
      verifiedBy: 'user-admin-janata',
      createdAt: sixtyDaysAgo,
    },
    {
      id: 'tr-asha-g5-nep',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      enrolmentId: 'enrol-a-s07',
      academicYear: '2081',
      termName: 'Grade 5 Annual',
      subjectName: 'Nepali',
      marksObtained: 82,
      maxMarks: 100,
      sourceType: 'school_term',
      examSymbolNo: null,
      verificationStatus: 'verified',
      verifiedBy: 'user-admin-janata',
      createdAt: sixtyDaysAgo,
    },
    {
      id: 'tr-asha-g5-sci',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      enrolmentId: 'enrol-a-s07',
      academicYear: '2081',
      termName: 'Grade 5 Annual',
      subjectName: 'Science',
      marksObtained: 79,
      maxMarks: 100,
      sourceType: 'school_term',
      examSymbolNo: null,
      verificationStatus: 'verified',
      verifiedBy: 'user-admin-janata',
      createdAt: sixtyDaysAgo,
    },
    {
      id: 'tr-asha-g6-math',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      enrolmentId: 'enrol-a-s07',
      academicYear: '2082',
      termName: 'Grade 6 Term 1',
      subjectName: 'Mathematics',
      marksObtained: 68,
      maxMarks: 100,
      sourceType: 'school_term',
      examSymbolNo: null,
      verificationStatus: 'verified',
      verifiedBy: 'user-admin-janata',
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'tr-asha-g6-nep',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      enrolmentId: 'enrol-a-s07',
      academicYear: '2082',
      termName: 'Grade 6 Term 1',
      subjectName: 'Nepali',
      marksObtained: 84,
      maxMarks: 100,
      sourceType: 'school_term',
      examSymbolNo: null,
      verificationStatus: 'verified',
      verifiedBy: 'user-admin-janata',
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'tr-asha-g6-sci',
      schoolId: 'school-a',
      learnerId: 'learner-asha',
      enrolmentId: 'enrol-a-s07',
      academicYear: '2082',
      termName: 'Grade 6 Term 1',
      subjectName: 'Science',
      marksObtained: 80,
      maxMarks: 100,
      sourceType: 'school_term',
      examSymbolNo: null,
      verificationStatus: 'verified',
      verifiedBy: 'user-admin-janata',
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'tr-bikash-g6-math',
      schoolId: 'school-a',
      learnerId: 'learner-bikash',
      enrolmentId: 'enrol-a-s01',
      academicYear: '2082',
      termName: 'Grade 6 Term 1',
      subjectName: 'Mathematics',
      marksObtained: 88,
      maxMarks: 100,
      sourceType: 'school_term',
      examSymbolNo: null,
      verificationStatus: 'verified',
      verifiedBy: 'user-admin-janata',
      createdAt: fourteenDaysAgo,
    },
  ];

  const correctionRequests = [];
  const transferRequests = [];
  const syncEvents = [];

  const auditEvents = [
    {
      id: 'audit-seed-1',
      schoolId: 'school-a',
      actorUserId: 'user-admin-janata',
      actorRole: 'school',
      action: 'teacher.approve',
      resourceType: 'membership',
      resourceId: 'mem-sita-teacher',
      metadataJson: { classIds: ['class-a-6a'], note: 'Demo seed assignment for Grade 6 - Section A Mathematics' },
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'audit-seed-2',
      schoolId: 'school-a',
      actorUserId: 'user-admin-janata',
      actorRole: 'school',
      action: 'credential.reissued',
      resourceType: 'id_credential',
      resourceId: 'cred-asha-active',
      metadataJson: { learnerRef: 'SKN-LRN-0007', revokedId: 'cred-asha-revoked' },
      createdAt: fourteenDaysAgo,
    },
    {
      id: 'audit-seed-3',
      schoolId: 'school-b',
      actorUserId: 'user-admin-himalaya',
      actorRole: 'school',
      action: 'teacher.approve',
      resourceType: 'membership',
      resourceId: 'mem-ram-teacher',
      metadataJson: { classIds: ['class-b-6a'] },
      createdAt: fourteenDaysAgo,
    },
  ];

  return {
    meta: {
      schemaVersion: 1,
      seededAt: nowIso,
      isDemoFixture: true,
    },
    users,
    schoolDirectory,
    schools,
    schoolClaims: [],
    memberships,
    classes,
    subjects,
    teacherAssignments,
    learners,
    enrolments,
    studentInvitations,
    idCredentials,
    skills,
    sessions,
    questions,
    cardMappings,
    responses,
    confirmedCauses,
    peerActivities,
    skillReviews,
    termResults,
    correctionRequests,
    transferRequests,
    auditEvents,
    syncEvents,
  };
}
