'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import StatusBanner from '@/components/layout/StatusBanner';
import { Code2, Copy, Check, ExternalLink, ShieldCheck, Clock } from 'lucide-react';

export default function IntegrationSettings() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const [originsText, setOriginsText] = useState('http://localhost:3000');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
  const appOrigin = typeof window !== 'undefined' ? `${window.location.origin}${basePath}` : 'http://localhost:3000';

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/school/integration', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'सेटिङ लोड हुन सकेन।' : 'Could not load integration settings.'));
        return;
      }
      const list = json.settings?.allowedEmbedOrigins || ['http://localhost:3000'];
      setOriginsText(list.join('\n'));
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error loading settings.');
    } finally {
      setLoading(false);
    }
  }, [isNe]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    const origins = originsText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch('/api/school/integration', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ allowedEmbedOrigins: origins }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || (isNe ? 'अपडेट असफल भयो।' : 'Failed to update embed origins.'));
        return;
      }
      setOriginsText((json.settings?.allowedEmbedOrigins || origins).join('\n'));
      setSavedMsg(
        isNe
          ? 'अनुमति प्राप्त एम्बेड मूलहरू सुरक्षित गरियो।'
          : 'Allowed embed origins saved. Update SIKAU_ALLOWED_EMBED_ORIGINS in deployment env to match CSP frame-ancestors.'
      );
    } catch {
      setError(isNe ? 'नेटवर्क त्रुटि भयो।' : 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  const iframeSnippet = `<iframe
  src="${appOrigin}/embed/teacher"
  title="Sikau Nepal Classroom Workspace"
  allow="camera"
  style="width: 100%; min-height: 780px; border: 0; border-radius: 12px;"
></iframe>`;

  const handleCopySnippet = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(iframeSnippet).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }).catch(() => {});
    }
  };

  return (
    <div className="space-y-6">
      {error && <StatusBanner variant="error" message={error} />}
      {savedMsg && <StatusBanner variant="success" message={savedMsg} />}
      {loading && <StatusBanner variant="loading" message={isNe ? 'एकीकरण सेटिङ लोड हुँदैछ...' : 'Loading integration settings...'} />}

      {/* 1. Allowed Embed Origins */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[#122F46] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
              <span>{isNe ? 'अनुमति प्राप्त एम्बेड मूलहरू (CSP frame-ancestors)' : 'Allowed Embed Origins (CSP frame-ancestors)'}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              {isNe
                ? 'प्रति पंक्ति एउटा पूरा मूल लेख्नुहोस् (उदा: https://erp.school.edu.np)। कुनै गोप्य टोकन वा विद्यार्थी विवरण iframe URL मा राखिँदैन।'
                : 'Enter one exact origin per line (e.g. https://erp.school.edu.np). Secrets, tokens, and student PII are never placed in iframe URLs.'}
            </p>
          </div>
          <Link
            href="/partner-demo"
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#122F46] text-white text-xs sm:text-sm font-bold no-underline"
          >
            <span>{isNe ? 'साझेदार एम्बेड डेमो खोल्नुहोस्' : 'Open Partner Embed Demo'}</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <label htmlFor="embed-origins-input" className="block text-xs font-bold">
            {isNe ? 'अनुमोदित साझेदार पोर्टल मूलहरू' : 'Approved host portal origins'}
          </label>
          <textarea
            id="embed-origins-input"
            rows={4}
            value={originsText}
            onChange={(e) => setOriginsText(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0F2130] font-mono text-xs sm:text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-[#006E64] hover:bg-[#005850] text-white text-sm font-bold cursor-pointer"
          >
            {saving ? (isNe ? 'सुरक्षित गर्दै...' : 'Saving...') : isNe ? 'एम्बेड मूल सुरक्षित गर्नुहोस्' : 'Save embed origins'}
          </button>
        </form>
      </section>

      {/* 2. Copyable Iframe Snippet & postMessage Contract */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-[#122F46] dark:text-white flex items-center gap-2">
            <Code2 className="w-5 h-5 text-[#006E64] dark:text-[#2AB3A6]" aria-hidden="true" />
            <span>{isNe ? 'कपी गर्न मिल्ने <iframe> स्निपेट' : 'Copyable <iframe> Embed Snippet'}</span>
          </h3>
          <button
            type="button"
            onClick={handleCopySnippet}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#122F46] text-white text-xs font-bold cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-[#FFB460]" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? (isNe ? 'कपी गरियो!' : 'Copied!') : isNe ? 'स्निपेट कपी गर्नुहोस्' : 'Copy snippet'}</span>
          </button>
        </div>

        <pre className="p-4 rounded-xl bg-[#0B1620] text-slate-100 text-xs font-mono overflow-x-auto">
          <code>{iframeSnippet}</code>
        </pre>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#183044] border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="font-bold text-[#122F46] dark:text-white">
              {isNe ? 'CSP र URL सुरक्षा नियम' : 'CSP & URL Security Rules'}
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
              <li>Non-embed routes enforce <code className="font-mono">frame-ancestors &apos;none&apos;</code>.</li>
              <li>Embed routes (<code className="font-mono">/embed/teacher</code>, <code className="font-mono">/embed/school</code>) allow only <code className="font-mono">&apos;self&apos;</code> + configured origins.</li>
              <li>Zero secrets, session tokens, or learner PII in iframe URLs.</li>
            </ul>
          </div>

          <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#183044] border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="font-bold text-[#122F46] dark:text-white">
              {isNe ? 'postMessage सम्झौता (UI मात्र)' : 'postMessage Contract (Minimal UI Events)'}
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300">
              <li><code className="font-mono">{`{ type: 'sikau:resize', height: number }`}</code> — auto-fits iframe height.</li>
              <li><code className="font-mono">{`{ type: 'sikau:open-standalone', path: string }`}</code> — standalone fallback if host restricts camera/cookies.</li>
              <li>Both host and embed strictly validate <code className="font-mono">event.origin</code>.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 3. Pending Configuration Items (Honest Status) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#122333] p-5 space-y-3">
        <h3 className="text-base font-extrabold text-[#122F46] dark:text-white flex items-center gap-2">
          <Clock className="w-5 h-5 text-amber-600 dark:text-[#FFB460]" aria-hidden="true" />
          <span>{isNe ? 'बाह्य साझेदार एकीकरण स्थिति' : 'External Partner Provisioning Status'}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold">{isNe ? 'बाह्य SSO (OIDC / SAML)' : 'External SSO (OIDC / SAML)'}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {isNe ? 'साझेदार आईडीपी सम्झौतापछि मात्र सक्रिय' : 'Requires partner IdP handshake'}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-950 dark:text-amber-200 shrink-0">
              {isNe ? 'कन्फिगरेसन बाँकी' : 'Pending configuration'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
            <div>
              <div className="font-bold">{isNe ? 'लाइभ भेन्डर रोस्टर सिङ्क' : 'Live Vendor Provisioning'}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {isNe ? 'हाल CSV र म्यानुअल भर्ना सक्रिय छ' : 'Use CSV import or manual enrolment today'}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-950 dark:text-amber-200 shrink-0">
              {isNe ? 'कन्फिगरेसन बाँकी' : 'Pending configuration'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
