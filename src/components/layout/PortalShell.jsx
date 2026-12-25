'use client';

import { AppHeader } from '@/components/layout/AppHeader';

export function PortalShell({
  title,
  subtitle,
  portal = null,
  embedded = false,
  standaloneUrl = null,
  navItems = [],
  activeNav = null,
  onSelectNav = null,
  headerActions = null,
  statusBanner = null,
  children,
}) {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--sikau-bg)] text-[var(--sikau-text)]">
      <AppHeader
        embedded={embedded}
        activePortal={portal}
        standaloneUrl={standaloneUrl}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className={`flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 ${
          embedded ? 'py-4' : 'py-6 sm:py-8'
        } focus:outline-none`}
      >
        {title || subtitle || headerActions ? (
          <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="min-w-0">
              {title ? (
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--sikau-text)] m-0">
                  {title}
                </h1>
              ) : null}
              {subtitle ? (
                <p className="text-sm sm:text-base text-[var(--sikau-text-muted)] mt-1 mb-0">
                  {subtitle}
                </p>
              ) : null}
            </div>
            {headerActions ? (
              <div className="flex flex-wrap items-center gap-2 shrink-0">{headerActions}</div>
            ) : null}
          </div>
        ) : null}

        {statusBanner ? <div className="mb-5">{statusBanner}</div> : null}

        {Array.isArray(navItems) && navItems.length > 0 ? (
          <nav
            data-sikau-nav="true"
            aria-label={title ? `${title} sections` : 'Workspace sections'}
            className="no-print mb-6 flex flex-wrap gap-2 border-b border-[var(--sikau-border)] pb-3"
          >
            {navItems.map((item) => {
              const isActive = String(item.id) === String(activeNav);
              const Icon = item.icon || null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNav && onSelectNav(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  data-active={isActive ? 'true' : 'false'}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#9333EA] via-[#4F46E5] to-[#2563EB] text-white border-transparent shadow-sm'
                      : 'bg-[var(--sikau-surface)] text-[var(--sikau-text)] border-[var(--sikau-border)] hover:bg-[var(--sikau-surface-muted)] hover:border-[#6941D9]/60 dark:hover:border-[#8B5CF6]/60'
                  }`}
                >
                  {Icon ? <Icon className="w-4 h-4 shrink-0" aria-hidden="true" /> : null}
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && item.badge > 0 ? (
                    <span
                      className={`ml-0.5 px-1.5 py-0.5 rounded-full text-xs font-bold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--sikau-surface-muted)] text-[var(--sikau-text)] border border-[var(--sikau-border)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        ) : null}

        <div className="min-w-0">{children}</div>
      </main>
    </div>
  );
}

export default PortalShell;
