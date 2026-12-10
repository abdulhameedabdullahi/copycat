"use client";

import type { IdentityVerdict } from "@/types";

const CONFIG: Record<IdentityVerdict, {
  label: string;
  icon: React.ReactNode;
  bgClass: string;
  textClass: string;
}> = {
  verified: {
    label: "Verified",
    icon: (
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    ),
    bgClass: "bg-lime-soft",
    textClass: "text-lime-text",
  },
  copycat_detected: {
    label: "Copycat detected",
    icon: (
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    ),
    bgClass: "bg-danger-soft",
    textClass: "text-danger",
  },
  possible_impersonator: {
    label: "Possible copycat",
    icon: (
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
    bgClass: "bg-caution-soft",
    textClass: "text-caution",
  },
  unlisted: {
    label: "Unlisted",
    icon: (
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    ),
    bgClass: "bg-unlisted-soft",
    textClass: "text-unlisted",
  },
  conflicting: {
    label: "Caution",
    icon: (
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
    bgClass: "bg-caution-soft",
    textClass: "text-caution",
  },
};

export function VerdictBadge({ verdict }: { verdict: IdentityVerdict }) {
  const c = CONFIG[verdict];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[2px] type-label ${c.bgClass} ${c.textClass}`}>
      {c.icon}
      {c.label}
    </span>
  );
}
