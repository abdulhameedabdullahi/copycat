import { THRESHOLDS } from "@/config/thresholds";
import type { SecurityCheck, CheckStatus, CheckEvidence } from "@/types";
import type { TokenSecurityInfo, PoolData } from "./coingecko";
import type { MintAccountInfo, LargestHolder } from "./solana";

function check(
  id: string,
  label: string,
  status: CheckStatus,
  rawValue: string | null,
  evidence: CheckEvidence | null = null
): SecurityCheck {
  return { id, label, status, rawValue, explanation: null, evidence };
}

export interface SecurityInputs {
  mintInfo: MintAccountInfo | null;
  largestHolders: LargestHolder[];
  securityInfo: TokenSecurityInfo | null;
  pools: PoolData | null;
}

function resolveAuthority(
  rpcValue: string | null | undefined,
  rpcDataAvailable: boolean,
  cgValue: string | null | undefined,
): "revoked" | "active" | "unavailable" {
  if (rpcDataAvailable) {
    return rpcValue === null ? "revoked" : "active";
  }
  if (cgValue === undefined || cgValue === "unknown") return "unavailable";
  if (!cgValue || cgValue === "null" || cgValue === "no" || cgValue === "none") return "revoked";
  return "active";
}

export function runSecurityChecks(inputs: SecurityInputs): SecurityCheck[] {
  const checks: SecurityCheck[] = [];
  const hasRpcData = inputs.mintInfo !== null;
  const observedAt = new Date().toISOString();

  // ── Mint authority ────────────────────────────────────────────────────────
  const mintState = resolveAuthority(
    inputs.mintInfo?.mintAuthority,
    hasRpcData,
    inputs.securityInfo?.data?.attributes?.mint_authority
  );
  if (mintState === "unavailable") {
    checks.push(check("mint_authority", "Mint authority", "unavailable", null, {
      rawValue: null,
      dataSource: "Solana RPC",
      observedAt,
    }));
  } else if (mintState === "revoked") {
    checks.push(check("mint_authority", "Mint authority", "pass", "Revoked", {
      rawValue: "Revoked",
      dataSource: hasRpcData ? "Solana RPC" : "CoinGecko",
      observedAt,
    }));
  } else {
    const fullAddr = String(
      inputs.mintInfo?.mintAuthority ??
      inputs.securityInfo?.data?.attributes?.mint_authority ?? ""
    );
    checks.push(check("mint_authority", "Mint authority", "warning", `Active: ${fullAddr.slice(0, 8)}…`, {
      rawValue: `Active`,
      authorityAddress: fullAddr,
      dataSource: hasRpcData ? "Solana RPC" : "CoinGecko",
      observedAt,
    }));
  }

  // ── Freeze authority ──────────────────────────────────────────────────────
  const freezeState = resolveAuthority(
    inputs.mintInfo?.freezeAuthority,
    hasRpcData,
    inputs.securityInfo?.data?.attributes?.freeze_authority
  );
  if (freezeState === "unavailable") {
    checks.push(check("freeze_authority", "Freeze authority", "unavailable", null, {
      rawValue: null,
      dataSource: "Solana RPC",
      observedAt,
    }));
  } else if (freezeState === "revoked") {
    checks.push(check("freeze_authority", "Freeze authority", "pass", "Revoked", {
      rawValue: "Revoked",
      dataSource: hasRpcData ? "Solana RPC" : "CoinGecko",
      observedAt,
    }));
  } else {
    const fullAddr = String(
      inputs.mintInfo?.freezeAuthority ??
      inputs.securityInfo?.data?.attributes?.freeze_authority ?? ""
    );
    checks.push(check("freeze_authority", "Freeze authority", "warning", `Active: ${fullAddr.slice(0, 8)}…`, {
      rawValue: `Active`,
      authorityAddress: fullAddr,
      dataSource: hasRpcData ? "Solana RPC" : "CoinGecko",
      observedAt,
    }));
  }

  // ── Liquidity ─────────────────────────────────────────────────────────────
  const poolsData = inputs.pools?.data ?? [];
  if (poolsData.length === 0) {
    checks.push(check("liquidity", "Pool liquidity", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const totalLiquidity = poolsData.reduce((sum, p) => {
      const v = parseFloat(p.attributes?.reserve_in_usd ?? "0");
      return isNaN(v) ? sum : sum + v;
    }, 0);
    const label = `$${Math.round(totalLiquidity).toLocaleString()}`;
    const ev: CheckEvidence = { rawValue: label, dataSource: "CoinGecko", observedAt };
    if (totalLiquidity >= THRESHOLDS.liquidity.healthy) {
      checks.push(check("liquidity", "Pool liquidity", "pass", label, ev));
    } else if (totalLiquidity >= THRESHOLDS.liquidity.low) {
      checks.push(check("liquidity", "Pool liquidity", "warning", label, ev));
    } else {
      checks.push(check("liquidity", "Pool liquidity", "fail", label, ev));
    }
  }

  // ── Pool age ──────────────────────────────────────────────────────────────
  const pool = poolsData[0]?.attributes;
  const poolCreatedAt = pool?.pool_created_at ? new Date(pool.pool_created_at) : null;
  const poolAgeDays = poolCreatedAt
    ? Math.floor((Date.now() - poolCreatedAt.getTime()) / (1000 * 60 * 60 * 24))
    : null;

  if (poolAgeDays === null) {
    checks.push(check("pool_age", "Pool age", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const label = `${poolAgeDays} days`;
    const ev: CheckEvidence = { rawValue: label, dataSource: "CoinGecko", observedAt };
    if (poolAgeDays >= THRESHOLDS.poolAge.mature) {
      checks.push(check("pool_age", "Pool age", "pass", label, ev));
    } else if (poolAgeDays >= THRESHOLDS.poolAge.new) {
      checks.push(check("pool_age", "Pool age", "warning", label, ev));
    } else {
      checks.push(check("pool_age", "Pool age", "fail", label, ev));
    }
  }

  // ── Holder concentration ──────────────────────────────────────────────────
  const cgHolders = inputs.securityInfo?.data?.attributes?.top_holders;
  let top10Share: number | null = null;
  let holderSource: "CoinGecko" | "Solana RPC" = "CoinGecko";

  if (cgHolders && cgHolders.length > 0) {
    top10Share = cgHolders
      .slice(0, 10)
      .reduce((sum, h) => sum + (h.percentage ?? 0), 0);
    holderSource = "CoinGecko";
  } else if (inputs.largestHolders.length > 0 && inputs.mintInfo?.supply) {
    const totalSupply = BigInt(inputs.mintInfo.supply);
    const top10Amount = inputs.largestHolders
      .slice(0, 10)
      .reduce((sum, h) => sum + BigInt(h.amount), BigInt(0));
    top10Share =
      totalSupply > 0
        ? Number((top10Amount * BigInt(10000)) / totalSupply) / 100
        : null;
    holderSource = "Solana RPC";
  }

  if (top10Share === null) {
    checks.push(check("holder_concentration", "Top 10 holder share", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const label = `${top10Share.toFixed(1)}%`;
    const ev: CheckEvidence = { rawValue: label, dataSource: holderSource, observedAt };
    if (top10Share <= THRESHOLDS.holderConcentration.low) {
      checks.push(check("holder_concentration", "Top 10 holder share", "pass", label, ev));
    } else if (top10Share <= THRESHOLDS.holderConcentration.medium) {
      checks.push(check("holder_concentration", "Top 10 holder share", "warning", label, ev));
    } else {
      checks.push(check("holder_concentration", "Top 10 holder share", "fail", label, ev));
    }
  }

  // ── Buy/sell imbalance ────────────────────────────────────────────────────
  const txns = pool?.transactions?.h24;
  const buys = txns?.buys ?? null;
  const sells = txns?.sells ?? null;

  if (buys === null || sells === null) {
    checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const rawLabel = `${buys} buys / ${sells} sells`;
    const ev: CheckEvidence = { rawValue: rawLabel, dataSource: "CoinGecko", observedAt };
    const minSide = Math.min(buys, sells);
    const maxSide = Math.max(buys, sells);
    const ratio = minSide > 0 ? maxSide / minSide : maxSide > 0 ? Infinity : 1;

    if (ratio <= THRESHOLDS.buySellRatio.balanced) {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "pass", rawLabel, ev));
    } else if (ratio < THRESHOLDS.buySellRatio.imbalanced) {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "warning", rawLabel, ev));
    } else {
      checks.push(check("buy_sell_ratio", "Buy/sell imbalance (24h)", "fail", rawLabel, ev));
    }
  }

  return checks;
}
