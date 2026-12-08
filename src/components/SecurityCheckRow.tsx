"use client";

import { useState } from "react";
import type { SecurityCheck } from "@/types";

const STATUS_CONFIG = {
  pass: {
    label: "Passed",
    badgeBg: "bg-lime-soft",
    badgeText: "text-lime-text",
    icon: (
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    ),
  },
  warning: {
    label: "Warning",
    badgeBg: "bg-caution-soft",
    badgeText: "text-caution",
    icon: (
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" aria-hidden="true">
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
  },
  fail: {
    label: "Fail",
    badgeBg: "bg-danger-soft",
    badgeText: "text-danger",
    icon: (
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" aria-hidden="true">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    ),
  },
  info: {
    label: "Info",
    badgeBg: "bg-unlisted-soft",
    badgeText: "text-ink-muted",
    icon: (
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="11" x2="12" y2="17" />
        <line x1="12" y1="7" x2="12.01" y2="7" />
      </svg>
    ),
  },
  unavailable: {
    label: "Unavailable",
    badgeBg: "bg-unlisted-soft",
    badgeText: "text-unlisted",
    icon: (
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    ),
  },
};

export function SecurityCheckRow({ check }: { check: SecurityCheck }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = STATUS_CONFIG[check.status];
  const hasDetail = !!(check.explanation || check.evidence);

  return (
    <div className="rounded-[2px] border border-line bg-surface-raised overflow-hidden">
      <button
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
        onClick={() => hasDetail && setExpanded((v) => !v)}
        disabled={!hasDetail}
        aria-expanded={hasDetail ? expanded : undefined}
      >
        <span className={`shrink-0 ${cfg.badgeText}`}>{cfg.icon}</span>
        <span className="type-label text-ink flex-1 min-w-0 truncate">
          {check.label}
          {check.rawValue && (
            <span className="font-normal text-ink-muted"> · {check.rawValue}</span>
          )}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`inline-flex items-center gap-1 type-label px-2 py-0.5 rounded-[2px] ${cfg.badgeBg} ${cfg.badgeText} whitespace-nowrap`}>
            {cfg.icon}
            <span className="hidden sm:inline">{cfg.label}</span>
          </span>
          {hasDetail && (
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square"
              className={`text-ink-muted transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-line space-y-3">
          {check.explanation && (
            <p className="type-body text-ink-muted leading-relaxed">{check.explanation}</p>
          )}
          {check.evidence && (
            <div className="space-y-1">
              {check.evidence.authorityAddress && (
                <div className="type-small text-ink-muted">
                  <span className="text-ink-muted opacity-60">Address </span>
                  <span className="type-address break-all">{check.evidence.authorityAddress}</span>
                </div>
              )}
              <div className="type-small text-ink-muted">
                <span className="opacity-60">Source </span>{check.evidence.dataSource}
              </div>
              <div className="type-small text-ink-muted">
                <span className="opacity-60">Observed </span>
                {new Date(check.evidence.observedAt).toLocaleString()}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
