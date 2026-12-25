'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import StatusBanner from '@/components/layout/StatusBanner';
import {
  ArrowRightLeft,
  CheckCircle2,
  XCircle,
  KeyRound,
  Copy,
  ShieldCheck,
  Send,
  Ban,
} from 'lucide-react';

const FIELD_OPTIONS = [
  { id: 'learner_ref', en: 'Persistent Learner Ref', ne: 'स्थायी विद्यार्थी सन्दर्भ' },
  { id: 'full_name', en: 'Full Name', ne: 'पूरा नाम' },
  { id: 'birth_year', en: 'Birth Year', ne: 'जन्म वर्ष' },
  { id: 'skill_reviews', en: 'Teacher-Approved Next Steps', ne: 'शिक्षक-समीक्षित अर्को चरण' },
  { id: 'term_results', en: 'Verified Term Results', ne: 'प्रमाणित त्रैमासिक नतिजा' },
];

export default function TransferManager({ classes = [], onTransferRedeemed }) {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const activeClasses = classes.filter((c) => !c.archivedAt);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // New incoming transfer request form
  const [rawToken, setRawToken] = useState('');
  const [purpose, setPurpose] = useState('Enrolment transfer requested by parent/guardian');
  const [authorityNote, setAuthorityNote] = useState('Verified admission form at school office');
  const [reqFields, setReqFields] = useState(['learner_ref', 'full_name', 'skill_reviews', 'term_results']);
  const [submittingReq, setSubmittingReq] = useState(false);

  // Outgoing approval state per transferId
  const [approvalSelections, setApprovalSelections] = useState({});
  const [expiryHoursMap, setExpiryHoursMap] = useState({});
  const [issuedGrants, setIssuedGrants] = useState({}); // transferId -> { grantToken, snapshotPreview, grantExpiresAt }

  // Incoming redemption state per transferId
  const [redeemTokens, setRedeemTokens] = useState({});
  const [redeemClassIds, setRedeemClassIds] = useState({});

  const loadTransfers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/transfers', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'स्थानान्तरण सूची लोड हुन सकेन।' : 'Could not load transfers.'));
        return;
      }
      setIncoming(Array.isArray(json.incoming) ? json.incoming : []);
      setOutgoing(Array.isArray(json.outgoing) ? json.outgoing : []);
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error loading transfers.');
    } finally {
      setLoading(false);
    }
  }, [isNe]);

  useEffect(() => {
    loadTransfers();
  }, [loadTransfers]);

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!rawToken.trim() || !purpose.trim()) return;

    setSubmittingReq(true);
    try {
      const res = await fetch('/api/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          rawToken: rawToken.trim(),
          purpose: purpose.trim(),
          authorityNote: authorityNote.trim(),
          selectedFields: reqFields,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'स्थानान्तरण अनुरोध पठाउन सकिएन।' : 'Failed to submit transfer request.'));
        return;
      }
      setRawToken('');
      setFeedback(
        isNe
          ? 'स्थानान्तरण अनुरोध स्रोत विद्यालयमा पठाइयो। स्वीकृतिअघि कुनै निजी विवरण देखाइँदैन।'
          : 'Transfer request submitted to the source school. Private learner details remain hidden until approved.'
      );
      await loadTransfers();
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleReviewOutgoing = async (tr, action) => {
    setError('');
    setFeedback('');
    if (action === 'revoke' || action === 'deny') {
      const ok = window.confirm(
        action === 'revoke'
          ? isNe
            ? 'के तपाईं यो स्वीकृत स्थानान्तरण टोकन तुरुन्त खारेज गर्न चाहनुहुन्छ?'
            : 'Revoke this approved transfer grant immediately?'
          : isNe
            ? 'के तपाईं यो स्थानान्तरण अनुरोध अस्वीकार गर्न चाहनुहुन्छ?'
            : 'Deny this transfer request?'
      );
      if (!ok) return;
    }

    const selectedFields = approvalSelections[tr.id] || tr.selectedFields || ['learner_ref', 'full_name', 'skill_reviews', 'term_results'];
    const expiryHours = Number(expiryHoursMap[tr.id] || 72);

    try {
      const res = await fetch(`/api/transfers/${encodeURIComponent(tr.id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action, selectedFields, expiryHours }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'स्थानान्तरण कार्य असफल भयो।' : 'Transfer review failed.'));
        return;
      }

      if (action === 'approve' && json.grantToken) {
        setIssuedGrants((prev) => ({
          ...prev,
          [tr.id]: {
            grantToken: json.grantToken,
            grantExpiresAt: json.transfer?.grantExpiresAt,
            snapshotPreview: json.transfer?.snapshotPreview,
          },
        }));
        setFeedback(
          isNe
            ? 'स्थानान्तरण स्वीकृत भयो! तलको एकपटक प्रयोग हुने टोकन प्राप्त गर्ने विद्यालयलाई सुरक्षित रूपमा दिनुहोस्।'
            : 'Transfer approved! Share the one-time expiring grant token below with the receiving school administrator.'
        );
      } else {
        setFeedback(
          action === 'revoke'
            ? isNe
              ? 'स्थानान्तरण टोकन खारेज गरियो।'
              : 'Transfer grant revoked.'
            : isNe
              ? 'स्थानान्तरण अनुरोध अस्वीकार गरियो।'
              : 'Transfer request denied.'
        );
      }
      await loadTransfers();
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error.');
    }
  };

  const handleRedeem = async (tr) => {
    setError('');
    setFeedback('');
    const grantToken = (redeemTokens[tr.id] || '').trim();
    const targetClassId = redeemClassIds[tr.id] || activeClasses[0]?.id || '';
    if (!grantToken || !targetClassId) {
      setError(
        isNe
          ? 'कृपया एकपटकको स्थानान्तरण टोकन र लक्षित कक्षा छान्नुहोस्।'
          : 'Please enter the one-time grant token and select a target class.'
      );
      return;
    }

    try {
      const res = await fetch(`/api/transfers/${encodeURIComponent(tr.id)}/redeem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ grantToken, targetClassId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'स्थानान्तरण प्राप्त गर्न सकिएन।' : 'Could not redeem transfer grant.'));
        return;
      }
      setFeedback(
        isNe
          ? `स्थानान्तरण सफलतापूर्वक सम्पन्न भयो! विद्यार्थी (${json.enrolment?.learnerRef || ''}) एउटै स्थायी पहिचानमा भर्ना गरियो (${json.copiedReviews?.length || 0} समीक्षा आयात)।`
          : `Transfer redeemed! Learner ${json.enrolment?.fullName || ''} (${json.enrolment?.learnerRef || ''}) enrolled under their persistent ID with ${json.copiedReviews?.length || 0} reviewed skill record(s).`
      );
      await loadTransfers();
      if (onTransferRedeemed) await onTransferRedeemed();
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error.');
    }
  };

  const toggleOutgoingField = (tr, fieldId) => {
    const current = approvalSelections[tr.id] || tr.selectedFields || ['learner_ref', 'full_name', 'skill_reviews', 'term_results'];
    const next = current.includes(fieldId) ? current.filter((f) => f !== fieldId) : [...current, fieldId];
    setApprovalSelections((prev) => ({ ...prev, [tr.id]: next }));
  };

  const copyText = (text) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  };

  return (
    <div className="space-y-6">
      {error && <StatusBanner variant="error" message={error} />}
      {feedback && <StatusBanner variant="success" message={feedback} />}
      {loading && <StatusBanner variant="loading" message={isNe ? 'स्थानान्तरण लोड हुँदैछ...' : 'Loading transfers...'} />}

      {/* 1. INCOMING SECTION (Receiving School) */}
      <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-5">
        <div>
          <h2 className="text-lg font-extrabold text-[#161736] dark:text-white flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
            <span>{isNe ? 'आउने स्थानान्तरण (नयाँ विद्यार्थी प्राप्त गर्न)' : 'Incoming Transfers (Receiving School)'}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            {isNe
              ? 'अर्को विद्यालयको विद्यार्थीको गोप्य QR टोकन राखेर अनुरोध पठाउनुहोस्। स्रोत विद्यालयले स्वीकृति नदिएसम्म निजी विवरण देखिँदैन।'
              : 'Request a learner transfer using their opaque QR token. Private details stay completely hidden until the source school approves and issues a one-time grant.'}
          </p>
        </div>

        {/* Submit new incoming request */}
        <form onSubmit={handleCreateRequest} className="rounded-xl bg-[#F4F6FD] dark:bg-[#18204D] border border-[#E0E5F6] dark:border-[#252E63] p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#161736] dark:text-white">
            {isNe ? 'नयाँ स्थानान्तरण अनुरोध पठाउनुहोस्' : 'Submit New Cross-School Transfer Request'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label htmlFor="trf-raw-token" className="block text-xs font-bold mb-1">
                {isNe ? 'गोप्य QR टोकन' : 'Opaque QR Token'}
              </label>
              <input
                id="trf-raw-token"
                type="text"
                required
                value={rawToken}
                onChange={(e) => setRawToken(e.target.value)}
                placeholder="SKN-QR-DEMO-ASHA-2026A"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] font-mono text-xs sm:text-sm"
              />
            </div>
            <div>
              <label htmlFor="trf-purpose" className="block text-xs font-bold mb-1">
                {isNe ? 'उद्देश्य' : 'Transfer Purpose'}
              </label>
              <input
                id="trf-purpose"
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
              />
            </div>
            <div>
              <label htmlFor="trf-auth" className="block text-xs font-bold mb-1">
                {isNe ? 'अभिभावक / कार्यालय आधार' : 'Authority / Consent Note'}
              </label>
              <input
                id="trf-auth"
                type="text"
                required
                value={authorityNote}
                onChange={(e) => setAuthorityNote(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-2">
              {FIELD_OPTIONS.map((f) => (
                <label key={f.id} className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reqFields.includes(f.id)}
                    onChange={() =>
                      setReqFields((prev) =>
                        prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                      )
                    }
                  />
                  <span>{isNe ? f.ne : f.en}</span>
                </label>
              ))}
            </div>
            <button
              type="submit"
              disabled={submittingReq}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-sm font-bold cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{submittingReq ? (isNe ? 'पठाउँदै...' : 'Sending...') : isNe ? 'अनुरोध पठाउनुहोस्' : 'Request transfer'}</span>
            </button>
          </div>
        </form>

        {/* List incoming requests */}
        {incoming.length === 0 ? (
          <StatusBanner
            variant="empty"
            message={isNe ? 'कुनै आउने स्थानान्तरण अनुरोध छैन।' : 'No incoming transfer requests yet.'}
          />
        ) : (
          <div className="space-y-3">
            {incoming.map((tr) => (
              <div
                key={tr.id}
                className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#161736] dark:text-white">
                      {isNe ? 'स्रोत विद्यालय:' : 'From:'} {tr.sourceSchoolName}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      {tr.status === 'redeemed' && tr.learnerName
                        ? `${tr.learnerName} (${tr.learnerRef})`
                        : `${isNe ? 'गोप्य सन्दर्भ:' : 'Opaque ref:'} ${tr.opaqueReference} (${isNe ? 'निजी विवरण लुकाइएको' : 'private details hidden'})`}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-extrabold uppercase bg-slate-100 dark:bg-slate-800 border border-[#DCE1F7] dark:border-[#252E63]">
                    {tr.status}
                  </span>
                </div>

                {tr.status === 'approved' && (
                  <div className="rounded-xl bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 border border-[#6941D9]/25 dark:border-[#8B5CF6]/40 p-3.5 space-y-3">
                    <div className="text-xs font-bold text-[#6941D9] dark:text-[#22D3EE] flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isNe
                          ? 'स्रोत विद्यालयबाट स्वीकृत — एकपटकको टोकन राखेर स्थानीय कक्षामा भर्ना गर्नुहोस्'
                          : 'Approved by source school — redeem one-time grant token into a local class'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        placeholder="SKN-GRANT-..."
                        value={redeemTokens[tr.id] || ''}
                        onChange={(e) => setRedeemTokens((p) => ({ ...p, [tr.id]: e.target.value }))}
                        className="sm:col-span-5 min-h-[42px] px-3 rounded-lg border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] font-mono text-xs"
                      />
                      <select
                        value={redeemClassIds[tr.id] || activeClasses[0]?.id || ''}
                        onChange={(e) => setRedeemClassIds((p) => ({ ...p, [tr.id]: e.target.value }))}
                        className="sm:col-span-4 min-h-[42px] px-3 rounded-lg border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-xs sm:text-sm"
                      >
                        {activeClasses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRedeem(tr)}
                        className="sm:col-span-3 min-h-[42px] px-3 rounded-lg bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-xs sm:text-sm font-bold cursor-pointer"
                      >
                        {isNe ? 'प्राप्त र भर्ना गर्नुहोस्' : 'Redeem & Enrol'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. OUTGOING SECTION (Source School Approval & Scope Preview) */}
      <section className="rounded-2xl border border-[#E0E5F6] dark:border-[#252E63] bg-white dark:bg-[#111638] p-5 space-y-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#161736] dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#6941D9] dark:text-[#22D3EE]" aria-hidden="true" />
            <span>{isNe ? 'जाने स्थानान्तरण अनुरोध (स्रोत विद्यालय स्वीकृति)' : 'Outgoing Transfer Requests (Source School Review)'}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            {isNe
              ? 'पठाउनुअघि ठ्याक्कै कुन क्षेत्र साझा गर्ने हो समीक्षा गर्नुहोस्। सहपाठी जोडी इतिहास र कक्षाको कच्चा प्रतिक्रिया कहिल्यै पठाइँदैन।'
              : 'Preview exact fields before release. Peer pairing histories and raw classroom confidence polls are strictly excluded from every transfer snapshot.'}
          </p>
        </div>

        {outgoing.length === 0 ? (
          <StatusBanner
            variant="empty"
            message={isNe ? 'कुनै जाने स्थानान्तरण अनुरोध छैन।' : 'No outgoing transfer requests.'}
          />
        ) : (
          <div className="space-y-4">
            {outgoing.map((tr) => {
              const chosenFields = approvalSelections[tr.id] || tr.selectedFields || ['learner_ref', 'full_name', 'skill_reviews', 'term_results'];
              const grantInfo = issuedGrants[tr.id];
              return (
                <div
                  key={tr.id}
                  className="rounded-xl border border-[#E0E5F6] dark:border-[#252E63] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#161736] dark:text-white">
                        {tr.learnerName} ({tr.learnerRef}) → {tr.destinationSchoolName}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {isNe ? 'उद्देश्य:' : 'Purpose:'} {tr.purpose} · {tr.authorityNote}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-extrabold uppercase bg-slate-100 dark:bg-slate-800 border border-[#DCE1F7] dark:border-[#252E63]">
                      {tr.status}
                    </span>
                  </div>

                  {tr.status === 'pending' && (
                    <div className="rounded-xl bg-[#F4F6FD] dark:bg-[#18204D] p-3.5 space-y-3 border border-[#E0E5F6] dark:border-[#252E63]">
                      <div className="text-xs font-bold text-[#161736] dark:text-white">
                        {isNe ? 'स्वीकृतिअघि साझा गरिने क्षेत्रहरू पुष्टि गर्नुहोस्:' : 'Confirm exact fields to include in snapshot:'}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {FIELD_OPTIONS.map((f) => (
                          <label key={f.id} className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={chosenFields.includes(f.id)}
                              onChange={() => toggleOutgoingField(tr, f.id)}
                            />
                            <span>{isNe ? f.ne : f.en}</span>
                          </label>
                        ))}
                      </div>
                      <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
                        {isNe
                          ? 'बहिष्कृत: सहपाठी जोडी इतिहास, कच्चा आत्मविश्वास पोल, सहपाठी नामहरू।'
                          : 'Automatically excluded: peer pairing histories, raw confidence polls, classmate identities.'}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <label className="text-xs font-semibold flex items-center gap-1.5">
                          <span>{isNe ? 'म्याद:' : 'Grant expiry:'}</span>
                          <select
                            value={expiryHoursMap[tr.id] || 72}
                            onChange={(e) => setExpiryHoursMap((p) => ({ ...p, [tr.id]: Number(e.target.value) }))}
                            className="min-h-[38px] px-2 rounded-lg border border-[#DCE1F7] dark:border-[#252E63] bg-white dark:bg-[#0D1235] text-xs"
                          >
                            <option value={24}>24 hours</option>
                            <option value={72}>72 hours</option>
                            <option value={168}>7 days</option>
                          </select>
                        </label>

                        <button
                          type="button"
                          onClick={() => handleReviewOutgoing(tr, 'approve')}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] hover:brightness-110 text-white text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>{isNe ? 'स्वीकृत गरी टोकन जारी गर्नुहोस्' : 'Approve & Issue One-Time Grant'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleReviewOutgoing(tr, 'deny')}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          <span>{isNe ? 'अस्वीकार गर्नुहोस्' : 'Deny'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {grantInfo && (
                    <div className="rounded-xl border-2 border-[#6941D9] bg-[#6941D9]/8 dark:bg-[#8B5CF6]/15 p-4 space-y-2">
                      <div className="text-xs font-extrabold text-[#6941D9] dark:text-[#22D3EE]">
                        {isNe ? 'एकपटक प्रयोग हुने स्थानान्तरण टोकन (अहिले सुरक्षित गर्नुहोस्):' : 'One-Time Expiring Grant Token (Copy now — bound to destination school):'}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0D1235] border border-[#6941D9]/35 dark:border-[#8B5CF6]/45 font-mono text-sm font-bold select-all">
                          {grantInfo.grantToken}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyText(grantInfo.grantToken)}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg bg-[#0D1235] text-white text-xs font-bold cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isNe ? 'कपी गर्नुहोस्' : 'Copy'}</span>
                        </button>
                      </div>
                      {grantInfo.grantExpiresAt && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {isNe ? 'म्याद सकिने समय:' : 'Expires at:'} {new Date(grantInfo.grantExpiresAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  )}

                  {tr.status === 'approved' && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleReviewOutgoing(tr, 'revoke')}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isNe ? 'स्वीकृत टोकन खारेज गर्नुहोस्' : 'Revoke approved grant'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
