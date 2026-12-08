"use client";

import type { IdentityVerdict } from "@/types";

const CONFIG: Record<IdentityVerdict, { label: string; classes: string; icon: string }> = {
  verified: {
    label: "Verified",
    icon: "✓",
    classes: "bg-green-100 text-green-800 border-green-200",
  },
  possible_impersonator: {
    label: "Possible Impersonator",
    icon: "⚠",
    classes: "bg-red-100 text-red-800 border-red-200",
  },
  unlisted: {
    label: "Unlisted",
    icon: "?",
    classes: "bg-yellow-100 text-yellow-800 border-yellow-200",
  },
  conflicting: {
    label: "Conflicting Metadata",
    icon: "!",
    classes: "bg-orange-100 text-orange-800 border-orange-200",
  },
};

export function VerdictBadge({ verdict }: { verdict: IdentityVerdict }) {
  const c = CONFIG[verdict];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold border ${c.classes}`}
    >
      <span>{c.icon}</span>
      {c.label}
    </span>
  );
}
