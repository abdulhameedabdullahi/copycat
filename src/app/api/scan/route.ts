import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress, getMintAccountInfo, getLargestHolders, classifyAccount, getMetaplexMetadata, getHolderOwners } from "@/lib/solana";
import { getOnchainToken, getTokenSecurityInfo, getTokenPools, getTopPools } from "@/lib/coingecko";
import { checkIdentity, detectConflict } from "@/lib/identity";
import { runSecurityChecks, parseToken2022Extensions } from "@/lib/security";
import { computeScore } from "@/lib/scoring";
import { generateExplanations } from "@/lib/ai";
import { cache } from "@/lib/cache";
import { THRESHOLDS } from "@/config/thresholds";
import type { TokenScanResult, ApiScanResponse, ApiErrorResponse, TokenMetadata } from "@/types";

export const maxDuration = 30;

// Deduplicate concurrent requests for the same mint
const inFlight = new Map<string, Promise<TokenScanResult>>();

async function buildScanResult(mint: string, noCache: boolean): Promise<TokenScanResult> {
  const [mintInfo, largestHolders, onchainToken, securityInfo, pools, metaplexMeta] = await Promise.all([
    getMintAccountInfo(mint),
    getLargestHolders(mint),
    getOnchainToken(mint),
    getTokenSecurityInfo(mint),
    getTokenPools(mint),
    getMetaplexMetadata(mint),
  ]);

  const attrs = onchainToken?.data?.attributes;
  const name = attrs?.name ?? null;
  const symbol = attrs?.symbol ?? null;
  const logoUrl = attrs?.image_url ?? null;

  // Start holder owners fetch in parallel while running identity checks.
  // 7s hard cap so a slow or rate-limited RPC never blocks the full scan.
  const holderOwnersPromise = Promise.race([
    getHolderOwners(largestHolders, mintInfo?.supply ?? null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 7_000)),
  ]);

  let identity = await checkIdentity(mint, name, symbol);
  identity = detectConflict(identity, name, symbol);

  // Determine metadata source: Token-2022 → tokenMetadata extension; SPL → Metaplex PDA
  let tokenMetadata: TokenMetadata | null = metaplexMeta;
  if (mintInfo?.program === "spl-token-2022") {
    const tmExt = mintInfo.extensions.find((e) => e.extension === "tokenMetadata");
    if (tmExt) {
      const ua = (tmExt.state.updateAuthority as string | undefined) ?? null;
      tokenMetadata = {
        updateAuthority: ua || null,
        isMutable: !!ua,
        name: (tmExt.state.name as string | undefined) ?? null,
        symbol: (tmExt.state.symbol as string | undefined) ?? null,
        uri: (tmExt.state.uri as string | undefined) ?? null,
        uriReachable: null,
        source: "token2022",
      };
    } else {
      tokenMetadata = null;
    }
  }

  const holderOwners = await holderOwnersPromise;

  const topPools = getTopPools(pools);
  const filteredPools: typeof pools = { data: topPools };

  // Build the display-ready extension list
  const extensions = parseToken2022Extensions(mintInfo?.extensions ?? []);

  const checks = runSecurityChecks({ mintInfo, largestHolders, securityInfo, pools: filteredPools, tokenMetadata, holderOwners, verdict: identity.verdict });
  const score = computeScore(identity.verdict, checks);

  const totalLiquidityUsd = topPools.length > 0
    ? topPools.reduce((sum, p) => {
        const v = parseFloat(p.attributes?.reserve_in_usd ?? "0");
        return isNaN(v) ? sum : sum + v;
      }, 0)
    : null;

  const pool = topPools[0]?.attributes;
  const volume24h = pool?.volume_usd?.h24 ? parseFloat(pool.volume_usd.h24) : null;
  const poolCreatedAt = pool?.pool_created_at ?? null;
  const poolAgeDays = poolCreatedAt
    ? Math.floor((Date.now() - new Date(poolCreatedAt).getTime()) / (1000 * 60 * 60 * 24))
    : null;
  const txns = pool?.transactions?.h24;
  const buySellRatio =
    txns && txns.buys !== undefined && txns.sells !== undefined && (txns.buys + txns.sells) > 0
      ? txns.sells / (txns.buys + txns.sells)
      : null;

  const scanResult: TokenScanResult = {
    mint,
    scannedAt: new Date().toISOString(),
    name,
    symbol,
    logoUrl,
    verdict: identity.verdict,
    verdictDetails: identity.verdictDetails,
    listedCoin: identity.listedCoin,
    checks,
    extensions,
    tokenMetadata,
    holderOwners,
    score,
    aiSummary: null,
    marketData: {
      priceUsd: attrs?.price_usd ? parseFloat(attrs.price_usd) : null,
      liquidityUsd: totalLiquidityUsd && totalLiquidityUsd > 0 ? totalLiquidityUsd : null,
      volume24h,
      poolAge: poolAgeDays !== null ? `${poolAgeDays} days` : null,
      buySellRatio,
    },
  };

  const { summary, checkExplanations } = await generateExplanations(scanResult, noCache);
  scanResult.aiSummary = summary;
  scanResult.checks = scanResult.checks.map((c) => ({
    ...c,
    explanation: checkExplanations[c.id] ?? null,
  }));

  cache.set(`scan:${mint}`, scanResult, THRESHOLDS.cache.scanResult);
  return scanResult;
}

export async function GET(req: NextRequest): Promise<NextResponse<ApiScanResponse | ApiErrorResponse>> {
  const mint = req.nextUrl.searchParams.get("mint")?.trim();

  if (!mint) {
    return NextResponse.json({ success: false, error: "Missing mint address" }, { status: 400 });
  }

  if (!isValidSolanaAddress(mint)) {
    return NextResponse.json({ success: false, error: "Invalid Solana mint address" }, { status: 400 });
  }

  const noCache = req.nextUrl.searchParams.get("refresh") === "1";
  const cacheKey = `scan:${mint}`;

  if (!noCache) {
    const cached = cache.get<TokenScanResult>(cacheKey);
    if (cached) return NextResponse.json({ success: true, data: cached });
  }

  // Deduplicate: return existing in-flight promise if one is running for this mint
  const existing = inFlight.get(mint);
  if (existing) {
    const data = await existing;
    return NextResponse.json({ success: true, data });
  }

  // Edge case: classify the account before running the full scan
  // Check if it's already in the coin list (fast path avoids extra RPC call in most cases)
  // We only do the classification when mintInfo comes back null (non-mint account)
  const promise = buildScanResult(mint, noCache);
  inFlight.set(mint, promise);

  try {
    // Quick account-type check for addresses that are clearly not mints
    const earlyMintInfo = await getMintAccountInfo(mint);
    if (earlyMintInfo === null) {
      const kind = await classifyAccount(mint);
      if (kind.kind === "not-found") {
        inFlight.delete(mint);
        return NextResponse.json(
          { success: false, error: "No account found at this address on Solana mainnet." },
          { status: 404 }
        );
      }
      if (kind.kind === "token-account") {
        inFlight.delete(mint);
        return NextResponse.json(
          { success: false, error: "This looks like a token account (a wallet's holding), not a mint. Paste the mint address from the token's contract details." },
          { status: 400 }
        );
      }
      if (kind.kind === "wallet") {
        inFlight.delete(mint);
        return NextResponse.json(
          { success: false, error: "This is a wallet address, not a token mint." },
          { status: 400 }
        );
      }
      if (kind.kind === "program") {
        inFlight.delete(mint);
        return NextResponse.json(
          { success: false, error: "This is an on-chain program address, not a token mint." },
          { status: 400 }
        );
      }
      // kind === "unknown" — could still be a token with no on-chain data; let the scan proceed
    }

    const data = await promise;
    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("[Copycat/scan] Unhandled error:", err);
    return NextResponse.json({ success: false, error: "Scan failed. Please try again." }, { status: 500 });
  } finally {
    inFlight.delete(mint);
  }
}
