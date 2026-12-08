"use client";

import { useState } from "react";
import type { SecurityCheck } from "@/types";

const STATUS_CONFIG = {
  pass: { icon: "✓", label: "Pass", classes: "bg-green-50 text-green-700 border-green-200" },
  warning: { icon: "▲", label: "Warning", classes: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  fail: { icon: "✕", label: "Fail", classes: "bg-red-50 text-red-700 border-red-200" },
  unavailable: { icon: "–", label: "Unavailable", classes: "bg-gray-50 text-gray-500 border-gray-200" },
};

export function SecurityCheckRow({ check }: { check: SecurityCheck }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = STATUS_CONFIG[check.status];
  const hasExplanation = !!check.explanation;

  return (
    <div className={`rounded-lg border ${cfg.classes} overflow-hidden`}>
      <button
        className="w-full flex items-center justify-between px-4 py-3 text-left"
        onClick={() => hasExplanation && setExpanded((v) => !v)}
        disabled={!hasExplanation}
      >
        <div className="flex items-center gap-3">
          <span className="font-bold text-base w-4 text-center">{cfg.icon}</span>
          <div>
            <div className="font-medium text-sm">{check.label}</div>
            {check.rawValue && (
              <div className="text-xs opacity-70 font-mono mt-0.5">{check.rawValue}</div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide opacity-70">
            {cfg.label}
          </span>
          {hasExplanation && (
            <span className="text-xs opacity-50">{expanded ? "▲" : "▼"}</span>
          )}
        </div>
      </button>

      {expanded && check.explanation && (
        <div className="px-4 pb-3 pt-0 text-sm opacity-80 border-t border-current border-opacity-10">
          {check.explanation}
        </div>
      )}
    </div>
  );
}
