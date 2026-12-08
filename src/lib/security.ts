import { THRESHOLDS } from "@/config/thresholds";
import type { SecurityCheck, CheckStatus } from "@/types";
import type { TokenSecurityInfo, PoolData } from "./coingecko";
import type { MintAccountInfo, LargestHolder } from "./solana";

function check(
  id: string,
  label: string,
  status: CheckStatus,
  rawValue: string | null
): SecurityCheck {
  return { id, label, status, rawValue, explanation: null };
}

export interface SecurityInputs {
  mintInfo: MintAccountInfo | null;
  largestHolders: LargestHolder[];
  securityInfo: TokenSecurityInfo | null;
  pools: PoolData | null;
}

// Resolve authority value with Solana RPC as source of truth.
// CoinGecko can return strings like "no", "unknown", or an address.
function resolveAuthority(
  rpcValue: string | null | undefined, // from MintAccountInfo (null = revoked)
  rpcDataAvailable: boolean,
  cgValue: string | null | undefined,  // from CoinGecko
): "revoked" | "active" | "unavailable" {
  if (rpcDataAvailable) {
    // Solana RPC had data: null means revoked, string means active
    return rpcValue === null ? "revoked" : "active";
  }
  // Fall back to CoinGecko interpretation
  if (cgValue === undefined || cgValue === "unknown") return "unavailable";
  if (!cgValue || cgValue === "null" || cgValue === "no" || cgValue === "none") return "revoked";
  return "active";
}

// Interpret CoinGecko's is_honeypot field which can be boolean or string.
function resolveHoneypot(
  raw: boolean | string | null | undefined
): "pass" | "fail" | "unavailable" {
  if (raw === false || raw === "no") return "pass";
  if (raw === true || raw === "yes") return "fail";
  return "unavailable"; // null, undefined, "unknown", or anything else
}

export function runSecurityChecks(inputs: SecurityInputs): SecurityCheck[] {
  const checks: SecurityCheck[] = [];
  const hasRpcData = inputs.mintInfo !== null;

  // ── Mint authority ─────────────────────────────────────────────────────────
  const mintState = resolveAuthority(
    inputs.mintInfo?.mintAuthority,
    hasRpcData,
    inputs.securityInfo?.data?.attributes?.mint_authority
  );
  if (mintState === "unavailable") {
    checks.push(check("mint_authority", "Mint authority", "unavailable", null));
  } else if (mintState === "revoked") {
    checks.push(check("mint_authority", "Mint authority", "pass", "Revoked"));
  } else {
    const addr = inputs.mintInfo?.mintAuthority ??
      inputs.securityInfo?.data?.attributes?.mint_authority ?? "";
    checks.push(check("mint_authority", "Mint authority", "warning", `Active: ${String(addr).slice(0, 8)}…`));
  }

  // ── Freeze authority ───────────────────────────────────────────────────────
  const freezeState = resolveAuthority(
    inputs.mintInfo?.freezeAuthority,
    hasRpcData,
    inputs.securityInfo?.data?.attributes?.freeze_authority
  );
  if (freezeState === "unavailable") {
    checks.push(check("freeze_authority", "Freeze authority", "unavailable", null));
  } else if (freezeState === "revoked") {
    checks.push(check("freeze_authority", "Freeze authority", "pass", "Revoked"));
  } else {
    const addr = inputs.mintInfo?.freezeAuthority ??
      inputs.securityInfo?.data?.attributes?.freeze_authority ?? "";
    checks.push(check("freeze_authority", "Freeze authority", "warning", `Active: ${String(addr).slice(0, 8)}…`));
  }

  // ── Liquidity (sum across all pools) ──────────────────────────────────────
  const poolsData = inputs.pools?.data ?? [];
  if (poolsData.length === 0) {
    checks.push(check("liquidity", "Pool liquidity", "unavailable", null));
  } else {
    const totalLiquidity = poolsData.reduce((sum, p) => {
      const v = parseFloat(p.attributes?.reserve_in_usd ?? "0");
      return isNaN(v) ? sum : sum + v;
    }, 0);
    const label = `$${Math.round(totalLiquidity).toLocaleString()}`;
    if (totalLiquidity >= THRESHOLDS.liquidity.healthy) {
      checks.push(check("liquidity", "Pool liquidity", "pass", label));
    } else if (totalLiquidity >= THRESHOLDS.liquidity.low) {
      checks.push(check("liquidity", "Pool liquidity", "warning", label));
    } else {
      checks.push(check("liquidity", "Pool liquidity", "fail", label));
    }
  }

  // ── Pool age (oldest = main pool) ─────────────────────────────────────────
  const pool = poolsData[0]?.attributes;
  const poolCreatedAt = pool?.pool_created_at ? new Date(pool.pool_created_at) : null;
  const poolAgeDays = poolCreatedAt
    ? Math.floor((Date.now() - poolCreatedAt.getTime()) / (1000 * 60 * 60 * 24))
    : null;

  if (poolAgeDays === null) {
    checks.push(check("pool_age", "Pool age", "unavailable", null));
  } else if (poolAgeDays >= THRESHOLDS.poolAge.mature) {
    checks.push(check("pool_age", "Pool age", "pass", `${poolAgeDays} days`));
  } else if (poolAgeDays >= THRESHOLDS.poolAge.new) {
    checks.push(check("pool_age", "Pool age", "warning", `${poolAgeDays} days`));
  } else {
    checks.push(check("pool_age", "Pool age", "fail", `${poolAgeDays} days`));
  }

  // ── Top holder concentration ───────────────────────────────────────────────
  const cgHolders = inputs.securityInfo?.data?.attributes?.top_holders;
  let top10Share: number | null = null;

  if (cgHolders && cgHolders.length > 0) {
    top10Share = cgHolders
      .slice(0, 10)
      .reduce((sum, h) => sum + (h.percentage ?? 0), 0);
  } else if (inputs.largestHolders.length > 0 && inputs.mintInfo?.supply) {
    const totalSupply = BigInt(inputs.mintInfo.supply);
    const top10Amount = inputs.largestHolders
      .slice(0, 10)
      .reduce((sum, h) => sum + BigInt(h.amount), BigInt(0));
    top10Share = totalSupply > 0
      ? Number((top10Amount * BigInt(10000)) / totalSupply) / 100
      : null;
  }

  if (top10Share === null) {
    checks.push(check("holder_concentration", "Top 10 holder share", "unavailable", null));
  } else if (top10Share <= THRESHOLDS.holderConcentration.low) {
    checks.push(check("holder_concentration", "Top 10 holder share", "pass", `${top10Share.toFixed(1)}%`));
  } else if (top10Share <= THRESHOLDS.holderConcentration.medium) {
    checks.push(check("holder_concentration", "Top 10 holder share", "warning", `${top10Share.toFixed(1)}%`));
  } else {
    checks.push(check("holder_concentration", "Top 10 holder share", "fail", `${top10Share.toFixed(1)}%`));
  }

  // ── Honeypot / sell restriction ────────────────────────────────────────────
  const honeypotStatus = resolveHoneypot(inputs.securityInfo?.data?.attributes?.is_honeypot);
  if (honeypotStatus === "unavailable") {
    checks.push(check("honeypot", "Sell restriction / honeypot", "unavailable", null));
  } else if (honeypotStatus === "pass") {
    checks.push(check("honeypot", "Sell restriction / honeypot", "pass", "None detected"));
  } else {
    checks.push(check("honeypot", "Sell restriction / honeypot", "fail", "Detected"));
  }

  // ── Buy/sell imbalance ─────────────────────────────────────────────────────
  // Warn only when one side is more than 2× the other.
  const txns = pool?.transactions?.h24;
  const buys = txns?.buys ?? null;
  const sells = txns?.sells ?? null;

  if (buys === null || sells === null) {
    checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "unavailable", null));
  } else {
    const rawLabel = `${buys} buys / ${sells} sells`;
    const minSide = Math.min(buys, sells);
    const maxSide = Math.max(buys, sells);
    const ratio = minSide > 0 ? maxSide / minSide : (maxSide > 0 ? Infinity : 1);

    if (ratio <= THRESHOLDS.buySellRatio.balanced) {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "pass", rawLabel));
    } else if (ratio < THRESHOLDS.buySellRatio.imbalanced) {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "warning", rawLabel));
    } else {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "fail", rawLabel));
    }
  }

  return checks;
}
