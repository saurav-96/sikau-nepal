'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { SAMPLE_ROSTER_CSV, parseRosterCsv, validateRosterRows } from '@/lib/domain/csv';
import StatusBanner from '@/components/layout/StatusBanner';
import { Upload, Download, X, CheckCircle2, AlertTriangle, FileSpreadsheet } from 'lucide-react';

export default function RosterImportModal({
  open,
  onClose,
  classes = [],
  existingStudents = [],
  onImported,
}) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const activeClasses = classes.filter((c) => !c.archivedAt);
  const [csvText, setCsvText] = useState('');
  const [defaultClassId, setDefaultClassId] = useState(activeClasses[0]?.id || '');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!defaultClassId && activeClasses[0]?.id) {
      setDefaultClassId(activeClasses[0].id);
    }
  }, [activeClasses, defaultClassId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_ROSTER_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sikau-sample-roster.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
      setPreview(null);
      setError('');
      setSuccessMsg('');
    };
    reader.readAsText(file);
  };

  const handlePreview = async () => {
    setError('');
    setSuccessMsg('');
    if (!csvText.trim()) {
      setError(isNe ? 'कृपया CSV फाइल अपलोड वा पेस्ट गर्नुहोस्।' : 'Please upload or paste CSV rows first.');
      return;
    }

    const parsed = parseRosterCsv(csvText);
    if (parsed.parseErrors.length > 0) {
      setError(parsed.parseErrors.map((e) => `Row ${e.rowNumber}: ${e.message}`).join(' '));
      return;
    }

    const clientCheck = validateRosterRows(parsed.rows, existingStudents);
    setLoading(true);
    try {
      const rowsForServer = parsed.rows.map((r) => ({
        ...r,
        classId: defaultClassId || undefined,
      }));
      const res = await fetch('/api/school/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          mode: 'csv_import',
          rows: rowsForServer,
          classId: defaultClassId || null,
          dryRun: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'CSV जाँच असफल भयो।' : 'CSV dry-run validation failed.'));
        return;
      }

      const srv = json.importResult || {};
      setPreview({
        validRows: srv.validRows || clientCheck.validRows,
        errors: srv.errors?.length ? srv.errors : clientCheck.errors,
        duplicates: srv.duplicates?.length ? srv.duplicates : clientCheck.duplicates,
      });
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error during validation.');
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    if (!preview || !preview.validRows || preview.validRows.length === 0) return;
    setCommitting(true);
    setError('');
    try {
      const res = await fetch('/api/school/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          mode: 'csv_import',
          rows: preview.validRows,
          classId: defaultClassId || null,
          dryRun: false,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'CSV आयात असफल भयो।' : 'CSV import commit failed.'));
        return;
      }
      const importedCount = json.importResult?.importedCount ?? preview.validRows.length;
      setSuccessMsg(
        isNe
          ? `${importedCount} जना विद्यार्थी सफलतापूर्वक भर्ना गरियो।`
          : `Successfully imported ${importedCount} student(s).`
      );
      setPreview(null);
      setCsvText('');
      if (onImported) await onImported();
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error during import.');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0D1235] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#FBBF24]" aria-hidden="true" />
            <h2 id="csv-modal-title" className="font-extrabold text-base sm:text-lg">
              {isNe ? 'विद्यार्थी सूची CSV आयात' : 'Roster CSV Import'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isNe ? 'बन्द गर्नुहोस्' : 'Close dialog'}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {isNe
              ? 'पहिले CSV जाँच गरी त्रुटि र दोहोरिएका नाम समीक्षा गर्नुहोस्, त्यसपछि मात्र सुरक्षित रूपमा भर्ना गर्नुहोस्।'
              : 'Upload or paste a roster CSV. Every row is validated and checked for duplicates before anything is committed.'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
              <span>{isNe ? 'नमुना CSV डाउनलोड' : 'Download Sample CSV'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_ROSTER_CSV);
                setPreview(null);
                setError('');
                setSuccessMsg('');
              }}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-[#6941D9]/10 dark:bg-[#8B5CF6]/20 text-[#6941D9] dark:text-[#22D3EE] border border-[#6941D9]/25 dark:border-[#8B5CF6]/40 text-xs sm:text-sm font-bold cursor-pointer"
            >
              <span>{isNe ? 'नमुना CSV भर्नुहोस्' : 'Load Sample CSV'}</span>
            </button>

            <label className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-[#0D1235] text-white text-xs sm:text-sm font-bold cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>{isNe ? 'CSV फाइल छान्नुहोस्' : 'Upload .csv file'}</span>
              <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="sr-only" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="csv-default-class" className="block text-xs font-bold mb-1">
                {isNe ? 'लक्षित कक्षा छान्नुहोस्' : 'Target class for imported rows'}
              </label>
              <select
                id="csv-default-class"
                value={defaultClassId}
                onChange={(e) => setDefaultClassId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
              >
                {activeClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.academicYear})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="csv-textarea" className="block text-xs font-bold mb-1">
              {isNe ? 'CSV सामग्री (full_name, local_alias, roll_number, birth_year, class_name, iemis_student_id)' : 'CSV text (full_name, local_alias, roll_number, birth_year, class_name, iemis_student_id)'}
            </label>
            <textarea
              id="csv-textarea"
              rows={6}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setPreview(null);
              }}
              placeholder={SAMPLE_ROSTER_CSV}
              className="w-full p-3 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] font-mono text-xs"
            />
          </div>

          {error && <StatusBanner variant="error" message={error} />}
          {successMsg && <StatusBanner variant="success" message={successMsg} />}

          {/* Preview Results */}
          {preview && (
            <div className="space-y-3 rounded-xl border border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#0D1235] p-4">
              <div className="grid grid-cols-3 gap-2 text-center text-xs sm:text-sm">
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                  <div className="font-extrabold text-emerald-900 dark:text-emerald-200 text-lg">
                    {preview.validRows.length}
                  </div>
                  <div className="text-emerald-800 dark:text-emerald-300 font-semibold">
                    {isNe ? 'आयात योग्य' : 'Valid rows'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                  <div className="font-extrabold text-amber-900 dark:text-amber-200 text-lg">
                    {preview.duplicates.length}
                  </div>
                  <div className="text-amber-800 dark:text-amber-300 font-semibold">
                    {isNe ? 'दोहोरिएका (रोकिएको)' : 'Duplicates flagged'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                  <div className="font-extrabold text-rose-900 dark:text-rose-200 text-lg">
                    {preview.errors.length}
                  </div>
                  <div className="text-rose-800 dark:text-rose-300 font-semibold">
                    {isNe ? 'त्रुटि पंक्ति' : 'Validation errors'}
                  </div>
                </div>
              </div>

              {preview.errors.length > 0 && (
                <div className="text-xs space-y-1 text-rose-800 dark:text-rose-200">
                  <div className="font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    {isNe ? 'त्रुटिहरू (आयात हुने छैनन्):' : 'Validation errors (skipped):'}
                  </div>
                  <ul className="list-disc list-inside space-y-0.5">
                    {preview.errors.map((e, i) => (
                      <li key={i}>
                        Row {e.row || e.rowNumber}: {e.message || (e.messages || []).join('; ')}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {preview.duplicates.length > 0 && (
                <div className="text-xs space-y-1 text-amber-900 dark:text-amber-200">
                  <div className="font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    {isNe ? 'दोहोरिएका विद्यार्थी समीक्षा (स्वतः नदोहोरिने गरी रोकिएको):' : 'Duplicate review (skipped to prevent split identities):'}
                  </div>
                  <ul className="list-disc list-inside space-y-0.5">
                    {preview.duplicates.map((d, i) => (
                      <li key={i}>
                        Row {d.row || d.rowNumber}: <strong>{d.fullName || d.row?.fullName}</strong> — {d.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {preview.validRows.length > 0 && (
                <div className="text-xs space-y-1 text-emerald-900 dark:text-emerald-200">
                  <div className="font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {isNe ? 'भर्नाका लागि तयार विद्यार्थीहरू:' : 'Ready to enrol:'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.validRows.slice(0, 12).map((r, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded bg-white dark:bg-[#111638] border border-emerald-300 dark:border-emerald-700 font-semibold"
                      >
                        {r.fullName} {r.rollNumber ? `(#${r.rollNumber})` : ''}
                      </span>
                    ))}
                    {preview.validRows.length > 12 && (
                      <span className="px-2 py-0.5 text-slate-600 dark:text-slate-300">
                        +{preview.validRows.length - 12} more
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E0E5F6] dark:border-[#252E63] bg-[#F4F6FD] dark:bg-[#0D1235] flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] text-sm font-bold cursor-pointer"
          >
            {isNe ? 'बन्द गर्नुहोस्' : 'Close'}
          </button>

          <button
            type="button"
            onClick={handlePreview}
            disabled={loading || !csvText.trim()}
            className="min-h-[44px] px-4 rounded-xl bg-[#0D1235] dark:bg-[#18204D] hover:brightness-110 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
          >
            {loading
              ? isNe
                ? 'जाँच हुँदै...'
                : 'Validating...'
              : isNe
                ? '१. पूर्वावलोकन र जाँच गर्नुहोस्'
                : '1. Validate & Preview'}
          </button>

          {preview && preview.validRows.length > 0 && (
            <button
              type="button"
              onClick={handleCommit}
              disabled={committing}
              className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
            >
              {committing
                ? isNe
                  ? 'आयात हुँदै...'
                  : 'Importing...'
                : isNe
                  ? `२. ${preview.validRows.length} विद्यार्थी भर्ना गर्नुहोस्`
                  : `2. Commit ${preview.validRows.length} Valid Row(s)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
