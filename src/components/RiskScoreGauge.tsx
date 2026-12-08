"use client";

import type { RiskScoreBreakdown } from "@/types";
import { THRESHOLDS } from "@/config/thresholds";

const LABEL_CONFIG = {
  Low: { textClass: "text-lime-text", barClass: "bg-lime" },
  Caution: { textClass: "text-caution", barClass: "bg-caution" },
  High: { textClass: "text-danger", barClass: "bg-danger" },
};

function categoryBarClass(value: number) {
  if (value >= 60) return "bg-danger";
  if (value >= 30) return "bg-caution";
  return "bg-lime";
}

export function RiskScoreGauge({ score }: { score: RiskScoreBreakdown }) {
  const cfg = LABEL_CONFIG[score.label];

  const breakdown = [
    { key: "identityConfidence", label: "Identity", value: score.identityConfidence, weight: THRESHOLDS.weights.identityConfidence },
    { key: "contractAuthorities", label: "Contract", value: score.contractAuthorities, weight: THRESHOLDS.weights.contractAuthorities },
    { key: "liquidityHealth", label: "Liquidity", value: score.liquidityHealth, weight: THRESHOLDS.weights.liquidityHealth },
    { key: "holderConcentration", label: "Holders", value: score.holderConcentration, weight: THRESHOLDS.weights.holderConcentration },
    { key: "tradingSignals", label: "Trading", value: score.tradingSignals, weight: THRESHOLDS.weights.tradingSignals },
  ];

  return (
    <div className="bg-surface-raised border border-line rounded-[6px] p-6">
      <div className="flex items-start justify-between mb-5">
        <h2 className="type-heading text-ink">Risk score</h2>
        <div className="text-right">
          <div className={`type-title ${cfg.textClass}`}>
            {score.total}
            <span className="type-body text-ink-muted">/100</span>
          </div>
          <div className={`type-label ${cfg.textClass}`}>{score.label} risk</div>
        </div>
      </div>

      {/* Main bar */}
      <div className="h-2 bg-line rounded-full overflow-hidden mb-6">
        <div
          className={`h-full rounded-full transition-all ${cfg.barClass}`}
          style={{ width: `${score.total}%` }}
        />
      </div>

      {/* Category breakdown */}
      <div className="space-y-2">
        {breakdown.map((cat) => (
          <div key={cat.key} className="flex items-center gap-3">
            <span className="type-small text-ink-muted w-20 shrink-0">{cat.label}</span>
            <div className="flex-1 h-1 bg-line rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${categoryBarClass(cat.value)}`}
                style={{ width: `${cat.value}%` }}
              />
            </div>
            <span className="type-figure text-ink-muted w-8 text-right">{cat.value}</span>
            <span className="type-small text-ink-muted w-10 text-right">{cat.weight}%w</span>
          </div>
        ))}
      </div>
    </div>
  );
}
