import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { VerdictBadge } from "@/components/VerdictBadge";
import { RiskScoreGauge } from "@/components/RiskScoreGauge";
import { SecurityCheckRow } from "@/components/SecurityCheckRow";
import { AiSummary } from "@/components/AiSummary";
import type { TokenScanResult, ApiScanResponse, ApiErrorResponse } from "@/types";

interface Props {
  params: Promise<{ mint: string }>;
}

async function fetchScan(mint: string): Promise<TokenScanResult | null> {
  try {
    const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
    const res = await fetch(`${base}/api/scan?mint=${mint}`, {
      next: { revalidate: 300 }, // ISR: revalidate every 5 min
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

const VERDICT_HEADINGS: Record<string, string> = {
  verified: "This token is verified",
  possible_impersonator: "Possible impersonator detected",
  unlisted: "This token is unlisted",
  conflicting: "Conflicting metadata detected",
};

export default async function ScanPage({ params }: Props) {
  const { mint } = await params;
  const scan = await fetchScan(mint);

  if (!scan) {
    notFound();
  }

  const warnings = scan.checks.filter((c) => c.status === "warning" || c.status === "fail");
  const passes = scan.checks.filter((c) => c.status === "pass");
  const unavailable = scan.checks.filter((c) => c.status === "unavailable");

  return (
    <main className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-5">

        {/* Header */}
        <div className="flex items-center justify-between">
          <a href="/" className="text-sm text-blue-600 hover:underline flex items-center gap-1">
            ← New scan
          </a>
          <button
            onClick={() => {}}
            className="text-sm text-gray-500 hover:text-gray-700"
            title="Copy link"
          >
            Share ↗
          </button>
        </div>

        {/* Token identity card */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start gap-4">
            {scan.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={scan.logoUrl}
                alt={scan.name ?? "token"}
                className="w-12 h-12 rounded-full object-cover"
              />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h1 className="text-xl font-bold text-gray-900">
                  {scan.name ?? "Unknown Token"}
                </h1>
                {scan.symbol && (
                  <span className="text-sm font-mono text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                    {scan.symbol}
                  </span>
                )}
              </div>
              <p className="text-xs font-mono text-gray-400 break-all">{scan.mint}</p>
              <div className="mt-3">
                <VerdictBadge verdict={scan.verdict} />
              </div>
            </div>
          </div>

          <div className="mt-4 p-3 bg-gray-50 rounded-lg text-sm text-gray-600 leading-relaxed">
            {scan.verdictDetails}
          </div>

          {/* Listed coin reference */}
          {scan.listedCoin && scan.verdict !== "verified" && (
            <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
              <span className="font-semibold">Official token: </span>
              {scan.listedCoin.name} ({scan.listedCoin.symbol}) — id:{" "}
              <span className="font-mono">{scan.listedCoin.id}</span>
            </div>
          )}

          {/* Market data strip */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Price", value: scan.marketData.priceUsd ? `$${scan.marketData.priceUsd.toFixed(6)}` : null },
              { label: "Liquidity", value: scan.marketData.liquidityUsd ? `$${scan.marketData.liquidityUsd.toLocaleString()}` : null },
              { label: "24h Volume", value: scan.marketData.volume24h ? `$${scan.marketData.volume24h.toLocaleString()}` : null },
              { label: "Pool age", value: scan.marketData.poolAge },
            ].map((item) => (
              <div key={item.label} className="text-center">
                <div className="text-xs text-gray-400 uppercase tracking-wide mb-0.5">{item.label}</div>
                <div className="text-sm font-semibold text-gray-700">
                  {item.value ?? <span className="text-gray-300">—</span>}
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
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Security Checks</h2>

          {warnings.length > 0 && (
            <div className="mb-4 space-y-2">
              <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
                Warnings & Failures
              </div>
              {warnings.map((c) => <SecurityCheckRow key={c.id} check={c} />)}
            </div>
          )}

          {passes.length > 0 && (
            <div className="mb-4 space-y-2">
              <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
                Passed
              </div>
              {passes.map((c) => <SecurityCheckRow key={c.id} check={c} />)}
            </div>
          )}

          {unavailable.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
                Unavailable
              </div>
              {unavailable.map((c) => <SecurityCheckRow key={c.id} check={c} />)}
            </div>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-gray-400 pb-4">
          Scanned {new Date(scan.scannedAt).toLocaleString()} · Copycat reports risk indicators, not proof of fraud.
        </p>
      </div>
    </main>
  );
}
