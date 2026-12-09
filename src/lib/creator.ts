import { cache } from "./cache";
import { getSignaturesPage, batchGetParsedTransactions, getOwnerTokenBalance } from "./solana";
import { getOnchainTokenMulti } from "./coingecko";
import type { CreatorInvestigation } from "@/types";
import type { ParsedTransactionWithMeta } from "@solana/web3.js";

const PUMP_FUN = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
const CACHE_TTL = 60 * 60 * 1000; // 1 hour
const CALL_CAP = 55; // reserve headroom for liquidity + balance calls

function txBlockTimeMs(tx: ParsedTransactionWithMeta | null): number | null {
  if (!tx?.blockTime) return null;
  return Number(tx.blockTime) * 1000;
}

type AnyIx = {
  programId: { toBase58(): string };
  parsed?: { type?: string; info?: Record<string, unknown> };
};

function getAllInstructions(tx: ParsedTransactionWithMeta): AnyIx[] {
  const outer = tx.transaction.message.instructions as unknown as AnyIx[];
  const inner = (tx.meta?.innerInstructions ?? []).flatMap(
    (ii) => ii.instructions as unknown as AnyIx[]
  );
  return [...outer, ...inner];
}

function detectTokenCreate(tx: ParsedTransactionWithMeta): string | null {
  const ixs = getAllInstructions(tx);

  for (const ix of ixs) {
    if (ix.programId.toBase58() === TOKEN_PROGRAM_ID && ix.parsed) {
      const type = ix.parsed.type ?? "";
      if (type === "initializeMint" || type === "initializeMint2") {
        const mint = (ix.parsed.info as { mint?: string } | undefined)?.mint;
        if (mint) return mint;
      }
    }
  }

  // pump.fun creates: pump.fun instruction + new mint in postTokenBalances
  const hasPumpFun = ixs.some((ix) => ix.programId.toBase58() === PUMP_FUN);
  if (hasPumpFun && tx.meta?.postTokenBalances) {
    const preMints = new Set((tx.meta.preTokenBalances ?? []).map((b) => b.mint));
    for (const bal of tx.meta.postTokenBalances) {
      if (!preMints.has(bal.mint)) return bal.mint;
    }
  }

  return null;
}

function findSolTransferTo(
  tx: ParsedTransactionWithMeta,
  destination: string
): { source: string; lamports: number } | null {
  for (const ix of getAllInstructions(tx)) {
    if (ix.programId.toBase58() !== SYSTEM_PROGRAM_ID || !ix.parsed) continue;
    const type = ix.parsed.type ?? "";
    // lamports may be number or bigint depending on RPC/web3.js version
    const info = ix.parsed.info as { source?: string; destination?: string; lamports?: number | bigint } | undefined;
    if (
      type === "transfer" &&
      info?.destination === destination &&
      info.source !== destination &&
      info.lamports
    ) {
      return { source: info.source!, lamports: Number(info.lamports) };
    }
  }
  return null;
}

export async function investigateCreator(
  mint: string,
  currentMintAuthority: string | null,
  supply: string | null
): Promise<CreatorInvestigation> {
  const cacheKey = `creator:${mint}`;
  const cached = cache.get<CreatorInvestigation>(cacheKey);
  if (cached) return cached;

  const investigatedAt = new Date().toISOString();
  let callsUsed = 0;
  const warnings: string[] = [];

  // ── 1. Find creator ────────────────────────────────────────────────────────
  // Page backward through mint signature history (max 5 pages × 1000)
  let before: string | undefined;
  let lastMintPage: Awaited<ReturnType<typeof getSignaturesPage>> = [];

  for (let page = 0; page < 5; page++) {
    const sigs = await getSignaturesPage(mint, before, 1000);
    callsUsed++;
    if (sigs.length === 0) { lastMintPage = []; break; }
    lastMintPage = sigs;
    if (sigs.length < 1000) break;
    before = sigs[sigs.length - 1].signature;
    if (page === 4) {
      // 5 full pages → too old
      const result: CreatorInvestigation = {
        mint, investigatedAt, status: "too_old",
        tooOldReason: "Token too old or active to trace creation cheaply",
        creator: null, funder: null, pastLaunches: null,
        warnings: [], aiSummary: null, callsUsed,
      };
      cache.set(cacheKey, result, CACHE_TTL);
      return result;
    }
  }

  if (lastMintPage.length === 0) {
    const result: CreatorInvestigation = {
      mint, investigatedAt, status: "partial",
      creator: null, funder: null, pastLaunches: null,
      warnings: ["No transaction history found for this token"], aiSummary: null, callsUsed,
    };
    cache.set(cacheKey, result, CACHE_TTL);
    return result;
  }

  const oldestMintSig = lastMintPage[lastMintPage.length - 1].signature;
  const [creatorTx] = await batchGetParsedTransactions([oldestMintSig]);
  callsUsed++;

  if (!creatorTx) {
    const result: CreatorInvestigation = {
      mint, investigatedAt, status: "partial",
      creator: null, funder: null, pastLaunches: null,
      warnings: ["Could not fetch token creation transaction"], aiSummary: null, callsUsed,
    };
    cache.set(cacheKey, result, CACHE_TTL);
    return result;
  }

  const creatorAddress = creatorTx.transaction.message.accountKeys[0].pubkey.toBase58();
  const isCurrentMintAuthority =
    currentMintAuthority !== null && creatorAddress === currentMintAuthority;
  const tokenCreationMs = txBlockTimeMs(creatorTx);

  // ── 2. Find funder ─────────────────────────────────────────────────────────
  // Page backward through creator signature history (max 3 pages × 1000)
  let creatorBefore: string | undefined;
  let creatorLastPage: Awaited<ReturnType<typeof getSignaturesPage>> = [];

  for (let page = 0; page < 3; page++) {
    const sigs = await getSignaturesPage(creatorAddress, creatorBefore, 1000);
    callsUsed++;
    if (sigs.length === 0) break;
    creatorLastPage = sigs;
    if (sigs.length < 1000) break;
    creatorBefore = sigs[sigs.length - 1].signature;
  }

  const oldestCreatorSig = creatorLastPage.length > 0
    ? creatorLastPage[creatorLastPage.length - 1]
    : null;
  const creatorFirstActivityMs = oldestCreatorSig?.blockTime
    ? oldestCreatorSig.blockTime * 1000
    : null;
  const creatorFirstActivity = creatorFirstActivityMs
    ? new Date(creatorFirstActivityMs).toISOString()
    : null;
  const walletAgeDays = creatorFirstActivityMs
    ? Math.floor((Date.now() - creatorFirstActivityMs) / 86_400_000)
    : null;

  // walletAgeAtLaunch: how old the wallet was at the moment of token creation
  const walletAgeAtLaunchMs =
    tokenCreationMs != null && creatorFirstActivityMs != null
      ? tokenCreationMs - creatorFirstActivityMs
      : null;
  const walletAgeHoursAtLaunch =
    walletAgeAtLaunchMs != null
      ? Math.round(walletAgeAtLaunchMs / 360_000) / 10
      : null;

  // Fetch oldest 5 creator txns to find funder
  let funderResult: CreatorInvestigation["funder"] = null;
  if (creatorLastPage.length > 0 && callsUsed < CALL_CAP) {
    const oldestFew = creatorLastPage
      .slice(-Math.min(5, creatorLastPage.length))
      .map((s) => s.signature);
    const oldestTxs = await batchGetParsedTransactions(oldestFew);
    callsUsed += Math.ceil(oldestFew.length / 25);

    for (const tx of [...oldestTxs].reverse()) {
      if (!tx) continue;
      const transfer = findSolTransferTo(tx, creatorAddress);
      if (transfer && transfer.source !== creatorAddress) {
        const fundMs = txBlockTimeMs(tx);
        const fundToLaunchMs =
          tokenCreationMs != null && fundMs != null
            ? tokenCreationMs - fundMs
            : null;
        // Fresh wallet: BOTH the wallet's first activity AND the first funding
        // must be within 24h before the token creation tx.
        const TWENTY_FOUR_H = 24 * 60 * 60 * 1000;
        const isFreshWallet =
          walletAgeAtLaunchMs !== null &&
          walletAgeAtLaunchMs >= 0 &&
          walletAgeAtLaunchMs < TWENTY_FOUR_H &&
          fundToLaunchMs !== null &&
          fundToLaunchMs >= 0 &&
          fundToLaunchMs < TWENTY_FOUR_H;
        if (isFreshWallet) warnings.push("Fresh wallet created just to launch this token");
        const hoursFromFundToLaunch =
          fundToLaunchMs != null
            ? Math.round(fundToLaunchMs / 360_000) / 10
            : null;
        funderResult = {
          address: transfer.source,
          amountSol: Math.round(transfer.lamports / 1e7) / 100,
          date: fundMs ? new Date(fundMs).toISOString() : new Date().toISOString(),
          isFreshWallet,
          hoursFromFundToLaunch,
        };
        break;
      }
    }
  }

  // ── 3. Past launches ───────────────────────────────────────────────────────
  const foundMints: string[] = [];
  let capReached = false;

  if (callsUsed < CALL_CAP) {
    const recentSigs = await getSignaturesPage(creatorAddress, undefined, 200);
    callsUsed++;

    if (recentSigs.length > 0) {
      // Stay within call cap (each batch of 25 sigs = 1 call)
      const maxSigs = Math.min(recentSigs.length, (CALL_CAP - callsUsed) * 25);
      if (maxSigs < recentSigs.length) capReached = true;
      const sigsToFetch = recentSigs.slice(0, maxSigs).map((s) => s.signature);

      const txs = await batchGetParsedTransactions(sigsToFetch);
      callsUsed += Math.ceil(sigsToFetch.length / 25);

      for (const tx of txs) {
        if (!tx) continue;
        const mintCreated = detectTokenCreate(tx);
        if (mintCreated && mintCreated !== mint && !foundMints.includes(mintCreated)) {
          foundMints.push(mintCreated);
        }
      }
    }
  } else {
    capReached = true;
  }

  // ── Batch liquidity for found mints ───────────────────────────────────────
  const displayMints = foundMints.slice(0, 10);
  type MintDetail = { mint: string; name?: string | null; symbol?: string | null; liquidityUsd?: number | null };
  let mintDetails: MintDetail[] = [];

  if (displayMints.length > 0 && callsUsed < 60) {
    try {
      const liquidityMap = await getOnchainTokenMulti(displayMints);
      callsUsed++;
      mintDetails = displayMints.map((m) => {
        const attrs = liquidityMap.get(m);
        return {
          mint: m,
          name: attrs?.name ?? null,
          symbol: attrs?.symbol ?? null,
          liquidityUsd: attrs?.total_reserve_in_usd
            ? parseFloat(attrs.total_reserve_in_usd)
            : null,
        };
      });
    } catch {
      mintDetails = displayMints.map((m) => ({ mint: m, name: null, symbol: null, liquidityUsd: null }));
    }
  } else {
    mintDetails = displayMints.map((m) => ({ mint: m, name: null, symbol: null, liquidityUsd: null }));
  }

  // Serial launcher warning: 5+ launches, most < $1k liquidity
  let serialLauncherWarning = false;
  if (foundMints.length >= 5) {
    const withLiq = mintDetails.filter((m) => m.liquidityUsd !== null);
    const lowLiq = withLiq.filter((m) => (m.liquidityUsd ?? 0) < 1000);
    if (withLiq.length > 0 && lowLiq.length / withLiq.length >= 0.5) {
      serialLauncherWarning = true;
      warnings.push("Serial launcher: most previous tokens have little or no liquidity");
    }
  }

  // ── 4. Creator holding ─────────────────────────────────────────────────────
  let holdingPct: number | null = null;
  if (callsUsed < 60) {
    const bal = await getOwnerTokenBalance(creatorAddress, mint);
    callsUsed++;
    if (bal && supply) {
      try {
        const totalSupply = BigInt(supply);
        if (totalSupply > BigInt(0) && bal.rawAmount > BigInt(0)) {
          holdingPct = Math.round(Number((bal.rawAmount * BigInt(10000)) / totalSupply) / 100);
          if (holdingPct > 10) warnings.push(`Creator holds ${holdingPct}% of supply`);
        }
      } catch { /* ignore BigInt parse error */ }
    }
  }

  const result: CreatorInvestigation = {
    mint,
    investigatedAt,
    status: capReached ? "partial" : "complete",
    creator: {
      address: creatorAddress,
      isCurrentMintAuthority,
      walletAgeDays,
      firstActivityDate: creatorFirstActivity,
      holdingPct,
      walletAgeHoursAtLaunch,
    },
    funder: funderResult,
    pastLaunches: {
      totalFound: foundMints.length,
      capReached,
      mints: mintDetails,
      serialLauncherWarning,
    },
    warnings,
    aiSummary: null,
    callsUsed,
  };

  cache.set(cacheKey, result, CACHE_TTL);
  return result;
}
