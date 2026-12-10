import type { TokenScanResult } from "@/types";
import { SecurityCheckRow } from "./SecurityCheckRow";
import { formatUsd } from "@/lib/format";

const LIQUIDITY_CHECK_IDS = ["liquidity", "pool_age", "liquidity_concentration", "price_dispersion"];
const TRADING_CHECK_IDS = ["buy_sell_ratio", "trading_concentration"];

function formatAge(days: number | null): string {
  if (days === null) return "—";
  if (days === 0) return "<1d";
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}

const DEX_LABELS: Record<string, string> = {
  raydium: "Raydium",
  "raydium-cpmm": "Raydium",
  "raydium-clmm": "Raydium",
  orca: "Orca",
  "orca-whirlpools": "Orca",
  "meteora-pools": "Meteora",
  "meteora-dlmm": "Meteora DLMM",
  "pump-fun-amm": "Pump.fun",
  pumpfun: "Pump.fun",
  "lifinity-v2": "Lifinity",
  jupiter: "Jupiter",
};

function formatDex(dex: string): string {
  return DEX_LABELS[dex.toLowerCase()] ?? dex;
}

export function MarketSection({ scan }: { scan: TokenScanResult }) {
  const liquidityChecks = scan.checks.filter((c) => LIQUIDITY_CHECK_IDS.includes(c.id));
  const tradingChecks = scan.checks.filter((c) => TRADING_CHECK_IDS.includes(c.id));

  if (scan.topPools.length === 0 && liquidityChecks.length === 0 && tradingChecks.length === 0) {
    return null;
  }

  return (
    <div className="bg-surface-raised border border-line rounded-[6px] p-6">
      <h2 className="type-heading text-ink mb-5">Market</h2>

      {scan.topPools.length > 0 && (
        <div className="mb-6 overflow-x-auto -mx-1">
          <table className="w-full text-left min-w-[500px]">
            <thead>
              <tr className="border-b border-line">
                <th className="type-label text-ink-muted pb-2 pr-3 font-medium whitespace-nowrap">DEX</th>
                <th className="type-label text-ink-muted pb-2 pr-3 font-medium whitespace-nowrap">Pair</th>
                <th className="type-label text-ink-muted pb-2 pr-3 font-medium text-right whitespace-nowrap">Liquidity</th>
                <th className="type-label text-ink-muted pb-2 pr-3 font-medium text-right whitespace-nowrap">24h Vol</th>
                <th className="type-label text-ink-muted pb-2 pr-3 font-medium text-right whitespace-nowrap">Age</th>
                <th className="type-label text-ink-muted pb-2 font-medium text-right whitespace-nowrap">Price</th>
              </tr>
            </thead>
            <tbody>
              {scan.topPools.map((pool, i) => (
                <tr key={pool.address ?? i} className="border-b border-line last:border-0">
                  <td className="type-small text-ink-muted py-2 pr-3 whitespace-nowrap">
                    {formatDex(pool.dex) || "—"}
                  </td>
                  <td className="type-address text-ink py-2 pr-3 text-xs whitespace-nowrap">
                    {pool.name}
                  </td>
                  <td className="type-small text-ink py-2 pr-3 text-right whitespace-nowrap">
                    {formatUsd(pool.liquidityUsd)}
                  </td>
                  <td className="type-small text-ink py-2 pr-3 text-right whitespace-nowrap">
                    {pool.volume24h ? formatUsd(pool.volume24h) : <span className="text-ink-muted">—</span>}
                  </td>
                  <td className="type-small text-ink py-2 pr-3 text-right whitespace-nowrap">
                    {formatAge(pool.ageDays)}
                  </td>
                  <td className="type-small text-ink py-2 text-right whitespace-nowrap">
                    {pool.priceUsd ? formatUsd(pool.priceUsd) : <span className="text-ink-muted">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {scan.excludedPools && scan.excludedPools.length > 0 && (
        <details className="mb-6 group">
          <summary className="type-small text-ink-muted cursor-pointer list-none flex items-center gap-1.5 select-none">
            <span className="transition-transform group-open:rotate-90 inline-block">▸</span>
            Ignored pools ({scan.excludedPools.length}): likely fake or inflated
          </summary>
          <div className="mt-2 overflow-x-auto -mx-1">
            <table className="w-full text-left min-w-[420px]">
              <thead>
                <tr className="border-b border-line">
                  <th className="type-label text-ink-muted pb-2 pr-3 font-medium whitespace-nowrap">DEX</th>
                  <th className="type-label text-ink-muted pb-2 pr-3 font-medium whitespace-nowrap">Pool</th>
                  <th className="type-label text-ink-muted pb-2 pr-3 font-medium text-right whitespace-nowrap">Reserve</th>
                  <th className="type-label text-ink-muted pb-2 font-medium whitespace-nowrap">Reason</th>
                </tr>
              </thead>
              <tbody>
                {scan.excludedPools.map((p, i) => (
                  <tr key={i} className="border-b border-line last:border-0 opacity-50">
                    <td className="type-small text-ink-muted py-1.5 pr-3 whitespace-nowrap">
                      {formatDex(p.dex) || "—"}
                    </td>
                    <td className="type-address text-ink py-1.5 pr-3 text-xs whitespace-nowrap">
                      {p.name}
                    </td>
                    <td className="type-small text-ink py-1.5 pr-3 text-right whitespace-nowrap">
                      {formatUsd(p.liquidityUsd)}
                    </td>
                    <td className="type-small text-ink-muted py-1.5 whitespace-nowrap">
                      {p.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {(liquidityChecks.length > 0 || tradingChecks.length > 0) && (
        <div className="space-y-6">
          {liquidityChecks.length > 0 && (
            <div>
              <div className="type-label text-ink-muted mb-2">Liquidity</div>
              <div className="space-y-2">
                {liquidityChecks.map((c) => (
                  <SecurityCheckRow key={c.id} check={c} />
                ))}
              </div>
            </div>
          )}
          {tradingChecks.length > 0 && (
            <div>
              <div className="type-label text-ink-muted mb-2">Trading</div>
              <div className="space-y-2">
                {tradingChecks.map((c) => (
                  <SecurityCheckRow key={c.id} check={c} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
