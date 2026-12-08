import { THRESHOLDS } from "@/config/thresholds";
import type { SecurityCheck, IdentityVerdict, RiskScoreBreakdown, RiskLabel } from "@/types";

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function label(score: number): RiskLabel {
  if (score < THRESHOLDS.labels.low) return "Low";
  if (score < THRESHOLDS.labels.caution) return "Caution";
  return "High";
}

function categoryScore(checks: SecurityCheck[], ids: string[]): number {
  const relevant = checks.filter((c) => ids.includes(c.id));
  if (relevant.length === 0) return 0;

  const known = relevant.filter((c) => c.status !== "unavailable");
  if (known.length === 0) return 0; // unknown → no penalty

  const score = known.reduce((sum, c) => {
    if (c.status === "fail") return sum + 100;
    if (c.status === "warning") return sum + 50;
    return sum; // pass → 0
  }, 0);

  return clamp(score / known.length);
}

export function computeScore(
  verdict: IdentityVerdict,
  checks: SecurityCheck[]
): RiskScoreBreakdown {
  // Identity confidence score
  const identityScore = THRESHOLDS.identity[verdict];

  // Category scores from individual checks
  const contractScore = categoryScore(checks, ["mint_authority", "freeze_authority"]);
  const liquidityScore = categoryScore(checks, ["liquidity", "pool_age"]);
  const holderScore = categoryScore(checks, ["holder_concentration"]);
  const tradingScore = categoryScore(checks, ["honeypot", "buy_sell_ratio"]);

  const w = THRESHOLDS.weights;
  const weighted =
    (identityScore * w.identityConfidence +
      contractScore * w.contractAuthorities +
      liquidityScore * w.liquidityHealth +
      holderScore * w.holderConcentration +
      tradingScore * w.tradingSignals) /
    100;

  const total = clamp(Math.round(weighted));

  // "Possible impersonator" always → High regardless of score
  const finalLabel: RiskLabel =
    verdict === "possible_impersonator" ? "High" : label(total);

  return {
    identityConfidence: identityScore,
    contractAuthorities: contractScore,
    liquidityHealth: liquidityScore,
    holderConcentration: holderScore,
    tradingSignals: tradingScore,
    total,
    label: finalLabel,
  };
}
