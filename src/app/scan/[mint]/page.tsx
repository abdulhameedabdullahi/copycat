import { notFound } from "next/navigation";

export const instant = false;
export const maxDuration = 30;

import type { Metadata } from "next";
import { VerdictBadge } from "@/components/VerdictBadge";
import { RiskScoreGauge } from "@/components/RiskScoreGauge";
import { SecurityCheckRow } from "@/components/SecurityCheckRow";
import { AiSummary } from "@/components/AiSummary";
import { TokenExtensionsPanel } from "@/components/TokenExtensionsPanel";
import { MarketSection } from "@/components/MarketSection";
import type { TokenScanResult, ApiScanResponse, ApiErrorResponse } from "@/types";
import { formatUsd } from "@/lib/format";

const MARKET_CHECK_IDS = new Set([
  "liquidity", "pool_age", "liquidity_concentration", "price_dispersion",
  "buy_sell_ratio", "trading_concentration",
]);

interface Props {
  params: Promise<{ mint: string }>;
  searchParams: Promise<{ refresh?: string }>;
}

async function fetchScan(mint: string, noCache: boolean): Promise<TokenScanResult | null> {
  try {
    const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
    const url = `${base}/api/scan?mint=${mint}${noCache ? "&refresh=1" : ""}`;
    const res = await fetch(url, noCache ? { cache: "no-store" } : { next: { revalidate: 300 } });
    const json = (await res.json()) as ApiScanResponse | ApiErrorResponse;
    if (!json.success) return null;
    return json.data;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { mint } = await params;
  return {
    title: `Scan ${mint.slice(0, 8)}… — Copycat`,
    description: `Solana token security scan for mint address ${mint}`,
  };
}

function truncateMint(mint: string) {
  if (mint.length <= 12) return mint;
  return `${mint.slice(0, 6)}…${mint.slice(-4)}`;
}

export default async function ScanPage({ params, searchParams }: Props) {
  const { mint } = await params;
  const { refresh } = await searchParams;
  const noCache = refresh === "1";
  const scan = await fetchScan(mint, noCache);

  if (!scan) notFound();

  // Market checks are shown in the dedicated Market section, not in Security checks
  const secChecks = scan.checks.filter((c) => !MARKET_CHECK_IDS.has(c.id));
  const needsAttention = secChecks.filter((c) => c.status === "warning" || c.status === "fail" || c.status === "unavailable");
  const passes = secChecks.filter((c) => c.status === "pass" || c.status === "info");

  return (
    <main className="min-h-screen bg-surface py-6 px-3 sm:py-8 sm:px-4">
      <div className="max-w-2xl mx-auto space-y-4">

        {/* Nav row */}
        <div className="flex items-center justify-between py-1">
          <a href="/" className="inline-flex items-center gap-1.5 type-small text-ink-muted hover:text-ink transition-colors">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            New scan
          </a>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/copycat-lockup-on-dark.svg" alt="Copycat" height="24" style={{ height: 24, width: "auto" }} />
        </div>

        {/* Identity card */}
        <div className="bg-surface-raised border border-line rounded-[6px] p-6">
          <div className="flex items-start gap-4">
            {scan.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={scan.logoUrl}
                alt={scan.name ?? "token"}
                className="w-12 h-12 rounded-full object-cover shrink-0 border border-line"
              />
            )}
            <div className="flex-1 min-w-0">
              {/* Verdict line */}
              <div className="mb-3">
                <VerdictBadge verdict={scan.verdict} />
              </div>

              {/* Token name */}
              <div className="flex flex-wrap items-baseline gap-2 mb-1">
                <h1 className="type-title text-ink">
                  {scan.name ?? "Unknown token"}
                </h1>
                {scan.symbol && (
                  <span className="type-label text-ink-muted">{scan.symbol}</span>
                )}
              </div>

              {/* Mint address */}
              <p
                className="type-address text-ink-muted break-all"
                title={scan.mint}
              >
                {scan.mint}
              </p>
            </div>
          </div>

          {/* Verdict detail */}
          <p className="type-body text-ink-muted mt-4 leading-relaxed">
            {scan.verdictDetails}
          </p>

          {/* Official token reference */}
          {scan.listedCoin && scan.verdict !== "verified" && (
            <div className="mt-4 p-3 bg-caution-soft rounded-[2px] flex items-start gap-2">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className="text-caution shrink-0 mt-0.5" aria-hidden="true">
                <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <p className="type-small text-caution">
                <span className="font-semibold">Official token:</span>{" "}
                {scan.listedCoin.name} ({scan.listedCoin.symbol}) — id:{" "}
                <span className="type-address">{scan.listedCoin.id}</span>
              </p>
            </div>
          )}

          {/* Market data */}
          <div className="mt-5 pt-5 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Price", value: scan.marketData.priceUsd ? formatUsd(scan.marketData.priceUsd) : null },
              { label: "Liquidity", value: scan.marketData.liquidityUsd ? formatUsd(scan.marketData.liquidityUsd) : null },
              { label: "24h volume", value: scan.marketData.volume24h ? formatUsd(scan.marketData.volume24h) : null },
              { label: "Pool age", value: scan.marketData.poolAge },
            ].map((item) => (
              <div key={item.label}>
                <div className="type-label text-ink-muted mb-1">{item.label}</div>
                <div className="type-figure text-ink">
                  {item.value ?? <span className="text-ink-muted">—</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI summary */}
        <AiSummary summary={scan.aiSummary} />

        {/* Risk score */}
        <RiskScoreGauge score={scan.score} />

        {/* Security checks */}
        <div className="bg-surface-raised border border-line rounded-[6px] p-6">
          <h2 className="type-heading text-ink mb-5">Security checks</h2>

          <div className="space-y-6">
            {needsAttention.length > 0 && (
              <div>
                <div className="type-label text-ink-muted mb-2">Needs attention</div>
                <div className="space-y-2">
                  {needsAttention.map((c) => <SecurityCheckRow key={c.id} check={c} />)}
                </div>
              </div>
            )}

            {passes.length > 0 && (
              <div>
                <div className="type-label text-ink-muted mb-2">Passed</div>
                <div className="space-y-2">
                  {passes.map((c) => <SecurityCheckRow key={c.id} check={c} />)}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Token-2022 extensions panel */}
        {scan.extensions.length > 0 && (
          <TokenExtensionsPanel extensions={scan.extensions} />
        )}

        {/* Market section — pool table + liquidity/trading findings */}
        <MarketSection scan={scan} />

        {/* Holder owner breakdown */}
        {scan.holderOwners && (
          <div className="bg-surface-raised border border-line rounded-[6px] p-6">
            <h2 className="type-heading text-ink mb-1">Holder concentration by owner</h2>
            <p className="type-small text-ink-muted mb-4">{scan.holderOwners.note}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-4">
              <div>
                <div className="type-label text-ink-muted mb-1">Wallets (top 5)</div>
                <div className="type-figure text-ink">{scan.holderOwners.top5Share.toFixed(1)}%</div>
              </div>
              <div>
                <div className="type-label text-ink-muted mb-1">Wallets (top 10)</div>
                <div className="type-figure text-ink">{scan.holderOwners.walletShare.toFixed(1)}%</div>
              </div>
              {scan.holderOwners.combinedShare > scan.holderOwners.walletShare + 0.09 && (
                <div>
                  <div className="type-label text-ink-muted mb-1">Incl. program-controlled</div>
                  <div className="type-figure text-ink">{scan.holderOwners.combinedShare.toFixed(1)}%</div>
                </div>
              )}
            </div>
            {scan.holderOwners.largestOwner && (
              <div className="mb-4">
                <div className="type-label text-ink-muted mb-1">Largest wallet owner</div>
                <div className="flex items-baseline gap-2">
                  <span className="type-address text-ink break-all">{scan.holderOwners.largestOwner.owner}</span>
                  <span className="type-label text-ink-muted shrink-0">
                    {scan.holderOwners.largestOwner.percentage.toFixed(1)}%
                  </span>
                </div>
              </div>
            )}
            {scan.holderOwners.owners.length > 0 && (
              <div className="space-y-1.5 mb-4">
                <div className="type-label text-ink-muted mb-2">Wallet owners</div>
                {scan.holderOwners.owners.map((o, i) => (
                  <div key={o.owner} className="flex items-center gap-2">
                    <span className="type-small text-ink-muted w-5 shrink-0">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="type-address text-ink-muted truncate text-xs">{o.owner}</div>
                    </div>
                    <span className="type-small text-ink shrink-0 w-14 text-right">{o.percentage.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            )}
            {scan.holderOwners.unknownPrograms.length > 0 && (
              <div className="space-y-1.5 mb-4">
                <div className="type-label text-ink-muted mb-2">Program-controlled accounts</div>
                {scan.holderOwners.unknownPrograms.map((o) => (
                  <div key={o.owner} className="flex items-start gap-2">
                    <span className="type-small text-ink-muted w-5 shrink-0 mt-0.5">—</span>
                    <div className="flex-1 min-w-0">
                      <div className="type-address text-ink-muted truncate text-xs">{o.owner}</div>
                      {o.label && (
                        <div className="type-small text-ink-muted mt-0.5">{o.label}</div>
                      )}
                    </div>
                    <span className="type-small text-ink shrink-0 w-14 text-right">{o.percentage.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            )}
            {scan.holderOwners.programVaults.length > 0 && (
              <div className="space-y-1.5">
                <div className="type-label text-ink-muted mb-2">Pools and program vaults</div>
                {scan.holderOwners.programVaults.map((o) => (
                  <div key={o.owner} className="flex items-center gap-2">
                    <span className="type-small text-ink-muted w-5 shrink-0">—</span>
                    <div className="flex-1 min-w-0">
                      <div className="type-address text-ink-muted truncate text-xs">{o.owner}</div>
                    </div>
                    <span className="type-small text-ink shrink-0 w-14 text-right">{o.percentage.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <p className="type-small text-ink-muted text-center pb-4">
          Scanned {new Date(scan.scannedAt).toLocaleString()} · Copycat reports risk indicators, not proof of fraud.
        </p>
      </div>
    </main>
  );
}
