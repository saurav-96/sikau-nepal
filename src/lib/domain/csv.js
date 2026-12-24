/**
 * Sikau Nepal — Roster CSV Parser & Pre-Commit Validator
 * Pure JS, zero external dependencies.
 */

export const SAMPLE_ROSTER_CSV = [
  'full_name,local_alias,roll_number,birth_year,class_name,iemis_student_id',
  'Asha Tamang,Asha T.,07,2014,Grade 6-A,IEMIS-STU-6007',
  'Bikash Gurung,Bikash G.,08,2014,Grade 6-A,IEMIS-STU-6008',
  'Sita Rai,Sita R.,09,2014,Grade 6-A,IEMIS-STU-6009',
  'Rohan Thapa,Rohan T.,10,2013,Grade 6-A,IEMIS-STU-6010',
  'Mina Magar,Mina M.,11,2014,Grade 6-A,IEMIS-STU-6011',
].join('\n');

const HEADER_ALIASES = {
  full_name: 'fullName',
  fullname: 'fullName',
  name: 'fullName',
  student_name: 'fullName',
  learner_name: 'fullName',
  local_alias: 'localAlias',
  alias: 'localAlias',
  display_name: 'localAlias',
  roll_number: 'rollNumber',
  roll_no: 'rollNumber',
  roll: 'rollNumber',
  birth_year: 'birthYear',
  yob: 'birthYear',
  class_name: 'className',
  class: 'className',
  grade: 'className',
  iemis_student_id: 'iemisStudentId',
  iemis_id: 'iemisStudentId',
  student_id: 'iemisStudentId',
};

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return { fields, unclosedQuote: inQuotes };
}

function normalizeHeader(raw) {
  const key = String(raw || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return HEADER_ALIASES[key] || key;
}

/**
 * Parse a roster CSV string into normalized row objects.
 */
export function parseRosterCsv(csvText) {
  if (!csvText || typeof csvText !== 'string') {
    return { headers: [], rows: [], parseErrors: [{ rowNumber: 0, message: 'CSV text is empty.' }] };
  }

  const lines = csvText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [], parseErrors: [{ rowNumber: 0, message: 'CSV text is empty.' }] };
  }

  const headerResult = parseCsvLine(lines[0]);
  const headers = headerResult.fields.map(normalizeHeader);
  const parseErrors = [];

  if (headerResult.unclosedQuote) {
    parseErrors.push({ rowNumber: 1, message: 'Unclosed quotation mark in header row.' });
  }
  if (!headers.includes('fullName')) {
    parseErrors.push({
      rowNumber: 1,
      message: 'Missing required column "full_name" (or "name" / "student_name").',
    });
  }

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    const { fields, unclosedQuote } = parseCsvLine(lines[i]);
    if (unclosedQuote) {
      parseErrors.push({ rowNumber, message: 'Unclosed quotation mark in row.' });
    }

    const record = { rowNumber };
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      record[key] = fields[c] ?? '';
    }

    rows.push({
      rowNumber,
      fullName: String(record.fullName || '').trim(),
      localAlias: String(record.localAlias || '').trim(),
      rollNumber: String(record.rollNumber || '').trim(),
      birthYear: record.birthYear ? String(record.birthYear).trim() : '',
      className: String(record.className || '').trim(),
      iemisStudentId: String(record.iemisStudentId || '').trim(),
    });
  }

  return { headers, rows, parseErrors };
}

/**
 * Validate parsed roster rows and flag duplicates (both within the CSV and against existing enrolments)
 * for teacher/school admin review before committing.
 */
export function validateRosterRows(rows = [], existingEnrolments = []) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeExisting = Array.isArray(existingEnrolments) ? existingEnrolments : [];
  const currentYear = new Date().getFullYear();

  const existingByIemis = new Set();
  const existingByNameClass = new Set();
  const existingByRollClass = new Set();

  for (const e of safeExisting) {
    const iemis = String(e.iemisStudentId || e.iemis_student_id || '').trim().toLowerCase();
    const name = String(e.fullName || e.full_name || '').trim().toLowerCase();
    const cls = String(e.className || e.class_name || e.classId || '').trim().toLowerCase();
    const roll = String(e.rollNumber || e.roll_number || '').trim().toLowerCase();
    if (iemis) existingByIemis.add(iemis);
    if (name) existingByNameClass.add(`${name}::${cls}`);
    if (roll && cls) existingByRollClass.add(`${roll}::${cls}`);
  }

  const seenIemis = new Map();
  const seenNameClass = new Map();
  const seenRollClass = new Map();

  const validRows = [];
  const errors = [];
  const duplicates = [];

  for (let i = 0; i < safeRows.length; i++) {
    const row = safeRows[i];
    const rowNumber = row.rowNumber || i + 2;
    const rowErrors = [];

    const fullName = String(row.fullName || '').trim();
    const localAlias = String(row.localAlias || '').trim() || makeDefaultAlias(fullName);
    const rollNumber = String(row.rollNumber || '').trim();
    const className = String(row.className || '').trim();
    const iemisStudentId = String(row.iemisStudentId || '').trim();
    const rawBirthYear = row.birthYear === '' || row.birthYear == null ? null : Number(row.birthYear);

    if (!fullName || fullName.length < 2) {
      rowErrors.push('Full name must be at least 2 characters.');
    } else if (fullName.length > 120) {
      rowErrors.push('Full name exceeds 120 characters.');
    }

    if (rollNumber && !/^[A-Za-z0-9-]{1,20}$/.test(rollNumber)) {
      rowErrors.push('Roll number must be 1-20 letters, digits, or hyphens.');
    }

    if (rawBirthYear !== null) {
      if (!Number.isInteger(rawBirthYear) || rawBirthYear < 1995 || rawBirthYear > currentYear - 4) {
        rowErrors.push(`Birth year must be an integer between 1995 and ${currentYear - 4}.`);
      }
    }

    if (rowErrors.length > 0) {
      errors.push({
        rowNumber,
        row,
        messages: rowErrors,
      });
      continue;
    }

    const iemisKey = iemisStudentId.toLowerCase();
    const nameClassKey = `${fullName.toLowerCase()}::${className.toLowerCase()}`;
    const rollClassKey = rollNumber && className ? `${rollNumber.toLowerCase()}::${className.toLowerCase()}` : '';

    let duplicateReason = null;
    if (iemisKey && existingByIemis.has(iemisKey)) {
      duplicateReason = `Matches existing learner IEMIS ID "${iemisStudentId}".`;
    } else if (existingByNameClass.has(nameClassKey)) {
      duplicateReason = `Matches existing enrolment "${fullName}"${className ? ` in ${className}` : ''}.`;
    } else if (rollClassKey && existingByRollClass.has(rollClassKey)) {
      duplicateReason = `Roll number "${rollNumber}" already exists in ${className}.`;
    } else if (iemisKey && seenIemis.has(iemisKey)) {
      duplicateReason = `Duplicate IEMIS ID "${iemisStudentId}" within CSV (row ${seenIemis.get(iemisKey)}).`;
    } else if (seenNameClass.has(nameClassKey)) {
      duplicateReason = `Duplicate learner "${fullName}" within CSV (row ${seenNameClass.get(nameClassKey)}).`;
    } else if (rollClassKey && seenRollClass.has(rollClassKey)) {
      duplicateReason = `Duplicate roll number "${rollNumber}" in ${className} within CSV (row ${seenRollClass.get(rollClassKey)}).`;
    }

    if (iemisKey && !seenIemis.has(iemisKey)) seenIemis.set(iemisKey, rowNumber);
    if (!seenNameClass.has(nameClassKey)) seenNameClass.set(nameClassKey, rowNumber);
    if (rollClassKey && !seenRollClass.has(rollClassKey)) seenRollClass.set(rollClassKey, rowNumber);

    const normalizedRow = {
      rowNumber,
      fullName,
      localAlias,
      rollNumber,
      birthYear: rawBirthYear,
      className,
      iemisStudentId: iemisStudentId || null,
    };

    if (duplicateReason) {
      duplicates.push({
        rowNumber,
        row: normalizedRow,
        reason: duplicateReason,
      });
    } else {
      validRows.push(normalizedRow);
    }
  }

  return {
    validRows,
    errors,
    duplicates,
    summary: {
      totalRows: safeRows.length,
      validCount: validRows.length,
      errorCount: errors.length,
      duplicateCount: duplicates.length,
    },
  };
}

function makeDefaultAlias(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || '';
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}
