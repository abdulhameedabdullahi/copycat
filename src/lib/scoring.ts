import { THRESHOLDS } from "@/config/thresholds";
import type { SecurityCheck, IdentityVerdict, RiskScoreBreakdown, RiskLabel } from "@/types";

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function numericLabel(score: number): RiskLabel {
  if (score < THRESHOLDS.labels.low) return "Low";
  if (score < THRESHOLDS.labels.caution) return "Caution";
  return "High";
}

interface CategoryResult {
  score: number;
  hasData: boolean; // false when every check in this category is unavailable
}

function categoryScore(checks: SecurityCheck[], ids: string[]): CategoryResult {
  const relevant = checks.filter((c) => ids.includes(c.id));
  if (relevant.length === 0) return { score: 0, hasData: false };

  const known = relevant.filter((c) => c.status !== "unavailable");
  if (known.length === 0) return { score: 0, hasData: false };

  const raw = known.reduce((sum, c) => {
    if (c.status === "fail") return sum + 100;
    if (c.status === "warning") return sum + 50;
    return sum; // pass → 0
  }, 0);

  return { score: clamp(raw / known.length), hasData: true };
}

export function computeScore(
  verdict: IdentityVerdict,
  checks: SecurityCheck[]
): RiskScoreBreakdown {
  const identityScore = THRESHOLDS.identity[verdict];
  const contract = categoryScore(checks, ["mint_authority", "freeze_authority"]);
  const liquidity = categoryScore(checks, ["liquidity", "pool_age"]);
  const holder = categoryScore(checks, ["holder_concentration"]);
  const trading = categoryScore(checks, ["honeypot", "buy_sell_ratio"]);

  const w = THRESHOLDS.weights;

  // Only include categories we have real data for in the weighted average.
  // Unavailable categories are excluded so they neither inflate nor deflate the score.
  const allCategories = [
    { score: identityScore, weight: w.identityConfidence, hasData: true },
    { score: contract.score, weight: w.contractAuthorities, hasData: contract.hasData },
    { score: liquidity.score, weight: w.liquidityHealth, hasData: liquidity.hasData },
    { score: holder.score, weight: w.holderConcentration, hasData: holder.hasData },
    { score: trading.score, weight: w.tradingSignals, hasData: trading.hasData },
  ];

  const known = allCategories.filter((c) => c.hasData);
  const totalWeight = known.reduce((s, c) => s + c.weight, 0);
  const weighted = totalWeight > 0
    ? known.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight
    : identityScore;

  const total = clamp(Math.round(weighted));

  // "Possible impersonator" always → High
  if (verdict === "possible_impersonator") {
    return {
      identityConfidence: identityScore,
      contractAuthorities: contract.score,
      liquidityHealth: liquidity.score,
      holderConcentration: holder.score,
      tradingSignals: trading.score,
      total,
      label: "High",
      missingChecks: [],
    };
  }

  // "Not enough data" threshold: verified tokens tolerate more missing checks
  // (e.g. USDC holder data unavailable via RPC is expected, not suspicious).
  const unavailable = checks.filter((c) => c.status === "unavailable");
  const nedThreshold = verdict === "verified" ? 3 : 2;
  if (unavailable.length >= nedThreshold) {
    return {
      identityConfidence: identityScore,
      contractAuthorities: contract.score,
      liquidityHealth: liquidity.score,
      holderConcentration: holder.score,
      tradingSignals: trading.score,
      total,
      label: "Not enough data",
      missingChecks: unavailable.map((c) => c.label),
    };
  }

  return {
    identityConfidence: identityScore,
    contractAuthorities: contract.score,
    liquidityHealth: liquidity.score,
    holderConcentration: holder.score,
    tradingSignals: trading.score,
    total,
    label: numericLabel(total),
    missingChecks: [],
  };
}
