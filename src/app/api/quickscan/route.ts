import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress, getMintAccountInfo } from "@/lib/solana";
import { getOnchainToken, getTokenPools, getTopPools, getCoinList, buildVerifiedMints } from "@/lib/coingecko";
import { checkIdentity, detectConflict } from "@/lib/identity";
import { runSecurityChecks, parseToken2022Extensions } from "@/lib/security";
import { computeScore } from "@/lib/scoring";
import { cache } from "@/lib/cache";
import type { QuickScanResult, ApiErrorResponse } from "@/types";

export const maxDuration = 20;

const QUICKSCAN_COVERAGE_MIN = 40;
const CACHE_TTL_MS = 2 * 60 * 1000;

export async function GET(
  req: NextRequest
): Promise<NextResponse<{ success: true; data: QuickScanResult } | ApiErrorResponse>> {
  const mint = req.nextUrl.searchParams.get("mint")?.trim();

  if (!mint) {
    return NextResponse.json({ success: false, error: "Missing mint address" }, { status: 400 });
  }
  if (!isValidSolanaAddress(mint)) {
    return NextResponse.json({ success: false, error: "Invalid mint address" }, { status: 400 });
  }

  const cacheKey = `qs:${mint}`;
  const cached = cache.get<QuickScanResult>(cacheKey);
  if (cached) return NextResponse.json({ success: true, data: cached });

  try {
    const [mintInfo, onchainToken, pools] = await Promise.all([
      getMintAccountInfo(mint),
      getOnchainToken(mint),
      getTokenPools(mint),
    ]);

    const attrs = onchainToken?.data?.attributes;
    const name = attrs?.name ?? null;
    const symbol = attrs?.symbol ?? null;
    const logoUrl = attrs?.image_url ?? null;

    let identity = await checkIdentity(mint, name, symbol);
    identity = detectConflict(identity, name, symbol);

    const coinList = await getCoinList();
    const verifiedMints = buildVerifiedMints(coinList);
    const { valid: topPools, excluded: excludedPools } = getTopPools(pools, { scannedMint: mint, verifiedMints });
    const checks = runSecurityChecks({
      mint,
      mintInfo,
      largestHolders: [],
      securityInfo: null,
      pools: { data: topPools },
      excludedPoolCount: excludedPools.length,
      tokenMetadata: null,
      holderOwners: null,
      verdict: identity.verdict,
      tradeData: null,
      lookalikesFound: identity.lookalikesFound,
      infoMatch: identity.infoMatch,
    });

    const extensions = parseToken2022Extensions(mintInfo?.extensions ?? []);
    const score = computeScore(
      identity.verdict,
      checks,
      QUICKSCAN_COVERAGE_MIN,
      identity.listedCoin ? { name: identity.listedCoin.name, symbol: identity.listedCoin.symbol } : null
    );

    const totalLiquidity = topPools.reduce((sum, p) => {
      const v = parseFloat(p.attributes?.reserve_in_usd ?? "0");
      return isNaN(v) ? sum : sum + v;
    }, 0);

    const result: QuickScanResult = {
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
      score,
      marketData: {
        priceUsd: attrs?.price_usd ? parseFloat(attrs.price_usd) : null,
        liquidityUsd: totalLiquidity > 0 ? totalLiquidity : null,
      },
    };

    cache.set(cacheKey, result, CACHE_TTL_MS);
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    console.error("[Copycat/quickscan] Error for mint:", err);
    return NextResponse.json({ success: false, error: "Scan failed. Please try again." }, { status: 500 });
  }
}
