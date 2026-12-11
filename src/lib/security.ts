import { THRESHOLDS } from "@/config/thresholds";
import type { SecurityCheck, CheckStatus, CheckEvidence, TokenExtension, TokenMetadata, HolderOwnerConcentration, IdentityVerdict } from "@/types";
import type { TokenSecurityInfo, PoolData, TradeData } from "./coingecko";
import type { MintAccountInfo, LargestHolder, RawToken2022Extension } from "./solana";
import type { LookalikChar } from "./identity";

const KNOWN_QUOTE_MINTS = new Set([
  "So11111111111111111111111111111111111111112",         // Wrapped SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",      // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",       // USDT
]);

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
  mint: string;
  mintInfo: MintAccountInfo | null;
  largestHolders: LargestHolder[];
  securityInfo: TokenSecurityInfo | null;
  pools: PoolData | null;
  excludedPoolCount?: number;
  tokenMetadata: TokenMetadata | null;
  holderOwners: HolderOwnerConcentration | null;
  verdict: IdentityVerdict;
  tradeData: TradeData | null;
  lookalikesFound?: LookalikChar[] | null;
  infoMatch?: { name: string; symbol: string; hasSolanaListing: boolean } | null;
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

// ── Token-2022 extension helpers ──────────────────────────────────────────────

const HIGH_RISK_EXT = new Set(["permanentDelegate", "nonTransferable", "pausableConfig"]);

function extSeverity(ext: RawToken2022Extension): "high" | "medium" | "low" | "info" {
  if (HIGH_RISK_EXT.has(ext.extension)) return "high";
  if (ext.extension === "defaultAccountState" && (ext.state.state as string) === "frozen") return "high";
  if (ext.extension === "transferHook") return "medium";
  if (ext.extension === "transferFeeConfig") {
    const bps = (ext.state.transferFeeBasisPoints as number) ?? 0;
    return bps >= 1000 ? "high" : bps >= 100 ? "medium" : "low";
  }
  if (ext.extension === "mintCloseAuthority") return "low";
  return "info";
}

function extLabel(ext: RawToken2022Extension): string {
  const labels: Record<string, string> = {
    permanentDelegate: "Permanent delegate",
    nonTransferable: "Non-transferable",
    pausableConfig: "Pausable",
    defaultAccountState: "Default frozen",
    transferHook: "Transfer hook",
    transferFeeConfig: "Transfer fee",
    mintCloseAuthority: "Close authority",
  };
  return labels[ext.extension] ?? ext.extension;
}

export function parseToken2022Extensions(rawExts: RawToken2022Extension[]): TokenExtension[] {
  return rawExts.map((ext): TokenExtension => {
    switch (ext.extension) {
      case "permanentDelegate":
        return {
          type: "permanentDelegate", severity: "high", label: "Permanent delegate",
          value: (ext.state.delegate as string) || null,
          whyItMatters: "A fixed address can transfer or burn tokens from any holder's wallet without approval.",
        };
      case "transferHook": {
        const programId = (ext.state.programId as string | undefined) ?? "";
        const active = programId.length > 0;
        return {
          type: "transferHook",
          severity: active ? "medium" : "info",
          label: active ? "Transfer hook" : "Transfer hook (inactive)",
          value: active ? programId : null,
          whyItMatters: active
            ? "A custom program runs on every transfer — it could block or modify transactions."
            : "The transfer hook extension is configured but no hook program is set, so it has no effect.",
        };
      }
      case "transferFeeConfig": {
        const bps = (ext.state.transferFeeBasisPoints as number) ?? 0;
        const pct = (bps / 100).toFixed(2).replace(/\.?0+$/, "") || "0";
        const severity = bps >= 1000 ? "high" : bps >= 100 ? "medium" : "low";
        return {
          type: "transferFeeConfig", severity, label: "Transfer fee",
          value: `${pct}%`,
          whyItMatters: `${pct}% fee is deducted on every transfer.`,
        };
      }
      case "defaultAccountState":
        return {
          type: "defaultAccountState",
          severity: (ext.state.state as string) === "frozen" ? "high" : "info",
          label: "Default account state",
          value: ext.state.state as string,
          whyItMatters: (ext.state.state as string) === "frozen"
            ? "New holders receive frozen accounts and cannot transfer tokens until the issuer thaws them."
            : "New token accounts start initialized.",
        };
      case "nonTransferable":
        return {
          type: "nonTransferable", severity: "high", label: "Non-transferable",
          value: null,
          whyItMatters: "Tokens cannot be transferred to any other wallet — you cannot sell or move them.",
        };
      case "pausableConfig":
        return {
          type: "pausableConfig", severity: "high", label: "Pausable transfers",
          value: null,
          whyItMatters: "The issuer can pause all transfers globally, preventing anyone from buying or selling.",
        };
      case "mintCloseAuthority":
        return {
          type: "mintCloseAuthority", severity: "low", label: "Mint close authority",
          value: (ext.state.closeAuthority as string) || null,
          whyItMatters: "The issuer can close the mint account and recover SOL rent if supply is zero.",
        };
      case "confidentialTransferMint":
        return {
          type: "confidentialTransferMint", severity: "info", label: "Confidential transfers",
          value: null,
          whyItMatters: "Supports encrypted transfer amounts using zero-knowledge proofs.",
        };
      case "metadataPointer":
        return {
          type: "metadataPointer", severity: "info", label: "Metadata pointer",
          value: (ext.state.metadataAddress as string) || null,
          whyItMatters: "Points to where token metadata is stored on-chain.",
        };
      case "tokenMetadata":
        return {
          type: "tokenMetadata", severity: "info", label: "On-chain metadata",
          value: null,
          whyItMatters: "Name, symbol, and URI stored directly on the mint account via Token-2022.",
        };
      case "interestBearingConfig":
        return {
          type: "interestBearingConfig", severity: "info", label: "Interest bearing",
          value: null,
          whyItMatters: "The token accrues interest over time — the displayed balance grows without transfers.",
        };
      case "confidentialTransferFeeConfig":
        return {
          type: "confidentialTransferFeeConfig", severity: "info", label: "Confidential fee config",
          value: null,
          whyItMatters: "Configures how transfer fees work for confidential (encrypted) transfers.",
        };
      case "cpiGuard":
        return {
          type: "cpiGuard", severity: "low", label: "CPI guard",
          value: null,
          whyItMatters: "Restricts cross-program invocations, limiting which programs can transfer tokens on behalf of an account.",
        };
      case "memoTransfer":
        return {
          type: "memoTransfer", severity: "info", label: "Memo transfer",
          value: null,
          whyItMatters: "Requires a memo on every incoming transfer.",
        };
      default:
        return {
          type: ext.extension, severity: "info", label: ext.extension,
          value: null,
          whyItMatters: "An unrecognised Token-2022 extension.",
        };
    }
  });
}

// ── Main function ─────────────────────────────────────────────────────────────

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
      rawValue: "Active",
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
      rawValue: "Active",
      authorityAddress: fullAddr,
      dataSource: hasRpcData ? "Solana RPC" : "CoinGecko",
      observedAt,
    }));
  }

  // ── Token-2022 risk extensions ────────────────────────────────────────────
  const exts = inputs.mintInfo?.extensions ?? [];
  const isToken2022 = inputs.mintInfo?.program === "spl-token-2022";

  if (hasRpcData && isToken2022) {
    const riskyExts = exts.filter((e) => {
      const sev = extSeverity(e);
      return sev === "high" || sev === "medium";
    });
    const highExts = riskyExts.filter((e) => extSeverity(e) === "high");

    if (riskyExts.length === 0) {
      checks.push(check("token2022_risk", "Token-2022 extensions", "pass", "No risky extensions", {
        rawValue: "No risky extensions",
        dataSource: "Solana RPC",
        observedAt,
      }));
    } else {
      const names = riskyExts.map((e) => extLabel(e)).join(", ");
      const status: CheckStatus = highExts.length > 0 ? "fail" : "warning";
      const delegate = exts.find((e) => e.extension === "permanentDelegate");
      const authorityAddress = delegate
        ? (delegate.state.delegate as string) || undefined
        : undefined;
      checks.push(check("token2022_risk", "Token-2022 extensions", status, names, {
        rawValue: names,
        authorityAddress,
        dataSource: "Solana RPC",
        observedAt,
      }));
    }
  }
  // SPL tokens don't have Token-2022 extensions — skip this check entirely

  // ── Metadata mutability ───────────────────────────────────────────────────
  const md = inputs.tokenMetadata;

  if (!hasRpcData || md === null) {
    checks.push(check("metadata_mutability", "Metadata", "unavailable", null, {
      rawValue: null,
      dataSource: "Solana RPC",
      observedAt,
    }));
  } else if (!md.isMutable) {
    checks.push(check("metadata_mutability", "Metadata", "pass", "Immutable", {
      rawValue: "Immutable",
      dataSource: "Solana RPC",
      observedAt,
    }));
  } else {
    // URI unreachable is informational (appended to rawValue) — never escalates status
    const uriNote = md.uriReachable === false ? " + URI unreachable" : "";
    const rawVal = `Mutable${uriNote}`;
    // Verified: mutable is expected and not a risk signal (info); others: flag it (warning)
    const status: CheckStatus = inputs.verdict === "verified" ? "info" : "warning";
    checks.push(check("metadata_mutability", "Metadata", status, rawVal, {
      rawValue: rawVal,
      authorityAddress: md.updateAuthority ?? undefined,
      dataSource: "Solana RPC",
      observedAt,
    }));
  }

  // ── Name/ticker collision (non-notable coin) ──────────────────────────────
  if (inputs.infoMatch) {
    const { name, symbol, hasSolanaListing } = inputs.infoMatch;
    const description = hasSolanaListing
      ? `Shares its name/ticker with ${name} (${symbol}), a small listed token`
      : `Shares its ticker with ${name} (${symbol}) on another blockchain`;
    checks.push(check("name_collision", "Name/ticker collision", "info", description, {
      rawValue: description,
      dataSource: "CoinGecko",
      observedAt,
    }));
  }

  // ── Lookalike characters ──────────────────────────────────────────────────
  if (inputs.lookalikesFound?.length) {
    const charDesc = inputs.lookalikesFound
      .map((l) => {
        const cp = l.original.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
        return `"${l.original}" (U+${cp}→"${l.normalized}", pos ${l.position} in ${l.field})`;
      })
      .join("; ");
    checks.push(check("lookalike_chars", "Lookalike characters", "warning", charDesc, {
      rawValue: charDesc,
      dataSource: "Solana RPC",
      observedAt,
    }));
  }

  // ── Liquidity ─────────────────────────────────────────────────────────────
  const poolsData = inputs.pools?.data ?? [];
  const allPoolsExcluded = poolsData.length === 0 && (inputs.excludedPoolCount ?? 0) > 0;

  if (poolsData.length === 0) {
    if (allPoolsExcluded) {
      checks.push(check("liquidity", "Pool liquidity", "fail", "$0 (all pools excluded)", {
        rawValue: "$0",
        dataSource: "CoinGecko",
        observedAt,
      }));
    } else {
      checks.push(check("liquidity", "Pool liquidity", "unavailable", null, {
        rawValue: null,
        dataSource: "CoinGecko",
        observedAt,
      }));
    }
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

  // ── Holder concentration (owner-level primary; account-level fallback) ──────
  // Cap at warning for verified tokens — large holders may be team/treasury/exchange wallets
  const verifiedCap = inputs.verdict === "verified" ? "warning" : "fail";

  const ho = inputs.holderOwners;
  if (ho) {
    // For verified tokens: wallet-only share (team/treasury wallets are legitimate)
    // For all others: combined share including unknown programs (more conservative)
    const useWalletOnly = inputs.verdict === "verified";
    const pct = useWalletOnly ? ho.walletShare : ho.combinedShare;
    const label = useWalletOnly
      ? `${pct.toFixed(1)}% (top 10 owners)`
      : `${pct.toFixed(1)}% (wallets + program-controlled)`;
    const ev: CheckEvidence = { rawValue: label, dataSource: "Solana RPC", observedAt };
    if (pct > 50) {
      checks.push(check("holder_concentration", "Holder concentration", verifiedCap, label, ev));
    } else if (pct > 25) {
      checks.push(check("holder_concentration", "Holder concentration", "warning", label, ev));
    } else {
      checks.push(check("holder_concentration", "Holder concentration", "pass", label, ev));
    }
  } else {
    // Fallback: raw account-level data when owner lookup was unavailable
    const cgHolders = inputs.securityInfo?.data?.attributes?.top_holders;
    let top10Share: number | null = null;
    let holderSource: "CoinGecko" | "Solana RPC" = "CoinGecko";

    if (cgHolders && cgHolders.length > 0) {
      top10Share = cgHolders.slice(0, 10).reduce((sum, h) => sum + (h.percentage ?? 0), 0);
    } else if (inputs.largestHolders.length > 0 && inputs.mintInfo?.supply) {
      const totalSupply = BigInt(inputs.mintInfo.supply);
      const top10Amount = inputs.largestHolders
        .slice(0, 10)
        .reduce((sum, h) => sum + BigInt(h.amount), BigInt(0));
      top10Share = totalSupply > 0
        ? Number((top10Amount * BigInt(10000)) / totalSupply) / 100
        : null;
      holderSource = "Solana RPC";
    }

    if (top10Share === null) {
      checks.push(check("holder_concentration", "Holder concentration", "unavailable", null, {
        rawValue: null,
        dataSource: "CoinGecko",
        observedAt,
      }));
    } else {
      const label = `${top10Share.toFixed(1)}% (top 10 accounts)`;
      const ev: CheckEvidence = { rawValue: label, dataSource: holderSource, observedAt };
      if (top10Share <= THRESHOLDS.holderConcentration.low) {
        checks.push(check("holder_concentration", "Holder concentration", "pass", label, ev));
      } else if (top10Share <= THRESHOLDS.holderConcentration.medium) {
        checks.push(check("holder_concentration", "Holder concentration", "warning", label, ev));
      } else {
        checks.push(check("holder_concentration", "Holder concentration", verifiedCap, label, ev));
      }
    }
  }

  // ── Buy/sell ratio (prefers unique buyer/seller counts when available) ─────
  const txns = pool?.transactions?.h24;
  const uniqueBuyers = txns?.buyers;
  const uniqueSellers = txns?.sellers;
  const rawBuys = txns?.buys ?? null;
  const rawSells = txns?.sells ?? null;

  const countA = uniqueBuyers !== undefined ? uniqueBuyers : rawBuys;
  const countB = uniqueSellers !== undefined ? uniqueSellers : rawSells;
  const isUnique = uniqueBuyers !== undefined;

  if (countA === null || countB === null) {
    checks.push(check("buy_sell_ratio", "Buyer/seller ratio (24h)", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const rawLabel = isUnique
      ? `${countA} unique buyers / ${countB} unique sellers`
      : `${countA} buys / ${countB} sells`;
    const ev: CheckEvidence = { rawValue: rawLabel, dataSource: "CoinGecko", observedAt };
    const minSide = Math.min(countA, countB);
    const maxSide = Math.max(countA, countB);
    const ratio = minSide > 0 ? maxSide / minSide : maxSide > 0 ? Infinity : 1;

    if (ratio <= THRESHOLDS.buySellRatio.balanced) {
      checks.push(check("buy_sell_ratio", "Buyer/seller ratio (24h)", "pass", rawLabel, ev));
    } else if (ratio < THRESHOLDS.buySellRatio.imbalanced) {
      checks.push(check("buy_sell_ratio", "Buyer/seller ratio (24h)", "warning", rawLabel, ev));
    } else {
      checks.push(check("buy_sell_ratio", "Buyer/seller ratio (24h)", "fail", rawLabel, ev));
    }
  }

  // ── Liquidity concentration ───────────────────────────────────────────────
  if (poolsData.length === 0) {
    checks.push(check("liquidity_concentration", "Liquidity quality", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const totalLiq = poolsData.reduce(
      (s, p) => s + (parseFloat(p.attributes?.reserve_in_usd ?? "0") || 0),
      0
    );
    // Find the pool with the highest liquidity
    const largestPoolEntry = poolsData.reduce((max, p) => {
      const liq = parseFloat(p.attributes?.reserve_in_usd ?? "0") || 0;
      return liq > (parseFloat(max.attributes?.reserve_in_usd ?? "0") || 0) ? p : max;
    }, poolsData[0]);
    const largestLiq = parseFloat(largestPoolEntry.attributes?.reserve_in_usd ?? "0") || 0;
    const largestShare = totalLiq > 0 ? (largestLiq / totalLiq) * 100 : 0;

    // Quote asset check on the largest pool
    const quoteId = largestPoolEntry.relationships?.quote_token?.data?.id ?? "";
    const quoteMint = quoteId.startsWith("solana_") ? quoteId.slice(7) : quoteId;
    const isStandardQuote = !quoteMint || KNOWN_QUOTE_MINTS.has(quoteMint);

    // Liquidity / valuation ratio
    const fdv = parseFloat(largestPoolEntry.attributes?.fdv_usd ?? "0") || 0;
    const mcap = parseFloat(largestPoolEntry.attributes?.market_cap_usd ?? "0") || 0;
    const valuation = mcap || fdv;
    const liqMcapRatio = valuation > 0 ? (totalLiq / valuation) * 100 : null;

    // Vol/liq ratio on young pool (uses top-volume pool)
    const vol24h = parseFloat(poolsData[0].attributes?.volume_usd?.h24 ?? "0") || 0;
    const createdAt0 = poolsData[0].attributes?.pool_created_at;
    const ageMs0 = createdAt0 ? Date.now() - new Date(createdAt0).getTime() : Infinity;
    const ageDays0 = ageMs0 / 86_400_000;
    const volLiqRatio = totalLiq > 0 ? vol24h / totalLiq : 0;

    const warnings: string[] = [];
    let lcStatus: CheckStatus = "pass";

    if (poolsData.length > 1 && largestShare > THRESHOLDS.liquidityConcentration.maxPoolShareWarning) {
      warnings.push(`${largestShare.toFixed(0)}% of liquidity in one pool`);
      lcStatus = "warning";
    }
    if (!isStandardQuote) {
      warnings.push("unusual quote asset");
      if (lcStatus === "pass") lcStatus = "warning";
    }
    if (liqMcapRatio !== null && liqMcapRatio < THRESHOLDS.liquidityConcentration.liqMcapRatioWarning) {
      const isVerifiedHighLiq =
        inputs.verdict === "verified" &&
        totalLiq >= THRESHOLDS.liquidityConcentration.verifiedHighLiqThreshold;
      if (isVerifiedHighLiq) {
        warnings.push(`${liqMcapRatio.toFixed(2)}% liq/valuation — large tokens often trade mostly on centralised exchanges`);
        if (lcStatus === "pass") lcStatus = "info";
      } else {
        warnings.push(`${liqMcapRatio.toFixed(2)}% liq/valuation`);
        if (lcStatus === "pass") lcStatus = "warning";
      }
    }
    if (volLiqRatio > THRESHOLDS.liquidityConcentration.volLiqRatioYoungPoolInfo && ageDays0 < 30) {
      warnings.push(`${volLiqRatio.toFixed(0)}× vol/liq ratio`);
      if (lcStatus === "pass") lcStatus = "info";
    }

    const lcRaw = warnings.length > 0
      ? warnings.join("; ")
      : `${poolsData.length} pool${poolsData.length !== 1 ? "s" : ""}, ${largestShare.toFixed(0)}% in top pool`;

    checks.push(check("liquidity_concentration", "Liquidity quality", lcStatus, lcRaw, {
      rawValue: lcRaw,
      dataSource: "CoinGecko",
      observedAt,
    }));
  }

  // ── Cross-pool price comparison ───────────────────────────────────────────
  const eligibleForPrice = poolsData.filter(
    (p) => (parseFloat(p.attributes?.reserve_in_usd ?? "0") || 0) >= THRESHOLDS.priceDispersion.minLiqForComparison
  );

  if (eligibleForPrice.length < 2) {
    checks.push(check("price_dispersion", "Cross-pool price", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const pricesWithLiq = eligibleForPrice
      .map((p) => {
        const isBase = p.relationships?.base_token?.data?.id === `solana_${inputs.mint}`;
        const rawPrice = isBase
          ? p.attributes?.base_token_price_usd
          : p.attributes?.quote_token_price_usd;
        return {
          price: parseFloat(rawPrice ?? "0") || 0,
          liq: parseFloat(p.attributes?.reserve_in_usd ?? "0") || 0,
        };
      })
      .filter((x) => x.price > 0 && x.liq > 0);

    if (pricesWithLiq.length < 2) {
      checks.push(check("price_dispersion", "Cross-pool price", "unavailable", null, {
        rawValue: null,
        dataSource: "CoinGecko",
        observedAt,
      }));
    } else {
      // Volume-weighted median price
      const totalLiqSum = pricesWithLiq.reduce((s, p) => s + p.liq, 0);
      const priceSorted = [...pricesWithLiq].sort((a, b) => a.price - b.price);
      let cumulative = 0;
      let medianPrice = priceSorted[0].price;
      for (const p of priceSorted) {
        cumulative += p.liq;
        if (cumulative >= totalLiqSum / 2) {
          medianPrice = p.price;
          break;
        }
      }

      let maxDevPct = 0;
      let outlierCount = 0;
      for (const p of pricesWithLiq) {
        const dev = (Math.abs(p.price - medianPrice) / medianPrice) * 100;
        if (dev > THRESHOLDS.priceDispersion.deviationInfo) {
          outlierCount++;
          maxDevPct = Math.max(maxDevPct, dev);
        }
      }

      if (outlierCount === 0) {
        const pdRaw = "Prices consistent across pools";
        checks.push(check("price_dispersion", "Cross-pool price", "pass", pdRaw, {
          rawValue: pdRaw,
          dataSource: "CoinGecko",
          observedAt,
        }));
      } else {
        const pdRaw = `${outlierCount} pool${outlierCount !== 1 ? "s" : ""} with >${THRESHOLDS.priceDispersion.deviationInfo}% price deviation (max ${maxDevPct.toFixed(1)}%)`;
        const pdStatus: CheckStatus = maxDevPct > THRESHOLDS.priceDispersion.deviationWarning ? "warning" : "info";
        checks.push(check("price_dispersion", "Cross-pool price", pdStatus, pdRaw, {
          rawValue: pdRaw,
          dataSource: "CoinGecko",
          observedAt,
        }));
      }
    }
  }

  // ── Trading concentration ─────────────────────────────────────────────────
  const trades = inputs.tradeData?.data ?? [];
  if (trades.length === 0) {
    checks.push(check("trading_concentration", "Trading concentration", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const walletVols = new Map<string, number>();
    let totalVol = 0;
    let largestTradeVol = 0;

    for (const trade of trades) {
      const wallet = trade.attributes?.tx_from_address;
      const vol = parseFloat(trade.attributes?.volume_in_usd ?? "0") || 0;
      if (!wallet || vol <= 0) continue;
      walletVols.set(wallet, (walletVols.get(wallet) ?? 0) + vol);
      totalVol += vol;
      largestTradeVol = Math.max(largestTradeVol, vol);
    }

    if (totalVol === 0) {
      checks.push(check("trading_concentration", "Trading concentration", "unavailable", null, {
        rawValue: null,
        dataSource: "CoinGecko",
        observedAt,
      }));
    } else {
      const top5Vol = Array.from(walletVols.values())
        .sort((a, b) => b - a)
        .slice(0, 5)
        .reduce((s, v) => s + v, 0);
      const top5Pct = (top5Vol / totalVol) * 100;

      const topPoolLiq = parseFloat(poolsData[0]?.attributes?.reserve_in_usd ?? "0") || 0;
      const hasLargeTrade =
        topPoolLiq > 0 &&
        largestTradeVol > topPoolLiq * (THRESHOLDS.tradingConcentration.largeTradeInfo / 100);

      const tcFindings: string[] = [];
      let tcStatus: CheckStatus = "pass";
      const isVerified = inputs.verdict === "verified";
      const sampleNote = `based on last ${trades.length} trades`;

      if (top5Pct > THRESHOLDS.tradingConcentration.top5Warning) {
        if (isVerified) {
          tcFindings.push(`top 5 wallets: ${top5Pct.toFixed(0)}% of volume — recent trades on large tokens are often from bots, arbitrage and aggregators (${sampleNote})`);
          tcStatus = "info";
        } else {
          tcFindings.push(`top 5 wallets: ${top5Pct.toFixed(0)}% of volume (concentrated trading activity; ${sampleNote})`);
          tcStatus = "warning";
        }
      } else if (top5Pct > THRESHOLDS.tradingConcentration.top5Info) {
        if (isVerified) {
          tcFindings.push(`top 5 wallets: ${top5Pct.toFixed(0)}% of volume — recent trades on large tokens are often from bots, arbitrage and aggregators (${sampleNote})`);
        } else {
          tcFindings.push(`top 5 wallets: ${top5Pct.toFixed(0)}% of volume (${sampleNote})`);
        }
        tcStatus = "info";
      }

      if (hasLargeTrade) {
        const pctOfLiq = (largestTradeVol / topPoolLiq) * 100;
        tcFindings.push(`single trade ${pctOfLiq.toFixed(0)}% of pool liquidity`);
        if (tcStatus === "pass") tcStatus = "info";
      }

      const tcRaw = tcFindings.length > 0
        ? tcFindings.join("; ")
        : `top 5 wallets: ${top5Pct.toFixed(0)}% of volume (${sampleNote})`;

      checks.push(check("trading_concentration", "Trading concentration", tcStatus, tcRaw, {
        rawValue: tcRaw,
        dataSource: "CoinGecko",
        observedAt,
      }));
    }
  }

  return checks;
}
