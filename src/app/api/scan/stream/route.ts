import { NextRequest } from "next/server";
import {
  isValidSolanaAddress,
  getMintAccountInfo,
  getLargestHolders,
  getMetaplexMetadata,
  getHolderOwners,
} from "@/lib/solana";
import {
  getOnchainToken,
  getTokenSecurityInfo,
  getTokenPools,
  getTopPools,
  getPoolTrades,
  getPoolAddress,
  getNotableCoins,
  getCoinList,
  buildVerifiedMints,
  type PoolEntry,
  type ExcludedPool,
} from "@/lib/coingecko";
import { checkIdentity, detectConflict } from "@/lib/identity";
import { runSecurityChecks, parseToken2022Extensions } from "@/lib/security";
import { computeScore } from "@/lib/scoring";
import { generateExplanations } from "@/lib/ai";
import { cache } from "@/lib/cache";
import { THRESHOLDS } from "@/config/thresholds";
import { ipLimiter, getClientIp } from "@/lib/ratelimit";
import type { TokenScanResult, TokenMetadata, PoolSummary, StepId, ScanProgressEvent } from "@/types";

export const maxDuration = 30;

const STEP_IDS: StepId[] = [
  "identity", "mint_account", "extensions", "metadata",
  "pools", "holders", "trades", "scoring", "explanation",
];

export async function GET(req: NextRequest): Promise<Response> {
  const ip = getClientIp(req);
  const rl = ipLimiter.check(ip);
  if (!rl.ok) {
    return new Response(
      JSON.stringify({ error: `Rate limit reached. Try again in ${rl.retryAfter}s.` }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  const mint = req.nextUrl.searchParams.get("mint")?.trim();
  if (!mint) {
    return new Response(JSON.stringify({ error: "Missing mint address" }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }
  if (!isValidSolanaAddress(mint)) {
    return new Response(JSON.stringify({ error: "Invalid Solana mint address" }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }

  const noCache = req.nextUrl.searchParams.get("refresh") === "1";
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let streamClosed = false;
      function emit(event: ScanProgressEvent) {
        if (streamClosed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          streamClosed = true;
        }
      }

      try {
        // ── Cached path: synthetic rapid replay ───────────────────────────
        if (!noCache) {
          const cached = cache.get<TokenScanResult>(`scan:${mint}`);
          if (cached) {
            for (const id of STEP_IDS) {
              emit({ type: "step", id, status: "done" });
            }
            emit({ type: "done", result: cached });
            controller.close();
            return;
          }
        }

        // ── Live scan: emit steps as they complete ─────────────────────────

        // Wave 1: all independent fetches start immediately
        const tokenP = getOnchainToken(mint);
        const mintInfoP = getMintAccountInfo(mint);
        const holdersP = getLargestHolders(mint);
        const metaplexP = getMetaplexMetadata(mint);
        const securityP = getTokenSecurityInfo(mint);
        const poolsP = getTokenPools(mint);
        const notableCoinsP = getNotableCoins();

        // identity step: getOnchainToken → checkIdentity
        const identityP = tokenP.then(async (token) => {
          const attrs = token?.data?.attributes;
          const name = attrs?.name ?? null;
          const symbol = attrs?.symbol ?? null;
          const notableCoins = await notableCoinsP;
          let identity = await checkIdentity(mint, name, symbol, undefined, undefined, notableCoins);
          identity = detectConflict(identity, name, symbol);
          emit({ type: "step", id: "identity", status: "done" });
          return { token, name, symbol, identity };
        }).catch(() => {
          emit({ type: "step", id: "identity", status: "failed" });
          return {
            token: null as null,
            name: null as null,
            symbol: null as null,
            identity: {
              verdict: "unlisted" as const,
              verdictDetails: "Identity check failed.",
              listedCoin: null,
              lookalikesFound: null,
              infoMatch: null,
            },
          };
        });

        // mint_account step
        const mintInfoCompletedP = mintInfoP.then((mintInfo) => {
          emit({ type: "step", id: "mint_account", status: "done" });
          return mintInfo;
        }).catch(() => {
          emit({ type: "step", id: "mint_account", status: "failed" });
          return null;
        });

        // extensions step: depends on mintInfo
        const extensionsP = mintInfoP.then((mintInfo) => {
          const isT2022 = mintInfo?.program === "spl-token-2022";
          const extensions = parseToken2022Extensions(mintInfo?.extensions ?? []);
          emit({ type: "step", id: "extensions", status: isT2022 ? "done" : "skipped" });
          return extensions;
        }).catch(() => {
          emit({ type: "step", id: "extensions", status: "skipped" });
          return [];
        });

        // metadata step: depends on metaplexP + mintInfoP
        const metadataP = Promise.all([metaplexP, mintInfoP]).then(([metaplexMeta, mintInfo]) => {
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
          emit({ type: "step", id: "metadata", status: "done" });
          return tokenMetadata;
        }).catch(() => {
          emit({ type: "step", id: "metadata", status: "failed" });
          return null;
        });

        // pools step: waits on poolsP + tokenP (for market cap / FDV filter)
        const poolDataP = Promise.all([poolsP, tokenP]).then(async ([pools, token]) => {
          const coinList = await getCoinList();
          const verifiedMints = buildVerifiedMints(coinList);
          const tokenAttrs = token?.data?.attributes;
          const scannedMarketCapUsd = parseFloat(tokenAttrs?.market_cap_usd ?? "0") || undefined;
          const scannedFdvUsd = parseFloat(tokenAttrs?.fdv_usd ?? "0") || undefined;
          const { valid: topPools, excluded: excludedPools } = getTopPools(pools, { scannedMint: mint, verifiedMints, scannedMarketCapUsd, scannedFdvUsd });
          emit({ type: "step", id: "pools", status: "done" });
          return { pools, topPools, filteredPools: { data: topPools } as typeof pools, excludedPools };
        }).catch(() => {
          emit({ type: "step", id: "pools", status: "failed" });
          return { pools: null as null, topPools: [] as PoolEntry[], filteredPools: null as null, excludedPools: [] as ExcludedPool[] };
        });

        // holders step: depends on holdersP + poolDataP
        const holdersDataP = Promise.all([holdersP, poolDataP]).then(async ([largeHolders, poolResult]) => {
          const knownPoolAddresses = new Set<string>(
            poolResult.topPools.map(getPoolAddress).filter((a): a is string => a !== null)
          );
          const holderOwners = await Promise.race([
            getHolderOwners(largeHolders, null, knownPoolAddresses),
            new Promise<null>((r) => setTimeout(() => r(null), 7_000)),
          ]);
          emit({ type: "step", id: "holders", status: "done" });
          return { largeHolders, holderOwners };
        }).catch(() => {
          emit({ type: "step", id: "holders", status: "failed" });
          return { largeHolders: [] as Awaited<ReturnType<typeof getLargestHolders>>, holderOwners: null };
        });

        // trades step: depends on poolDataP
        const tradesP = poolDataP.then(async ({ topPools }) => {
          const topPoolForTrades = topPools.find(
            (p) => (parseFloat(p.attributes?.reserve_in_usd ?? "0") || 0) >= 5_000
          );
          const topPoolAddr = topPoolForTrades ? getPoolAddress(topPoolForTrades) : null;
          if (!topPoolAddr) {
            emit({ type: "step", id: "trades", status: "skipped" });
            return null;
          }
          const tradeData = await Promise.race([
            getPoolTrades(topPoolAddr),
            new Promise<null>((r) => setTimeout(() => r(null), 10_000)),
          ]);
          emit({ type: "step", id: "trades", status: "done" });
          return tradeData;
        }).catch(() => {
          emit({ type: "step", id: "trades", status: "skipped" });
          return null;
        });

        // Await all wave-2 results
        const [
          { name, symbol, identity },
          mintInfo,
          extensions,
          tokenMetadata,
          { topPools, filteredPools, excludedPools },
          { largeHolders, holderOwners },
          tradeData,
          securityInfo,
        ] = await Promise.all([
          identityP,
          mintInfoCompletedP,
          extensionsP,
          metadataP,
          poolDataP,
          holdersDataP,
          tradesP,
          securityP.catch(() => null),
        ]);

        // scoring step (synchronous but non-trivial)
        emit({ type: "step", id: "scoring", status: "running" });
        const checks = runSecurityChecks({
          mint,
          mintInfo,
          largestHolders: largeHolders,
          securityInfo,
          pools: filteredPools,
          excludedPoolCount: excludedPools.length,
          tokenMetadata,
          holderOwners,
          verdict: identity.verdict,
          tradeData,
          lookalikesFound: identity.lookalikesFound,
          infoMatch: identity.infoMatch,
        });
        const score = computeScore(
          identity.verdict,
          checks,
          undefined,
          identity.listedCoin ? { name: identity.listedCoin.name, symbol: identity.listedCoin.symbol } : null
        );

        const tokenAttrs = (await tokenP.catch(() => null))?.data?.attributes;
        const logoUrl = tokenAttrs?.image_url ?? null;

        const totalLiquidityUsd = topPools.length > 0
          ? topPools.reduce((sum, p) => {
              const v = parseFloat(p.attributes?.reserve_in_usd ?? "0");
              return isNaN(v) ? sum : sum + v;
            }, 0)
          : null;

        const pool0 = topPools[0]?.attributes;
        const volume24h = pool0?.volume_usd?.h24 ? parseFloat(pool0.volume_usd.h24) : null;
        const poolCreatedAt = pool0?.pool_created_at ?? null;
        const poolAgeDays = poolCreatedAt
          ? Math.floor((Date.now() - new Date(poolCreatedAt).getTime()) / 86_400_000)
          : null;
        const txns = pool0?.transactions?.h24;
        const buySellRatio =
          txns && txns.buys !== undefined && txns.sells !== undefined && txns.buys + txns.sells > 0
            ? txns.sells / (txns.buys + txns.sells)
            : null;

        const topPoolsSummary: PoolSummary[] = topPools
          .map((p) => {
            const addr = getPoolAddress(p);
            const createdStr = p.attributes?.pool_created_at ?? null;
            const ageDays = createdStr
              ? Math.floor((Date.now() - new Date(createdStr).getTime()) / 86_400_000)
              : null;
            const quoteId = p.relationships?.quote_token?.data?.id ?? null;
            const quoteTokenMint = quoteId?.startsWith("solana_") ? quoteId.slice(7) : (quoteId ?? null);
            const dex = p.relationships?.dex?.data?.id ?? "";
            const liq = parseFloat(p.attributes?.reserve_in_usd ?? "0") || 0;
            return {
              address: addr,
              name: p.attributes?.name ?? "Unknown",
              dex,
              priceUsd: parseFloat(p.attributes?.base_token_price_usd ?? "0") || null,
              liquidityUsd: liq,
              volume24h: p.attributes?.volume_usd?.h24 ? parseFloat(p.attributes.volume_usd.h24) : null,
              ageDays,
              quoteTokenMint,
            };
          })
          .filter((p) => p.liquidityUsd > 0);

        emit({ type: "step", id: "scoring", status: "done" });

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
          topPools: topPoolsSummary,
          excludedPools,
          score,
          aiSummary: null,
          marketData: {
            priceUsd: tokenAttrs?.price_usd ? parseFloat(tokenAttrs.price_usd) : null,
            liquidityUsd: totalLiquidityUsd && totalLiquidityUsd > 0 ? totalLiquidityUsd : null,
            volume24h,
            poolAge: poolAgeDays !== null ? `${poolAgeDays} days` : null,
            buySellRatio,
          },
        };

        // explanation step (Gemini — slowest)
        emit({ type: "step", id: "explanation", status: "running" });
        const { summary, checkExplanations } = await generateExplanations(scanResult, noCache);
        scanResult.aiSummary = summary;
        scanResult.checks = scanResult.checks.map((c) => ({
          ...c,
          explanation: checkExplanations[c.id] ?? null,
        }));
        emit({ type: "step", id: "explanation", status: "done" });

        cache.set(`scan:${mint}`, scanResult, THRESHOLDS.cache.scanResult);
        emit({ type: "done", result: scanResult });

      } catch (err) {
        console.error("[Copycat/stream] Error:", err);
        emit({ type: "error", message: "Scan failed. Please try again." });
      } finally {
        if (!streamClosed) {
          try { controller.close(); } catch { /* already closed */ }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
