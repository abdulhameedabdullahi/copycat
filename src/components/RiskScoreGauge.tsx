"use client";

import type { RiskScoreBreakdown } from "@/types";
import { THRESHOLDS } from "@/config/thresholds";

const LABEL_CONFIG = {
  Low: { textClass: "text-lime-text", barClass: "bg-lime" },
  Caution: { textClass: "text-caution", barClass: "bg-caution" },
  High: { textClass: "text-danger", barClass: "bg-danger" },
  "Not enough data": { textClass: "text-unlisted", barClass: "bg-unlisted" },
};

function categoryBarClass(value: number) {
  if (value >= 60) return "bg-danger";
  if (value >= 30) return "bg-caution";
  return "bg-lime";
}

export function RiskScoreGauge({ score }: { score: RiskScoreBreakdown }) {
  const cfg = LABEL_CONFIG[score.label];
  const isInsufficient = score.label === "Not enough data";

  const breakdown = [
    { key: "contractAuthorities", label: "Contract", value: score.contractAuthorities, weight: THRESHOLDS.weights.contractAuthorities },
    { key: "liquidityHealth",     label: "Liquidity", value: score.liquidityHealth,     weight: THRESHOLDS.weights.liquidityHealth },
    { key: "holderConcentration", label: "Holders",   value: score.holderConcentration, weight: THRESHOLDS.weights.holderConcentration },
    { key: "tradingSignals",      label: "Trading",   value: score.tradingSignals,      weight: THRESHOLDS.weights.tradingSignals },
  ];

  return (
    <div className="bg-surface-raised border border-line rounded-[6px] p-6">
      <div className="flex items-start justify-between mb-5">
        <div>
          <h2 className="type-heading text-ink">Security risk</h2>
          <div className="type-small text-ink-muted mt-0.5">
            Evidence coverage: {score.coverage}%
          </div>
        </div>
        <div className="text-right">
          {isInsufficient ? (
            <div className={`type-label ${cfg.textClass}`}>Not enough data</div>
          ) : (
            <>
              <div className={`type-title ${cfg.textClass}`}>
                {score.total}
                <span className="type-body text-ink-muted">/100</span>
              </div>
              <div className={`type-label ${cfg.textClass}`}>{score.label} risk</div>
              {score.labelOverrideReason && (
                <div className="type-small text-ink-muted mt-0.5 max-w-[200px]">
                  Score {score.total}/100 · Raised to {score.label}: {score.labelOverrideReason}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Main bar */}
      <div className="h-2 bg-line rounded-full overflow-hidden mb-4">
        <div
          className={`h-full rounded-full transition-all ${isInsufficient ? "bg-unlisted opacity-40" : cfg.barClass}`}
          style={{ width: isInsufficient ? `${score.coverage}%` : `${score.total}%` }}
        />
      </div>

      {/* Missing checks note */}
      {score.missingChecks.length > 0 && (
        <p className="type-small text-ink-muted mb-4">
          No data for: {score.missingChecks.join(", ")}
        </p>
      )}

      {/* Category breakdown */}
      <div className="space-y-2">
        {breakdown.map((cat) => (
          <div key={cat.key} className="flex items-center gap-3">
            <span className="type-small text-ink-muted w-16 shrink-0">{cat.label}</span>
            <div className="flex-1 h-1 bg-line rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${categoryBarClass(cat.value)}`}
                style={{ width: `${cat.value}%` }}
              />
            </div>
            <span className="type-small text-ink-muted shrink-0 text-right w-10 sm:w-28">
              <span className="sm:hidden">{cat.value}</span>
              <span className="hidden sm:inline">{cat.value}/100 · {cat.weight}%</span>
            </span>
          </div>
        ))}
      </div>

      <p className="type-small text-ink-muted mt-4">
        Scoring v{score.scoringVersion}
      </p>
    </div>
  );
}
