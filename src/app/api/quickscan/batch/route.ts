import { NextRequest } from "next/server";
import { batchGetMintAccounts, isValidSolanaAddress } from "@/lib/solana";
import { getOnchainTokenMulti, getCoinList, getTopSolanaCoins, getNotableCoins } from "@/lib/coingecko";
import { checkIdentity, detectConflict } from "@/lib/identity";
import { runSecurityChecks, parseToken2022Extensions } from "@/lib/security";
import { computeScore } from "@/lib/scoring";
import { ipLimiter, getClientIp } from "@/lib/ratelimit";
import type { QuickScanResult } from "@/types";

export const maxDuration = 30;

const BATCH_COVERAGE_MIN = 30;
const MAX_MINTS = 30;

export async function POST(req: NextRequest): Promise<Response> {
  const ip = getClientIp(req);
  const rl = ipLimiter.check(ip);
  if (!rl.ok) {
    return new Response(
      JSON.stringify({ error: `Rate limit reached. Try again in ${rl.retryAfter}s.` }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: { mints?: unknown };
  try {
    body = (await req.json()) as { mints?: unknown };
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!Array.isArray(body.mints) || body.mints.length === 0) {
    return new Response(JSON.stringify({ error: "mints must be a non-empty array." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const rawMints = (body.mints as unknown[]).slice(0, MAX_MINTS);
  const mints = rawMints.filter(
    (m): m is string => typeof m === "string" && isValidSolanaAddress(m)
  );

  if (mints.length === 0) {
    return new Response(JSON.stringify({ error: "No valid mint addresses provided." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const startMs = Date.now();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        // All five in parallel: mint accounts, CoinGecko token data, coin list, top Solana IDs, notable coins
        const [mintInfoMap, cgTokenMap, coinList, topSolanaIds, notableCoins] = await Promise.all([
          batchGetMintAccounts(mints),
          getOnchainTokenMulti(mints),
          getCoinList(),
          getTopSolanaCoins(200),
          getNotableCoins(),
        ] as const);

        // Build all results (checkIdentity calls are fast after coin list is cached)
        const results: QuickScanResult[] = await Promise.all(
          mints.map(async (mint) => {
            const mintInfo = mintInfoMap.get(mint) ?? null;
            const cgData = cgTokenMap.get(mint);

            const name = cgData?.name ?? null;
            const symbol = cgData?.symbol ?? null;
            const logoUrl = cgData?.image_url ?? null;

            let identity = await checkIdentity(mint, name, symbol, coinList, topSolanaIds, notableCoins);
            identity = detectConflict(identity, name, symbol);

            // Build a minimal pool entry for the liquidity check using total_reserve_in_usd
            const totalReserve = parseFloat(cgData?.total_reserve_in_usd ?? "0") || 0;
            const minimalPools = totalReserve > 0
              ? { data: [{ attributes: { reserve_in_usd: String(totalReserve) } }] }
              : null;

            const checks = runSecurityChecks({
              mint,
              mintInfo,
              largestHolders: [],
              securityInfo: null,
              pools: minimalPools,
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
              BATCH_COVERAGE_MIN,
              identity.listedCoin ? { name: identity.listedCoin.name, symbol: identity.listedCoin.symbol } : null
            );

            return {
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
                priceUsd: cgData?.price_usd ? parseFloat(cgData.price_usd) : null,
                liquidityUsd: totalReserve > 0 ? totalReserve : null,
              },
            } satisfies QuickScanResult;
          })
        );

        // Stream in chunks of 10 for progressive UI rendering
        const CHUNK_SIZE = 10;
        for (let i = 0; i < results.length; i += CHUNK_SIZE) {
          const chunk = results.slice(i, i + CHUNK_SIZE);
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ chunk })}\n\n`)
          );
          // Yield between chunks to allow network flushing
          await new Promise((r) => setTimeout(r, 0));
        }

        console.log(
          `[Copycat/batch] ${mints.length} mints in ${Date.now() - startMs}ms`
        );
      } catch (err) {
        console.error("[Copycat/batch] Error:", err);
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: "Batch scan failed." })}\n\n`)
        );
      } finally {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true })}\n\n`));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
