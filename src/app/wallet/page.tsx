"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { VerdictBadge } from "@/components/VerdictBadge";
import { formatUsd } from "@/lib/format";
import type { QuickScanResult, RiskLabel } from "@/types";

// ── Types ─────────────────────────────────────────────────────────────────────

type Phase = "input" | "loading" | "scanning" | "done" | "error";

interface TokenRow {
  mint: string;
  balance: number;
  result: QuickScanResult | null;
  failed: boolean;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function truncateAddress(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function isLikelyAddress(s: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());
}

function isLowLiq(scan: QuickScanResult): boolean {
  return scan.checks.some((c) => c.id === "liquidity" && c.status === "fail");
}

function isSpam(row: TokenRow): boolean {
  if (!row.result || row.failed) return false;
  const liq = row.result.marketData.liquidityUsd;
  return row.result.verdict === "unlisted" && (liq === null || liq < 100);
}

function usdValue(row: TokenRow): number {
  if (!row.result) return -1;
  const p = row.result.marketData.priceUsd;
  return p !== null ? p * row.balance : 0;
}

function labelColorClass(label: RiskLabel | string): string {
  if (label === "High") return "text-danger";
  if (label === "Caution") return "text-caution";
  if (label === "Low") return "text-lime-text";
  return "text-ink-muted";
}

function labelBgClass(label: RiskLabel | string): string {
  if (label === "High") return "bg-danger-soft text-danger";
  if (label === "Caution") return "bg-caution-soft text-caution";
  if (label === "Low") return "bg-lime-soft text-lime-text";
  return "bg-surface text-ink-muted border border-line";
}

function formatBalance(balance: number): string {
  if (balance === 0) return "0";
  if (balance >= 1e15) return `${(balance / 1e15).toFixed(2)}Q`;
  if (balance >= 1e12) return `${(balance / 1e12).toFixed(2)}T`;
  if (balance >= 1e9) return `${(balance / 1e9).toFixed(2)}B`;
  if (balance >= 1e6) return `${(balance / 1e6).toFixed(2)}M`;
  if (balance >= 1e3) return `${(balance / 1e3).toFixed(2)}K`;
  if (balance >= 1) return balance.toFixed(2).replace(/\.?0+$/, "");
  return balance.toPrecision(3);
}

// ── Wallet connect ─────────────────────────────────────────────────────────────

interface WalletProvider {
  connect: (opts?: unknown) => Promise<{ publicKey: { toString(): string } }>;
  publicKey?: { toString(): string } | null;
  isPhantom?: boolean;
  isSolflare?: boolean;
}

function getPhantomProvider(): WalletProvider | null {
  if (typeof window === "undefined") return null;
  const p = (window as unknown as Record<string, unknown>).phantom as Record<string, unknown> | undefined;
  const sol = p?.solana ?? (window as unknown as Record<string, unknown>).solana;
  if (sol && (sol as WalletProvider).isPhantom) return sol as WalletProvider;
  return null;
}

function getSolflareProvider(): WalletProvider | null {
  if (typeof window === "undefined") return null;
  const p = (window as unknown as Record<string, unknown>).solflare as WalletProvider | undefined;
  if (p?.isSolflare) return p;
  return null;
}

function getBackpackProvider(): WalletProvider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const xnft = w.xnft as Record<string, unknown> | undefined;
  const bp = (xnft?.solana ?? w.backpack) as WalletProvider | undefined;
  if (bp) return bp;
  return null;
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function WalletButton({
  name,
  color,
  detected,
  connecting,
  onClick,
}: {
  name: string;
  color: string;
  detected: boolean;
  connecting: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={connecting}
      className="flex items-center gap-2 px-4 py-2.5 bg-surface border border-line rounded-[4px] hover:border-ink-muted transition-colors disabled:opacity-60 w-full sm:w-auto"
    >
      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: detected ? color : "var(--ink-muted)" }} />
      <span className="type-small text-ink font-medium">
        {connecting ? "Connecting…" : detected ? `Connect ${name}` : `Get ${name}`}
      </span>
    </button>
  );
}

function TokenRowItem({ row }: { row: TokenRow }) {
  const scan = row.result;
  if (!scan) return null;

  const val = usdValue(row);
  const displayVal = val > 0 ? formatUsd(val) : formatBalance(row.balance);
  const hasUsd = val > 0;
  const displayName = scan.name ?? scan.symbol ?? truncateAddress(row.mint);

  return (
    <a
      href={`/scan/${row.mint}`}
      className="flex items-center gap-3 px-4 py-3 hover:bg-line/20 transition-colors group"
    >
      {/* Avatar */}
      <div className="w-8 h-8 rounded-full bg-line shrink-0 flex items-center justify-center overflow-hidden">
        {scan.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={scan.logoUrl} alt={displayName} className="w-full h-full object-cover" />
        ) : (
          <span className="type-label text-ink-muted text-[10px]">
            {(scan.symbol ?? scan.name ?? "?").slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>

      {/* Name / mint */}
      <div className="flex-1 min-w-0">
        <div className="type-small font-medium text-ink truncate">{displayName}</div>
        <div className="type-address text-ink-muted text-xs truncate">
          {scan.symbol && scan.name ? scan.symbol : truncateAddress(row.mint)}
        </div>
      </div>

      {/* USD / balance */}
      <div className="text-right shrink-0">
        <div className="type-small font-medium text-ink">{displayVal}</div>
        {hasUsd && (
          <div className="type-address text-ink-muted text-xs">{formatBalance(row.balance)}</div>
        )}
      </div>

      {/* Verdict badge */}
      <div className="shrink-0 hidden sm:block">
        <VerdictBadge verdict={scan.verdict} />
      </div>

      {/* Risk label + Quick check note */}
      <div className="shrink-0 flex flex-col items-end gap-0.5">
        <span className={`inline-block px-2 py-0.5 rounded-[2px] type-label text-[10px] ${labelBgClass(scan.score.label)}`}>
          {scan.score.label}
        </span>
        <span className="type-label text-[9px] text-ink-muted leading-none">
          Quick check
        </span>
      </div>

      {/* Full report link hint + arrow */}
      <div className="flex items-center gap-1 text-ink-muted group-hover:text-ink transition-colors shrink-0">
        <span className="type-label text-[10px] hidden sm:inline whitespace-nowrap">Full report</span>
        <svg
          viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="square" aria-hidden="true"
        >
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="12 5 19 12 12 19" />
        </svg>
      </div>
    </a>
  );
}

function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 px-4 py-3 animate-pulse">
      <div className="w-8 h-8 rounded-full bg-line shrink-0" />
      <div className="flex-1 space-y-1.5">
        <div className="h-3 bg-line rounded w-24" />
        <div className="h-2.5 bg-line/60 rounded w-16" />
      </div>
      <div className="h-3 bg-line rounded w-14 shrink-0" />
      <div className="h-5 bg-line rounded w-16 shrink-0 hidden sm:block" />
      <div className="h-5 bg-line rounded w-14 shrink-0" />
    </div>
  );
}

function SpamRow({ row }: { row: TokenRow }) {
  const [revealed, setRevealed] = useState(false);
  const sym = row.result?.symbol ?? truncateAddress(row.mint);
  const liq = row.result?.marketData.liquidityUsd;
  const liqStr = liq !== null && liq !== undefined ? `$${liq.toFixed(0)}` : "no liq";

  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <div className="w-7 h-7 rounded-full bg-line shrink-0 flex items-center justify-center overflow-hidden">
        {row.result?.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.result.logoUrl} alt={sym} className="w-full h-full object-cover" />
        ) : (
          <span className="type-label text-ink-muted text-[9px]">{sym.slice(0, 2).toUpperCase()}</span>
        )}
      </div>
      <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-hidden">
        <span className="type-small font-medium text-ink-muted truncate shrink-0 max-w-[6rem]">{sym}</span>
        {!revealed ? (
          <button
            onClick={() => setRevealed(true)}
            className="type-label text-[10px] text-ink-muted/50 hover:text-ink-muted shrink-0 transition-colors"
          >
            show name
          </button>
        ) : (
          <span className="type-small text-ink-muted/60 truncate">{row.result?.name ?? "—"}</span>
        )}
      </div>
      <span className="type-label text-[10px] text-ink-muted shrink-0">{liqStr}</span>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function WalletPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>("input");
  const [inputValue, setInputValue] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [scanRows, setScanRows] = useState<TokenRow[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [pageError, setPageError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiDone, setAiDone] = useState(false);
  const [connectingWallet, setConnectingWallet] = useState<string | null>(null);
  const [detected, setDetected] = useState({ phantom: false, solflare: false, backpack: false });
  const [spamExpanded, setSpamExpanded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setDetected({
      phantom: !!getPhantomProvider(),
      solflare: !!getSolflareProvider(),
      backpack: !!getBackpackProvider(),
    });
    return () => { abortRef.current?.abort(); };
  }, []);

  // ── Portfolio stats (derived) ─────────────────────────────────────────────

  const stats = useMemo(() => {
    const done = scanRows.filter((r) => r.result !== null);
    const high = done.filter((r) => r.result!.score.label === "High");
    const sortedByRisk = [...done].sort(
      (a, b) => (b.result!.score.total ?? 0) - (a.result!.score.total ?? 0)
    );
    const highestRisk = sortedByRisk[0] ?? null;

    const highRiskValue = done
      .filter((r) => r.result!.score.label === "High" || isLowLiq(r.result!))
      .reduce((sum, r) => {
        const p = r.result!.marketData.priceUsd;
        return sum + (p !== null ? p * r.balance : 0);
      }, 0);

    return {
      total: scanRows.length,
      doneCount: done.length,
      verified: done.filter((r) => r.result!.verdict === "verified").length,
      copycat: done.filter((r) => r.result!.verdict === "copycat_detected" || r.result!.verdict === "possible_impersonator").length,
      unlisted: done.filter((r) => r.result!.verdict === "unlisted").length,
      conflicting: done.filter((r) => r.result!.verdict === "conflicting").length,
      riskyAuthorities: done.filter((r) =>
        r.result!.checks.some(
          (c) => (c.id === "mint_authority" || c.id === "freeze_authority") && c.status === "warning"
        )
      ).length,
      highRisk: high.length,
      caution: done.filter((r) => r.result!.score.label === "Caution").length,
      spamCount: done.filter((r) => {
        const liq = r.result!.marketData.liquidityUsd;
        return r.result!.verdict === "unlisted" && (liq === null || liq < 100);
      }).length,
      highestRisk,
      highRiskValue,
    };
  }, [scanRows]);

  // ── Token list display ────────────────────────────────────────────────────

  const { mainRows, spamRows, pendingRows } = useMemo(() => {
    const completed = scanRows
      .filter((r) => r.result !== null || r.failed)
      .sort((a, b) => usdValue(b) - usdValue(a));
    const pending = scanRows.filter((r) => r.result === null && !r.failed);
    return {
      mainRows: completed.filter((r) => !isSpam(r)),
      spamRows: completed.filter((r) => isSpam(r)),
      pendingRows: pending,
    };
  }, [scanRows]);

  // ── Trigger AI summary when all scans complete ────────────────────────────

  useEffect(() => {
    const allDone = scanRows.length > 0 && scanRows.every((r) => r.result !== null || r.failed);
    if (!allDone || aiDone || aiLoading || scanRows.length === 0) return;
    setPhase("done");
    setAiLoading(true);
    setAiDone(true);

    const payload = {
      totalScanned: stats.doneCount,
      verified: stats.verified,
      unlisted: stats.unlisted,
      copycat: stats.copycat,
      conflicting: stats.conflicting,
      riskyAuthorities: stats.riskyAuthorities,
      highRisk: stats.highRisk,
      caution: stats.caution,
      highestRiskName: stats.highestRisk?.result?.name ?? null,
      highestRiskLabel: stats.highestRisk?.result?.score.label ?? "Not enough data",
      highRiskValueUsd: stats.highRiskValue,
    };

    fetch("/api/wallet/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then((r) => r.json())
      .then((json: { summary: string }) => {
        if (json.summary && json.summary !== "AI summary unavailable.") {
          setAiSummary(json.summary);
        }
      })
      .catch(() => {})
      .finally(() => setAiLoading(false));
  }, [scanRows, stats, aiDone, aiLoading]);

  // ── Start scan ────────────────────────────────────────────────────────────

  const startScan = useCallback(async (addr: string) => {
    // Cancel any in-progress scan
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;

    setAddress(addr);
    setPhase("loading");
    setPageError(null);
    setScanRows([]);
    setSkippedCount(0);
    setAiSummary(null);
    setAiDone(false);

    try {
      const walletRes = await fetch(`/api/wallet?wallet=${encodeURIComponent(addr)}`, {
        signal: abort.signal,
      });
      const json = (await walletRes.json()) as
        | { success: true; tokens: { mint: string; balance: number }[]; skipped: number }
        | { success: false; error: string; redirect?: string };

      if (!json.success) {
        if (json.redirect) {
          router.push(json.redirect);
          return;
        }
        setPhase("error");
        setPageError(json.error);
        return;
      }

      const { tokens: walletTokens, skipped } = json;
      setSkippedCount(skipped);

      if (walletTokens.length === 0) {
        setPhase("done");
        return;
      }

      setScanRows(walletTokens.map(({ mint, balance }) => ({ mint, balance, result: null, failed: false })));
      setPhase("scanning");

      // Batch scan via SSE stream
      const batchRes = await fetch("/api/quickscan/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mints: walletTokens.map((t) => t.mint) }),
        signal: abort.signal,
      });

      if (!batchRes.ok) {
        const errJson = (await batchRes.json().catch(() => ({}))) as { error?: string };
        setPhase("error");
        setPageError(errJson.error ?? "Scan failed. Please try again.");
        return;
      }

      if (!batchRes.body) throw new Error("No response body");

      const reader = batchRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          // SSE events are separated by double newline
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const event of events) {
            if (!event.trim()) continue;
            const dataLine = event.split("\n").find((l) => l.startsWith("data: "));
            if (!dataLine) continue;

            let payload: { chunk?: QuickScanResult[]; done?: boolean; error?: string };
            try {
              payload = JSON.parse(dataLine.slice(6)) as typeof payload;
            } catch {
              continue;
            }

            if (payload.error) {
              setPhase("error");
              setPageError(payload.error);
              return;
            }
            if (Array.isArray(payload.chunk)) {
              const chunkMap = new Map(payload.chunk.map((r) => [r.mint, r]));
              setScanRows((prev) =>
                prev.map((row) => {
                  const r = chunkMap.get(row.mint);
                  return r ? { ...row, result: r } : row;
                })
              );
            }
            if (payload.done) return;
          }
        }
      } finally {
        reader.releaseLock();
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      setPhase("error");
      setPageError("Failed to load wallet. Please try again.");
    }
  }, [router]);

  // ── Wallet connect ────────────────────────────────────────────────────────

  const connectWallet = useCallback(async (type: "phantom" | "solflare" | "backpack") => {
    setConnectingWallet(type);
    try {
      let addr: string | null = null;

      if (type === "phantom") {
        const p = getPhantomProvider();
        if (!p) { window.open("https://phantom.app", "_blank"); return; }
        const result = await p.connect({ onlyIfTrusted: false });
        addr = result.publicKey.toString();
      } else if (type === "solflare") {
        const p = getSolflareProvider();
        if (!p) { window.open("https://solflare.com", "_blank"); return; }
        await p.connect();
        addr = p.publicKey?.toString() ?? null;
      } else {
        const p = getBackpackProvider();
        if (!p) { window.open("https://backpack.app", "_blank"); return; }
        const result = await p.connect();
        addr = result.publicKey.toString();
      }

      if (addr) await startScan(addr);
    } catch {
      // User rejected or wallet unavailable — stay on input phase
    } finally {
      setConnectingWallet(null);
    }
  }, [startScan]);

  // ── Handle address form submit ─────────────────────────────────────────────

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const val = inputValue.trim();
    if (!val) return;
    if (!isLikelyAddress(val)) {
      setInputError("That doesn't look like a valid Solana address.");
      return;
    }
    setInputError(null);
    await startScan(val);
  }, [inputValue, startScan]);

  const handleClear = useCallback(() => {
    abortRef.current?.abort();
    setPhase("input");
    setAddress(null);
    setScanRows([]);
    setSkippedCount(0);
    setPageError(null);
    setAiSummary(null);
    setAiDone(false);
    setInputValue("");
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <main className="min-h-screen bg-surface py-6 px-3 sm:py-8 sm:px-4">
      <div className="max-w-2xl mx-auto space-y-4">

        {/* Nav */}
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

        {/* Input phase */}
        {phase === "input" && (
          <>
            <div className="space-y-1">
              <h1 className="type-title text-ink">Wallet scan</h1>
              <p className="type-body text-ink-muted">
                Connect your Solana wallet or paste any address. Read-only — no transactions.
              </p>
            </div>

            <div className="bg-surface-raised border border-line rounded-[6px] p-6 space-y-6">
              {/* Wallet connect buttons */}
              <div>
                <div className="type-label text-ink-muted mb-3">Connect wallet</div>
                <div className="flex flex-wrap gap-2">
                  {(["phantom", "solflare", "backpack"] as const).map((w) => (
                    <WalletButton
                      key={w}
                      name={w.charAt(0).toUpperCase() + w.slice(1)}
                      color={w === "phantom" ? "#AB9FF2" : w === "solflare" ? "#FF922D" : "#33A36F"}
                      detected={detected[w]}
                      connecting={connectingWallet === w}
                      onClick={() => connectWallet(w)}
                    />
                  ))}
                </div>
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-line" />
                <span className="type-label text-ink-muted">or</span>
                <div className="flex-1 h-px bg-line" />
              </div>

              {/* Address input */}
              <form onSubmit={handleSubmit} className="space-y-2">
                <label className="type-label text-ink-muted block mb-2">Wallet address</label>
                <div className="flex gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => { setInputValue(e.target.value); setInputError(null); }}
                    placeholder="Paste Solana wallet address…"
                    spellCheck={false}
                    autoComplete="off"
                    className="flex-1 px-3 py-2.5 bg-surface border border-line rounded-[4px] type-address text-ink placeholder:text-ink-muted focus:outline-none focus:border-lime transition-colors text-sm"
                  />
                  <button
                    type="submit"
                    disabled={!inputValue.trim()}
                    className="px-4 py-2.5 bg-lime text-on-lime type-label rounded-[4px] hover:opacity-90 transition-opacity disabled:opacity-40 shrink-0"
                  >
                    Scan
                  </button>
                </div>
                {inputError && (
                  <p className="type-small text-danger">{inputError}</p>
                )}
              </form>
            </div>
          </>
        )}

        {/* Loading phase */}
        {phase === "loading" && (
          <div className="bg-surface-raised border border-line rounded-[6px] p-8 flex flex-col items-center gap-4">
            <div className="w-6 h-6 border-2 border-line border-t-lime rounded-full animate-spin" />
            <p className="type-body text-ink-muted">Loading token list…</p>
          </div>
        )}

        {/* Scanning / done phase */}
        {(phase === "scanning" || phase === "done") && (
          <>
            {/* Address header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="type-label text-ink-muted">Wallet</span>
                <span className="type-address text-ink text-xs bg-surface-raised border border-line px-2 py-1 rounded-[4px]">
                  {address ? truncateAddress(address) : ""}
                </span>
              </div>
              <button
                onClick={handleClear}
                className="type-small text-ink-muted hover:text-ink transition-colors"
              >
                Clear
              </button>
            </div>

            {/* Portfolio summary card */}
            <div className="bg-surface-raised border border-line rounded-[6px] p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="type-heading text-ink">Portfolio summary</h2>
                {phase === "scanning" && (
                  <div className="flex items-center gap-2 type-small text-ink-muted">
                    <div className="w-3.5 h-3.5 border-2 border-line border-t-lime rounded-full animate-spin" />
                    {stats.doneCount} / {stats.total}
                  </div>
                )}
              </div>

              {/* Counts grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
                <div>
                  <div className="type-label text-ink-muted mb-1">Total</div>
                  <div className="type-figure text-ink">{stats.total}</div>
                </div>
                <div>
                  <div className="type-label text-ink-muted mb-1">Verified</div>
                  <div className="type-figure text-lime-text">{stats.verified}</div>
                </div>
                <div>
                  <div className="type-label text-ink-muted mb-1">Unlisted</div>
                  <div className="type-figure text-unlisted">{stats.unlisted}</div>
                </div>
                <div>
                  <div className="type-label text-ink-muted mb-1">Copycat</div>
                  <div className="type-figure text-danger">{stats.copycat}</div>
                </div>
              </div>

              {/* Key findings */}
              <div className="space-y-2">
                {stats.spamCount > 0 && (
                  <div className="type-small text-ink-muted">
                    {stats.spamCount} likely spam airdrop{stats.spamCount !== 1 ? "s" : ""} — hidden below
                  </div>
                )}
                {stats.riskyAuthorities > 0 && (
                  <div className="flex items-start gap-2 type-small text-caution">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className="shrink-0 mt-0.5" aria-hidden="true">
                      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                    {stats.riskyAuthorities} token{stats.riskyAuthorities !== 1 ? "s" : ""} with active mint or freeze authority
                  </div>
                )}
                {stats.highestRisk?.result && (
                  <div className="type-small text-ink-muted">
                    Highest risk:{" "}
                    <span className="font-medium text-ink">
                      {stats.highestRisk.result.name ?? stats.highestRisk.result.symbol ?? truncateAddress(stats.highestRisk.mint)}
                    </span>
                    {" — "}
                    <span className={labelColorClass(stats.highestRisk.result.score.label)}>
                      {stats.highestRisk.result.score.label}
                    </span>
                  </div>
                )}
                {stats.highRiskValue > 0 && (
                  <div className="type-small text-ink-muted">
                    <span className="text-danger font-medium">{formatUsd(stats.highRiskValue)}</span>
                    {" "}in high-risk or low-liquidity holdings
                  </div>
                )}
              </div>

              {/* AI summary */}
              {(aiLoading || aiSummary) && (
                <div className="mt-5 pt-5 border-t border-line">
                  {aiLoading && (
                    <div className="space-y-1.5 animate-pulse">
                      <div className="h-3 bg-line rounded w-full" />
                      <div className="h-3 bg-line rounded w-4/5" />
                    </div>
                  )}
                  {aiSummary && !aiLoading && (
                    <p className="type-small text-ink-muted leading-relaxed">{aiSummary}</p>
                  )}
                </div>
              )}
            </div>

            {/* Skipped note */}
            {skippedCount > 0 && (
              <p className="type-small text-ink-muted px-1">
                Showing top 30 tokens by balance. {skippedCount} additional token{skippedCount !== 1 ? "s" : ""} not shown.
              </p>
            )}

            {/* Token list */}
            {scanRows.length === 0 && phase === "done" ? (
              <div className="bg-surface-raised border border-line rounded-[6px] p-8 text-center">
                <p className="type-body text-ink-muted">This wallet holds no fungible tokens.</p>
              </div>
            ) : (mainRows.length > 0 || pendingRows.length > 0) ? (
              <div className="bg-surface-raised border border-line rounded-[6px] divide-y divide-line overflow-hidden">
                {mainRows.map((row) =>
                  row.failed ? (
                    <div key={row.mint} className="flex items-center gap-3 px-4 py-3">
                      <div className="w-8 h-8 rounded-full bg-line shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="type-address text-ink-muted text-xs truncate">{truncateAddress(row.mint)}</div>
                      </div>
                      <span className="type-small text-ink-muted">Scan failed</span>
                    </div>
                  ) : (
                    <TokenRowItem key={row.mint} row={row} />
                  )
                )}
                {pendingRows.map((row) => (
                  <SkeletonRow key={row.mint} />
                ))}
              </div>
            ) : null}

            {/* Spam / dust section */}
            {spamRows.length > 0 && (
              <div className="bg-surface-raised border border-line rounded-[6px] overflow-hidden">
                <button
                  onClick={() => setSpamExpanded((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 type-small text-ink-muted hover:text-ink transition-colors"
                >
                  <span>Likely spam or dust ({spamRows.length} token{spamRows.length !== 1 ? "s" : ""})</span>
                  <svg
                    viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="square"
                    className={`transition-transform duration-150 ${spamExpanded ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                {spamExpanded && (
                  <div className="divide-y divide-line border-t border-line">
                    {spamRows.map((row) => <SpamRow key={row.mint} row={row} />)}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Error phase */}
        {phase === "error" && (
          <div className="bg-surface-raised border border-line rounded-[6px] p-6 space-y-4">
            <div className="flex items-start gap-2 text-danger">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className="shrink-0 mt-0.5" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
              <p className="type-body">{pageError ?? "Something went wrong."}</p>
            </div>
            <button
              onClick={handleClear}
              className="type-small text-lime-text hover:opacity-80 transition-opacity"
            >
              Try a different address
            </button>
          </div>
        )}

      </div>
    </main>
  );
}
