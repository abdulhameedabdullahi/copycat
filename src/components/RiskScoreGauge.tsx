"use client";

import type { RiskScoreBreakdown } from "@/types";
import { THRESHOLDS } from "@/config/thresholds";

const LABEL_COLORS = {
  Low: "text-green-600",
  Caution: "text-yellow-600",
  High: "text-red-600",
};

const BAR_COLORS = {
  Low: "bg-green-500",
  Caution: "bg-yellow-500",
  High: "bg-red-500",
};

const CATEGORY_LABELS: Record<keyof typeof THRESHOLDS.weights, string> = {
  identityConfidence: "Identity",
  contractAuthorities: "Contract",
  liquidityHealth: "Liquidity",
  holderConcentration: "Holders",
  tradingSignals: "Trading",
};

export function RiskScoreGauge({ score }: { score: RiskScoreBreakdown }) {
  const barColor = BAR_COLORS[score.label];
  const labelColor = LABEL_COLORS[score.label];

  const breakdown: Array<{ key: string; label: string; value: number; weight: number }> = [
    { key: "identityConfidence", label: "Identity", value: score.identityConfidence, weight: THRESHOLDS.weights.identityConfidence },
    { key: "contractAuthorities", label: "Contract", value: score.contractAuthorities, weight: THRESHOLDS.weights.contractAuthorities },
    { key: "liquidityHealth", label: "Liquidity", value: score.liquidityHealth, weight: THRESHOLDS.weights.liquidityHealth },
    { key: "holderConcentration", label: "Holders", value: score.holderConcentration, weight: THRESHOLDS.weights.holderConcentration },
    { key: "tradingSignals", label: "Trading", value: score.tradingSignals, weight: THRESHOLDS.weights.tradingSignals },
  ];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-900">Risk Score</h2>
        <div className="text-right">
          <span className={`text-4xl font-bold ${labelColor}`}>{score.total}</span>
          <span className="text-gray-400 text-lg">/100</span>
          <div className={`text-sm font-semibold ${labelColor}`}>{score.label} Risk</div>
        </div>
      </div>

      {/* Main bar */}
      <div className="h-3 bg-gray-100 rounded-full overflow-hidden mb-6">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${score.total}%` }}
        />
      </div>

      {/* Category breakdown */}
      <div className="space-y-2">
        {breakdown.map((cat) => (
          <div key={cat.key} className="flex items-center gap-3 text-sm">
            <span className="w-20 text-gray-500 shrink-0">{cat.label}</span>
            <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  cat.value >= 60 ? "bg-red-400" : cat.value >= 30 ? "bg-yellow-400" : "bg-green-400"
                }`}
                style={{ width: `${cat.value}%` }}
              />
            </div>
            <span className="w-8 text-right text-gray-500">{cat.value}</span>
            <span className="w-10 text-right text-gray-400 text-xs">{cat.weight}%w</span>
          </div>
        ))}
      </div>
    </div>
  );
}
