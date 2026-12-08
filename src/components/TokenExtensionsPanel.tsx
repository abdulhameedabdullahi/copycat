"use client";

import { useState } from "react";
import type { TokenExtension } from "@/types";

const SEVERITY_CONFIG = {
  high: { dot: "bg-danger", text: "text-danger", badge: "bg-danger-soft text-danger" },
  medium: { dot: "bg-caution", text: "text-caution", badge: "bg-caution-soft text-caution" },
  low: { dot: "bg-caution opacity-70", text: "text-caution", badge: "bg-caution-soft text-caution opacity-80" },
  info: { dot: "bg-unlisted", text: "text-ink-muted", badge: "bg-unlisted-soft text-unlisted" },
};

function ExtensionRow({ ext }: { ext: TokenExtension }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = SEVERITY_CONFIG[ext.severity];

  return (
    <div className="rounded-[2px] border border-line bg-surface-raised overflow-hidden">
      <button
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dot}`} aria-hidden="true" />
        <span className="type-label text-ink flex-1 min-w-0 truncate">
          {ext.label}
          {ext.value && (
            <span className="font-normal text-ink-muted"> · {ext.value}</span>
          )}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`type-label px-2 py-0.5 rounded-[2px] capitalize ${cfg.badge}`}>
            {ext.severity === "info" ? "Info" : ext.severity}
          </span>
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square"
            className={`text-ink-muted transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </button>
      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-line">
          <p className="type-body text-ink-muted leading-relaxed">{ext.whyItMatters}</p>
          {ext.value && ext.severity !== "info" && (
            <div className="mt-2 type-small text-ink-muted">
              <span className="opacity-60">Address </span>
              <span className="type-address break-all">{ext.value}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function TokenExtensionsPanel({ extensions }: { extensions: TokenExtension[] }) {
  if (extensions.length === 0) return null;

  const hasRisky = extensions.some((e) => e.severity === "high" || e.severity === "medium");
  const headerNote = hasRisky
    ? `${extensions.filter((e) => e.severity === "high" || e.severity === "medium").length} risky`
    : "Info only";

  return (
    <div className="bg-surface-raised border border-line rounded-[6px] p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="type-heading text-ink">Token-2022 extensions</h2>
        <span className={`type-small px-2 py-0.5 rounded-[2px] ${hasRisky ? "bg-danger-soft text-danger" : "bg-unlisted-soft text-unlisted"}`}>
          {headerNote}
        </span>
      </div>
      <div className="space-y-2">
        {extensions.map((ext) => (
          <ExtensionRow key={ext.type} ext={ext} />
        ))}
      </div>
    </div>
  );
}
