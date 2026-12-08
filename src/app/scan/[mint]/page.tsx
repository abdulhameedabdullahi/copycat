import { notFound } from "next/navigation";

export const instant = false;
export const maxDuration = 30;

import type { Metadata } from "next";
import { VerdictBadge } from "@/components/VerdictBadge";
import { RiskScoreGauge } from "@/components/RiskScoreGauge";
import { SecurityCheckRow } from "@/components/SecurityCheckRow";
import { AiSummary } from "@/components/AiSummary";
import type { TokenScanResult, ApiScanResponse, ApiErrorResponse } from "@/types";
import { formatUsd } from "@/lib/format";

interface Props {
  params: Promise<{ mint: string }>;
}

async function fetchScan(mint: string): Promise<TokenScanResult | null> {
  try {
    const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
    const res = await fetch(`${base}/api/scan?mint=${mint}`, {
      next: { revalidate: 300 },
    });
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

export default async function ScanPage({ params }: Props) {
  const { mint } = await params;
  const scan = await fetchScan(mint);

  if (!scan) notFound();

  const warnings = scan.checks.filter((c) => c.status === "warning" || c.status === "fail");
  const passes = scan.checks.filter((c) => c.status === "pass");
  const unavailable = scan.checks.filter((c) => c.status === "unavailable");

  return (
    <main className="min-h-screen bg-surface py-8 px-4">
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
            {warnings.length > 0 && (
              <div>
                <div className="type-label text-ink-muted mb-2">Warnings and failures</div>
                <div className="space-y-2">
                  {warnings.map((c) => <SecurityCheckRow key={c.id} check={c} />)}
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

            {unavailable.length > 0 && (
              <div>
                <div className="type-label text-ink-muted mb-2">Unavailable</div>
                <div className="space-y-2">
                  {unavailable.map((c) => <SecurityCheckRow key={c.id} check={c} />)}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <p className="type-small text-ink-muted text-center pb-4">
          Scanned {new Date(scan.scannedAt).toLocaleString()} · Copycat reports risk indicators, not proof of fraud.
        </p>
      </div>
    </main>
  );
}
