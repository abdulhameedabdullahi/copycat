"use client";

import { useState } from "react";
import type { SecurityCheck } from "@/types";

const STATUS_CONFIG = {
  pass: {
    label: "Pass",
    bgClass: "bg-lime-soft",
    textClass: "text-lime-text",
    borderClass: "border-lime-soft",
    icon: (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    ),
  },
  warning: {
    label: "Warning",
    bgClass: "bg-caution-soft",
    textClass: "text-caution",
    borderClass: "border-caution-soft",
    icon: (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
  },
  fail: {
    label: "Fail",
    bgClass: "bg-danger-soft",
    textClass: "text-danger",
    borderClass: "border-danger-soft",
    icon: (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    ),
  },
  unavailable: {
    label: "Unavailable",
    bgClass: "bg-unlisted-soft",
    textClass: "text-unlisted",
    borderClass: "border-unlisted-soft",
    icon: (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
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
  const hasExplanation = !!check.explanation;

  return (
    <div className={`rounded-[2px] border ${cfg.bgClass} ${cfg.borderClass} overflow-hidden`}>
      <button
        className={`w-full flex items-center justify-between px-4 py-3 text-left ${cfg.textClass}`}
        onClick={() => hasExplanation && setExpanded((v) => !v)}
        disabled={!hasExplanation}
        aria-expanded={hasExplanation ? expanded : undefined}
      >
        <div className="flex items-center gap-3">
          <span className="shrink-0">{cfg.icon}</span>
          <div>
            <div className="type-label">{check.label}</div>
            {check.rawValue && (
              <div className="type-address text-ink-muted mt-0.5">{check.rawValue}</div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {check.status !== "pass" && (
            <span className="type-label opacity-70">{cfg.label}</span>
          )}
          {hasExplanation && (
            <svg
              viewBox="0 0 24 24"
              width="12"
              height="12"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
              className={`transition-transform ${expanded ? "rotate-180" : ""}`}
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          )}
        </div>
      </button>

      {expanded && check.explanation && (
        <div className={`px-4 pb-3 pt-0 type-body border-t border-current border-opacity-10 ${cfg.textClass} opacity-80`}>
          {check.explanation}
        </div>
      )}
    </div>
  );
}
