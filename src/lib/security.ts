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
  // From Solana RPC (primary) or CoinGecko info (fallback)
  mintInfo: MintAccountInfo | null;
  largestHolders: LargestHolder[];
  // From CoinGecko
  securityInfo: TokenSecurityInfo | null;
  pools: PoolData | null;
}

export function runSecurityChecks(inputs: SecurityInputs): SecurityCheck[] {
  const checks: SecurityCheck[] = [];

  // ── Mint authority ─────────────────────────────────────────────────────────
  const mintAuthority =
    inputs.mintInfo?.mintAuthority ??
    inputs.securityInfo?.data?.attributes?.mint_authority;

  if (mintAuthority === undefined) {
    checks.push(check("mint_authority", "Mint authority", "unavailable", null));
  } else if (mintAuthority === null || mintAuthority === "null") {
    checks.push(check("mint_authority", "Mint authority", "pass", "Revoked"));
  } else {
    checks.push(
      check("mint_authority", "Mint authority", "warning", `Active: ${mintAuthority.slice(0, 8)}…`)
    );
  }

  // ── Freeze authority ───────────────────────────────────────────────────────
  const freezeAuthority =
    inputs.mintInfo?.freezeAuthority ??
    inputs.securityInfo?.data?.attributes?.freeze_authority;

  if (freezeAuthority === undefined) {
    checks.push(check("freeze_authority", "Freeze authority", "unavailable", null));
  } else if (freezeAuthority === null || freezeAuthority === "null") {
    checks.push(check("freeze_authority", "Freeze authority", "pass", "Revoked"));
  } else {
    checks.push(
      check("freeze_authority", "Freeze authority", "warning", `Active: ${freezeAuthority.slice(0, 8)}…`)
    );
  }

  // ── Liquidity ──────────────────────────────────────────────────────────────
  const pool = inputs.pools?.data?.[0]?.attributes;
  const liquidityUsd = pool?.reserve_in_usd ? parseFloat(pool.reserve_in_usd) : null;

  if (liquidityUsd === null) {
    checks.push(check("liquidity", "Pool liquidity", "unavailable", null));
  } else if (liquidityUsd >= THRESHOLDS.liquidity.healthy) {
    checks.push(check("liquidity", "Pool liquidity", "pass", `$${liquidityUsd.toLocaleString()}`));
  } else if (liquidityUsd >= THRESHOLDS.liquidity.low) {
    checks.push(check("liquidity", "Pool liquidity", "warning", `$${liquidityUsd.toLocaleString()}`));
  } else {
    checks.push(check("liquidity", "Pool liquidity", "fail", `$${liquidityUsd.toLocaleString()}`));
  }

  // ── Pool age ───────────────────────────────────────────────────────────────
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
  // Prefer CoinGecko info holders, fall back to RPC largest accounts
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
  const isHoneypot = inputs.securityInfo?.data?.attributes?.is_honeypot;

  if (isHoneypot === null || isHoneypot === undefined) {
    checks.push(check("honeypot", "Sell restriction / honeypot", "unavailable", null));
  } else if (isHoneypot === false) {
    checks.push(check("honeypot", "Sell restriction / honeypot", "pass", "None detected"));
  } else {
    checks.push(check("honeypot", "Sell restriction / honeypot", "fail", "Detected"));
  }

  // ── Buy/sell imbalance ─────────────────────────────────────────────────────
  const txns = pool?.transactions?.h24;
  const buys = txns?.buys ?? null;
  const sells = txns?.sells ?? null;

  if (buys === null || sells === null) {
    checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "unavailable", null));
  } else {
    const total = buys + sells;
    const sellRatio = total > 0 ? sells / total : 0;
    const rawLabel = `${buys} buys / ${sells} sells`;

    if (sellRatio <= THRESHOLDS.buySellRatio.balanced) {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "pass", rawLabel));
    } else if (sellRatio <= THRESHOLDS.buySellRatio.imbalanced) {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "warning", rawLabel));
    } else {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "fail", rawLabel));
    }
  }

  return checks;
}
