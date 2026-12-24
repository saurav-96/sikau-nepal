'use client';

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';

const VARIANT_CONFIG = {
  loading: {
    Icon: Loader2,
    spin: true,
    role: 'status',
    live: 'polite',
    labelEn: 'Loading',
    labelNe: 'लोड हुँदैछ',
    containerClass:
      'bg-[#EEF5F7] dark:bg-[#152B3D] border-[#99C2CE] dark:border-[#2C5370] text-[#102436] dark:text-[#F1F5F9]',
    badgeClass: 'bg-[#122F46] text-white dark:bg-[#2AB3A6] dark:text-[#081C24]',
  },
  success: {
    Icon: CheckCircle2,
    spin: false,
    role: 'status',
    live: 'polite',
    labelEn: 'Saved',
    labelNe: 'सुरक्षित',
    containerClass:
      'bg-[#ECFDF3] dark:bg-[#0F2A22] border-[#75E0A7] dark:border-[#1E6B53] text-[#064E3B] dark:text-[#D1FAE5]',
    badgeClass: 'bg-[#067647] text-white dark:bg-[#2AB3A6] dark:text-[#081C24]',
  },
  offline: {
    Icon: WifiOff,
    spin: false,
    role: 'alert',
    live: 'assertive',
    labelEn: 'Offline Mode',
    labelNe: 'अफलाइन मोड',
    containerClass:
      'bg-[#FFF6E8] dark:bg-[#2B2214] border-[#FFB460] dark:border-[#9E6B2D] text-[#5C3404] dark:text-[#FFE1B8]',
    badgeClass: 'bg-[#9A5306] text-white dark:bg-[#FFC47A] dark:text-[#122F46]',
  },
  retry: {
    Icon: RefreshCw,
    spin: false,
    role: 'status',
    live: 'polite',
    labelEn: 'Retry Needed',
    labelNe: 'पुनः प्रयास आवश्यक',
    containerClass:
      'bg-[#FFF6E8] dark:bg-[#2B2214] border-[#FFB460] dark:border-[#9E6B2D] text-[#5C3404] dark:text-[#FFE1B8]',
    badgeClass: 'bg-[#9A5306] text-white dark:bg-[#FFC47A] dark:text-[#122F46]',
  },
  forbidden: {
    Icon: ShieldAlert,
    spin: false,
    role: 'alert',
    live: 'assertive',
    labelEn: 'Access Restricted',
    labelNe: 'पहुँच निषेधित',
    containerClass:
      'bg-[#FEF3F2] dark:bg-[#2F1619] border-[#FDA29B] dark:border-[#8C2D34] text-[#7A271A] dark:text-[#FEE4E2]',
    badgeClass: 'bg-[#B42318] text-white dark:bg-[#F97066] dark:text-[#1E0A0C]',
  },
  empty: {
    Icon: Inbox,
    spin: false,
    role: 'status',
    live: 'polite',
    labelEn: 'No Records Yet',
    labelNe: 'कुनै विवरण छैन',
    containerClass:
      'bg-[var(--sikau-surface-muted)] border-[var(--sikau-border)] text-[var(--sikau-text)]',
    badgeClass: 'bg-[#122F46] text-white dark:bg-[#264159] dark:text-[#F1F5F9]',
  },
  error: {
    Icon: AlertCircle,
    spin: false,
    role: 'alert',
    live: 'assertive',
    labelEn: 'Error',
    labelNe: 'त्रुटि',
    containerClass:
      'bg-[#FEF3F2] dark:bg-[#2F1619] border-[#FDA29B] dark:border-[#8C2D34] text-[#7A271A] dark:text-[#FEE4E2]',
    badgeClass: 'bg-[#B42318] text-white dark:bg-[#F97066] dark:text-[#1E0A0C]',
  },
  warning: {
    Icon: AlertTriangle,
    spin: false,
    role: 'alert',
    live: 'polite',
    labelEn: 'Notice',
    labelNe: 'सूचना',
    containerClass:
      'bg-[#FFF6E8] dark:bg-[#2B2214] border-[#FFB460] dark:border-[#9E6B2D] text-[#5C3404] dark:text-[#FFE1B8]',
    badgeClass: 'bg-[#9A5306] text-white dark:bg-[#FFC47A] dark:text-[#122F46]',
  },
  info: {
    Icon: Info,
    spin: false,
    role: 'status',
    live: 'polite',
    labelEn: 'Info',
    labelNe: 'जानकारी',
    containerClass:
      'bg-[#EEF5F7] dark:bg-[#152B3D] border-[#99C2CE] dark:border-[#2C5370] text-[#102436] dark:text-[#F1F5F9]',
    badgeClass: 'bg-[#122F46] text-white dark:bg-[#2AB3A6] dark:text-[#081C24]',
  },
};

export function StatusBanner({
  variant = 'info',
  title,
  message,
  onRetry,
  retryLabel,
  action,
  className = '',
  children,
}) {
  const { lang } = useI18n();
  const config = VARIANT_CONFIG[variant] || VARIANT_CONFIG.info;
  const Icon = config.Icon;
  const statusTag = lang === 'ne' ? config.labelNe : config.labelEn;
  const resolvedRetryLabel = retryLabel || (lang === 'ne' ? 'पुनः प्रयास गर्नुहोस्' : 'Retry');

  return (
    <div
      role={config.role}
      aria-live={config.live}
      className={`rounded-xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${config.containerClass} ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <Icon
          aria-hidden="true"
          className={`w-5 h-5 shrink-0 mt-0.5 ${config.spin ? 'animate-spin' : ''}`}
        />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wide ${config.badgeClass}`}
            >
              {statusTag}
            </span>
            {title ? <p className="font-semibold text-sm sm:text-base m-0">{title}</p> : null}
          </div>
          {message ? <p className="text-sm opacity-95 m-0 break-words">{message}</p> : null}
          {children ? <div className="pt-1 text-sm">{children}</div> : null}
        </div>
      </div>

      {onRetry || action ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="sikau-btn-secondary text-sm px-3.5 py-2"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>{resolvedRetryLabel}</span>
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

export default StatusBanner;
