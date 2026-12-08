import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress, getMintAccountInfo, getLargestHolders } from "@/lib/solana";
import { getOnchainToken, getTokenSecurityInfo, getTokenPools, getTopPools } from "@/lib/coingecko";
import { checkIdentity, detectConflict } from "@/lib/identity";
import { runSecurityChecks } from "@/lib/security";
import { computeScore } from "@/lib/scoring";
import { generateExplanations } from "@/lib/ai";
import { cache } from "@/lib/cache";
import { THRESHOLDS } from "@/config/thresholds";
import type { TokenScanResult, ApiScanResponse, ApiErrorResponse } from "@/types";

export const maxDuration = 30;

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

  const [mintInfo, largestHolders, onchainToken, securityInfo, pools] = await Promise.all([
    getMintAccountInfo(mint),
    getLargestHolders(mint),
    getOnchainToken(mint),
    getTokenSecurityInfo(mint),
    getTokenPools(mint),
  ]);

  const attrs = onchainToken?.data?.attributes;
  const name = attrs?.name ?? null;
  const symbol = attrs?.symbol ?? null;
  const logoUrl = attrs?.image_url ?? null;

  let identity = await checkIdentity(mint, name, symbol);
  identity = detectConflict(identity, name, symbol);

  // Filter out fake/inflated pools before any analysis
  const topPools = getTopPools(pools);
  const filteredPools: typeof pools = { data: topPools };

  const checks = runSecurityChecks({ mintInfo, largestHolders, securityInfo, pools: filteredPools });
  const score = computeScore(identity.verdict, checks);

  // Market data — sum liquidity across top real pools; use highest-volume pool for metrics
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

  cache.set(cacheKey, scanResult, THRESHOLDS.cache.scanResult);

  return NextResponse.json({ success: true, data: scanResult });
}
