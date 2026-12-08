import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress, getMintAccountInfo, getLargestHolders } from "@/lib/solana";
import { getOnchainToken, getTokenSecurityInfo, getTokenPools } from "@/lib/coingecko";
import { checkIdentity, detectConflict } from "@/lib/identity";
import { runSecurityChecks } from "@/lib/security";
import { computeScore } from "@/lib/scoring";
import { generateExplanations } from "@/lib/ai";
import { cache } from "@/lib/cache";
import { THRESHOLDS } from "@/config/thresholds";
import type { TokenScanResult, ApiScanResponse, ApiErrorResponse } from "@/types";

export const runtime = "nodejs";

export async function GET(req: NextRequest): Promise<NextResponse<ApiScanResponse | ApiErrorResponse>> {
  const mint = req.nextUrl.searchParams.get("mint")?.trim();

  if (!mint) {
    return NextResponse.json({ success: false, error: "Missing mint address" }, { status: 400 });
  }

  if (!isValidSolanaAddress(mint)) {
    return NextResponse.json({ success: false, error: "Invalid Solana mint address" }, { status: 400 });
  }

  // Return cached result if fresh
  const cacheKey = `scan:${mint}`;
  const cached = cache.get<TokenScanResult>(cacheKey);
  if (cached) {
    return NextResponse.json({ success: true, data: cached });
  }

  // Fetch all data sources in parallel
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

  // Identity
  let identity = await checkIdentity(mint, name, symbol);
  identity = detectConflict(identity, name, symbol);

  // Security checks
  const checks = runSecurityChecks({ mintInfo, largestHolders, securityInfo, pools });

  // Scoring
  const score = computeScore(identity.verdict, checks);

  // Market data
  const pool = pools?.data?.[0]?.attributes;
  const liquidityUsd = pool?.reserve_in_usd ? parseFloat(pool.reserve_in_usd) : null;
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
      liquidityUsd,
      volume24h,
      poolAge: poolAgeDays !== null ? `${poolAgeDays} days` : null,
      buySellRatio,
    },
  };

  // AI explanations (non-blocking — if it fails, scan still returns)
  const { summary, checkExplanations } = await generateExplanations(scanResult);
  scanResult.aiSummary = summary;
  scanResult.checks = scanResult.checks.map((c) => ({
    ...c,
    explanation: checkExplanations[c.id] ?? null,
  }));

  cache.set(cacheKey, scanResult, THRESHOLDS.cache.scanResult);

  return NextResponse.json({ success: true, data: scanResult });
}
