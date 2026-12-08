import { THRESHOLDS } from "@/config/thresholds";
import type { SecurityCheck, CheckStatus, CheckEvidence, TokenExtension, TokenMetadata, HolderOwnerConcentration, IdentityVerdict } from "@/types";
import type { TokenSecurityInfo, PoolData } from "./coingecko";
import type { MintAccountInfo, LargestHolder, RawToken2022Extension } from "./solana";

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
  tokenMetadata: TokenMetadata | null;
  holderOwners: HolderOwnerConcentration | null;
  verdict: IdentityVerdict;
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
    // Verified: mutable is expected (pass); others: worth flagging (warning)
    const status: CheckStatus = inputs.verdict === "verified" ? "pass" : "warning";
    checks.push(check("metadata_mutability", "Metadata", status, rawVal, {
      rawValue: rawVal,
      authorityAddress: md.updateAuthority ?? undefined,
      dataSource: "Solana RPC",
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

  // ── Holder concentration (CoinGecko / raw accounts) ──────────────────────
  const cgHolders = inputs.securityInfo?.data?.attributes?.top_holders;
  let top10Share: number | null = null;
  let holderSource: "CoinGecko" | "Solana RPC" = "CoinGecko";

  if (cgHolders && cgHolders.length > 0) {
    top10Share = cgHolders.slice(0, 10).reduce((sum, h) => sum + (h.percentage ?? 0), 0);
    holderSource = "CoinGecko";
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
    checks.push(check("holder_concentration", "Top 10 account share", "unavailable", null, {
      rawValue: null,
      dataSource: "CoinGecko",
      observedAt,
    }));
  } else {
    const label = `${top10Share.toFixed(1)}%`;
    const ev: CheckEvidence = { rawValue: label, dataSource: holderSource, observedAt };
    if (top10Share <= THRESHOLDS.holderConcentration.low) {
      checks.push(check("holder_concentration", "Top 10 account share", "pass", label, ev));
    } else if (top10Share <= THRESHOLDS.holderConcentration.medium) {
      checks.push(check("holder_concentration", "Top 10 account share", "warning", label, ev));
    } else {
      checks.push(check("holder_concentration", "Top 10 account share", "fail", label, ev));
    }
  }

  // ── Holder concentration by owner (deduplicated) ──────────────────────────
  const ho = inputs.holderOwners;
  if (!ho) {
    checks.push(check("holder_owners", "Top owner concentration", "unavailable", null, {
      rawValue: null,
      dataSource: "Solana RPC",
      observedAt,
    }));
  } else {
    const pct = ho.top10Share;
    const label = `Top 10 owners: ${pct.toFixed(1)}%`;
    const ev: CheckEvidence = {
      rawValue: label,
      dataSource: "Solana RPC",
      observedAt,
    };
    // Cap at warning for verified tokens — large holders may be team/treasury/exchange wallets
    const maxStatus = inputs.verdict === "verified" ? "warning" : "fail";
    if (pct > 50) {
      checks.push(check("holder_owners", "Top owner concentration", maxStatus, label, ev));
    } else if (pct > 25) {
      checks.push(check("holder_owners", "Top owner concentration", "warning", label, ev));
    } else {
      checks.push(check("holder_owners", "Top owner concentration", "pass", label, ev));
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
