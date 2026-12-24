import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_ROSTER_CSV,
  parseRosterCsv,
  validateRosterRows,
} from '../../src/lib/domain/csv.js';

describe('Roster CSV Parsing & Pre-Commit Validation', () => {
  it('parses and validates SAMPLE_ROSTER_CSV cleanly with zero errors or duplicates', () => {
    const parsed = parseRosterCsv(SAMPLE_ROSTER_CSV);
    assert.equal(parsed.parseErrors.length, 0);
    assert.equal(parsed.rows.length, 5);
    assert.equal(parsed.rows[0].fullName, 'Asha Tamang');

    const validated = validateRosterRows(parsed.rows, []);
    assert.equal(validated.errors.length, 0);
    assert.equal(validated.duplicates.length, 0);
    assert.equal(validated.validRows.length, 5);
    assert.equal(validated.validRows[0].birthYear, 2014);
  });

  it('catches invalid rows (short name, bad birth year, bad roll number, missing header)', () => {
    const missingHeader = parseRosterCsv('roll_number,class_name\n01,Grade 6-A');
    assert.ok(missingHeader.parseErrors.some((e) => /full_name/i.test(e.message)));

    const badCsv = [
      'full_name,local_alias,roll_number,birth_year,class_name,iemis_student_id',
      'A,A.,01,2014,Grade 6-A,IEMIS-1',
      'Valid Name,V.N.,bad roll!,2014,Grade 6-A,IEMIS-2',
      'Future Child,F.C.,03,2025,Grade 6-A,IEMIS-3',
      'Old Year,O.Y.,04,1980,Grade 6-A,IEMIS-4',
      'Good Pupil,,05,2014,Grade 6-A,IEMIS-5',
    ].join('\n');

    const parsed = parseRosterCsv(badCsv);
    const validated = validateRosterRows(parsed.rows, []);

    assert.equal(validated.validRows.length, 1);
    assert.equal(validated.validRows[0].fullName, 'Good Pupil');
    assert.equal(validated.validRows[0].localAlias, 'Good P.');
    assert.equal(validated.errors.length, 4);
  });

  it('flags in-file duplicates and existing-enrolment duplicates for review before commit', () => {
    const csvWithDupes = [
      'full_name,local_alias,roll_number,birth_year,class_name,iemis_student_id',
      'Asha Tamang,Asha T.,07,2014,Grade 6-A,IEMIS-STU-6007',
      'New Student,New S.,12,2014,Grade 6-A,IEMIS-STU-6012',
      'New Student,New S.,13,2014,Grade 6-A,IEMIS-STU-6013',
      'Another Student,Another S.,12,2014,Grade 6-A,IEMIS-STU-6014',
    ].join('\n');

    const existing = [
      { fullName: 'Asha Tamang', className: 'Grade 6-A', rollNumber: '07', iemisStudentId: 'IEMIS-STU-6007' },
    ];

    const parsed = parseRosterCsv(csvWithDupes);
    const validated = validateRosterRows(parsed.rows, existing);

    assert.equal(validated.errors.length, 0);
    assert.equal(validated.validRows.length, 1);
    assert.equal(validated.validRows[0].fullName, 'New Student');
    assert.equal(validated.duplicates.length, 3);
    assert.match(validated.duplicates[0].reason, /IEMIS/i);
    assert.match(validated.duplicates[1].reason, /Duplicate learner/i);
    assert.match(validated.duplicates[2].reason, /Duplicate roll number/i);
  });
});
