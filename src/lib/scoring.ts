import { THRESHOLDS, SCORING_VERSION } from "@/config/thresholds";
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
  hasData: boolean;
}

function categoryScore(checks: SecurityCheck[], ids: string[]): CategoryResult {
  const relevant = checks.filter((c) => ids.includes(c.id));
  if (relevant.length === 0) return { score: 0, hasData: false };

  const known = relevant.filter((c) => c.status !== "unavailable");
  if (known.length === 0) return { score: 0, hasData: false };

  const raw = known.reduce((sum, c) => {
    if (c.status === "fail") return sum + 100;
    if (c.status === "warning") return sum + 50;
    return sum;
  }, 0);

  return { score: clamp(raw / known.length), hasData: true };
}

function computeCoverage(checks: SecurityCheck[]): number {
  const cw = THRESHOLDS.checkWeights as Record<string, number>;
  let coveredWeight = 0;
  for (const c of checks) {
    if (c.status !== "unavailable" && cw[c.id] !== undefined) {
      coveredWeight += cw[c.id];
    }
  }
  return Math.round(coveredWeight);
}

export function computeScore(
  verdict: IdentityVerdict,
  checks: SecurityCheck[],
  coverageMin?: number,
  copycatMatch?: { name: string; symbol: string } | null
): RiskScoreBreakdown {
  const contract = categoryScore(checks, ["mint_authority", "freeze_authority", "token2022_risk", "metadata_mutability"]);
  const liquidity = categoryScore(checks, ["liquidity", "pool_age", "liquidity_concentration", "price_dispersion"]);
  const holder = categoryScore(checks, ["holder_concentration"]);
  const trading = categoryScore(checks, ["buy_sell_ratio", "trading_concentration"]);

  const w = THRESHOLDS.weights;

  const allCategories = [
    { score: contract.score, weight: w.contractAuthorities, hasData: contract.hasData },
    { score: liquidity.score, weight: w.liquidityHealth, hasData: liquidity.hasData },
    { score: holder.score, weight: w.holderConcentration, hasData: holder.hasData },
    { score: trading.score, weight: w.tradingSignals, hasData: trading.hasData },
  ];

  const known = allCategories.filter((c) => c.hasData);
  const totalWeight = known.reduce((s, c) => s + c.weight, 0);
  const weighted =
    totalWeight > 0
      ? known.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight
      : 0;

  const total = clamp(Math.round(weighted));
  const coverage = computeCoverage(checks);
  const unavailableChecks = checks.filter((c) => c.status === "unavailable");
  const missingChecks = unavailableChecks.map((c) => c.label);

  const base = {
    contractAuthorities: Math.round(contract.score),
    liquidityHealth: Math.round(liquidity.score),
    holderConcentration: Math.round(holder.score),
    tradingSignals: Math.round(trading.score),
    total,
    coverage,
    scoringVersion: SCORING_VERSION,
    missingChecks,
  };

  // ── Copycat floors: applied before coverage check — identity alone determines risk ──
  if (verdict === "copycat_detected") {
    // Exact/lookalike match against a notable token → always High
    const reason = copycatMatch
      ? `impersonates ${copycatMatch.name} (${copycatMatch.symbol}), a major token`
      : "impersonates a major token";
    const numeric = numericLabel(total);
    return {
      ...base,
      label: "High",
      ...(numeric !== "High" ? { labelOverrideReason: reason } : {}),
    };
  }

  if (verdict === "possible_impersonator") {
    // Brand-in-name or edit-distance match → at least Caution
    const reason = copycatMatch
      ? `uses the ${copycatMatch.name} name; not the official token`
      : "possible copycat; not the official token";
    const numeric = numericLabel(total);
    const label: RiskLabel = numeric === "Low" ? "Caution" : numeric;
    return {
      ...base,
      label,
      ...(label !== numeric ? { labelOverrideReason: reason } : {}),
    };
  }

  // Below coverage threshold → not enough data to score reliably
  if (coverage < (coverageMin ?? THRESHOLDS.coverageThreshold)) {
    return { ...base, label: "Not enough data" };
  }

  const failCount = checks.filter((c) => c.status === "fail").length;

  if (verdict === "unlisted") {
    const hasHighRiskExtensions = checks.some((c) => c.id === "token2022_risk" && c.status === "fail");
    const hasFreezeActive = checks.some((c) => c.id === "freeze_authority" && c.status === "warning");
    const hasLiqFail = checks.some((c) => c.id === "liquidity" && c.status === "fail");
    const hasAgeFail = checks.some((c) => c.id === "pool_age" && c.status === "fail");

    if (hasHighRiskExtensions || failCount >= 2) {
      const numeric = numericLabel(total);
      const label: RiskLabel = numeric === "Low" || numeric === "Caution" ? "High" : numeric;
      const reason = failCount >= 2
        ? `unlisted with ${failCount} failed check${failCount !== 1 ? "s" : ""}`
        : "unlisted with high-risk token extensions";
      return { ...base, label, ...(label !== numeric ? { labelOverrideReason: reason } : {}) };
    }
    if (hasFreezeActive || hasLiqFail || hasAgeFail) {
      const numeric = numericLabel(total);
      const label: RiskLabel = numeric === "Low" ? "Caution" : numeric;
      const reasons: string[] = [];
      if (hasFreezeActive) reasons.push("freeze authority");
      if (hasLiqFail) reasons.push("low liquidity");
      if (hasAgeFail) reasons.push("new pool");
      return {
        ...base,
        label,
        ...(label !== numeric ? { labelOverrideReason: `unlisted with ${reasons.join(", ")}` } : {}),
      };
    }
  }

  // Any fail → label can't be Low (at least Caution)
  if (failCount > 0) {
    const numeric = numericLabel(total);
    const label: RiskLabel = numeric === "Low" ? "Caution" : numeric;
    return {
      ...base,
      label,
      ...(label !== numeric
        ? { labelOverrideReason: `${failCount} failed check${failCount !== 1 ? "s" : ""}` }
        : {}),
    };
  }

  return { ...base, label: numericLabel(total) };
}
