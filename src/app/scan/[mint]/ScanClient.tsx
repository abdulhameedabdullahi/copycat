"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { VerdictBadge } from "@/components/VerdictBadge";
import { RiskScoreGauge } from "@/components/RiskScoreGauge";
import { SecurityCheckRow } from "@/components/SecurityCheckRow";
import { AiSummary } from "@/components/AiSummary";
import { TokenExtensionsPanel } from "@/components/TokenExtensionsPanel";
import { formatUsd } from "@/lib/format";
import type { TokenScanResult, StepId, StepStatus, ScanProgressEvent, RiskLabel } from "@/types";

const MarketSection = dynamic(
  () => import("@/components/MarketSection").then((m) => m.MarketSection),
  { loading: () => <div className="bg-surface-raised border border-line rounded-[6px] p-6 h-32 animate-pulse" /> }
);

const CreatorPanel = dynamic(
  () => import("@/components/CreatorPanel").then((m) => m.CreatorPanel),
  { ssr: false }
);

// ── Risk label badge ──────────────────────────────────────────────────────────

function RiskLabelBadge({ label }: { label: RiskLabel }) {
  const cfg: Record<RiskLabel, string> = {
    High: "bg-danger-soft text-danger border border-danger/20",
    Caution: "bg-caution-soft text-caution border border-caution/20",
    Low: "bg-lime-soft text-lime-text border border-lime/20",
    "Not enough data": "bg-surface text-ink-muted border border-line",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-[2px] type-label text-[11px] ${cfg[label]}`}>
      {label} risk
    </span>
  );
}

// ── Constants ──────────────────────────────────────────────────────────────────

const STEP_LABELS: Record<StepId, string> = {
  identity:    "Checking CoinGecko identity",
  mint_account: "Reading mint account on Solana",
  extensions:  "Inspecting token extensions",
  metadata:    "Checking metadata",
  pools:       "Analysing pools and liquidity",
  holders:     "Analysing holders",
  trades:      "Analysing recent trades",
  scoring:     "Calculating risk",
  explanation: "Writing explanation",
};
const STEP_ORDER: StepId[] = [
  "identity", "mint_account", "extensions", "metadata",
  "pools", "holders", "trades", "scoring", "explanation",
];

const MARKET_CHECK_IDS = new Set([
  "liquidity", "pool_age", "liquidity_concentration",
  "price_dispersion", "buy_sell_ratio", "trading_concentration",
]);

// ── Small helpers ──────────────────────────────────────────────────────────────

function truncateMint(mint: string) {
  return mint.length <= 12 ? mint : `${mint.slice(0, 6)}…${mint.slice(-4)}`;
}

// ── Step icon ─────────────────────────────────────────────────────────────────

function StepIcon({ status }: { status: StepStatus }) {
  if (status === "done") {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="square" className="text-lime shrink-0">
        <polyline points="13 4 6 11 3 8" />
      </svg>
    );
  }
  if (status === "failed") {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="square" className="text-danger shrink-0">
        <line x1="12" y1="4" x2="4" y2="12" />
        <line x1="4" y1="4" x2="12" y2="12" />
      </svg>
    );
  }
  if (status === "skipped") {
    return (
      <span className="inline-block w-[14px] text-center text-ink-muted text-xs leading-none shrink-0">–</span>
    );
  }
  // running / pending — spinner
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="square"
      className="text-ink-muted shrink-0 animate-spin" style={{ animationDuration: "1s" }}>
      <circle cx="8" cy="8" r="6" strokeDasharray="28" strokeDashoffset="10" />
    </svg>
  );
}

// ── Share panel ───────────────────────────────────────────────────────────────

const SEVERITY_ORDER: Record<string, number> = { fail: 0, warning: 1, info: 2, unavailable: 3, pass: 4 };

function canonicalUrl(mint: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_URL ??
    (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/scan/${mint}`;
}

function buildShareText(scan: TokenScanResult): string {
  const verdictLabel: Record<string, string> = {
    verified: "Verified ✓",
    copycat_detected: "Copycat detected ⚠",
    possible_impersonator: "Possible copycat ⚠",
    unlisted: "Unlisted",
    conflicting: "Caution",
  };
  const sym = scan.symbol ? `$${scan.symbol.toUpperCase()}` : scan.name ?? scan.mint.slice(0, 8);
  const name = scan.name ?? "Unknown token";
  const verdict = verdictLabel[scan.verdict] ?? scan.verdict;
  const risk = scan.score.label;
  const scoreVal = Math.round(scan.score.total);
  const overrideNote = scan.score.labelOverrideReason
    ? ` · Raised to ${risk}: ${scan.score.labelOverrideReason}`
    : "";
  const url = canonicalUrl(scan.mint);

  const sortedChecks = [...scan.checks]
    .filter((c) => !MARKET_CHECK_IDS.has(c.id))
    .sort((a, b) => (SEVERITY_ORDER[a.status] ?? 5) - (SEVERITY_ORDER[b.status] ?? 5));

  const nonPass = sortedChecks.filter((c) => c.status !== "pass");
  const topChecks = nonPass.length >= 3 ? nonPass.slice(0, 3) : sortedChecks.slice(0, 3);

  const topFindings = topChecks
    .map((c) => {
      const icon = c.status === "pass" ? "✓" : c.status === "warning" ? "⚠" : c.status === "fail" ? "✗" : "–";
      return `${icon} ${c.label}${c.rawValue ? `: ${c.rawValue}` : ""}`;
    })
    .join("\n");

  const header =
    scan.verdict === "copycat_detected"
      ? `⚠️ Copycat alert: this "${sym}" is NOT the real ${scan.listedCoin?.name ?? name}`
      : scan.verdict === "possible_impersonator"
      ? `⚠️ Possible copycat: this "${sym}" may be using the ${scan.listedCoin?.name ?? name} brand`
      : `Copycat scan: ${sym} (${name})`;

  return [
    header,
    `Mint: ${scan.mint}`,
    "",
    `Identity: ${verdict}`,
    `Risk: ${risk} · ${scoreVal}/100${overrideNote}`,
    ...(topFindings ? ["", "Top findings:", topFindings] : []),
    "",
    url,
  ].join("\n");
}

function buildXText(scan: TokenScanResult): string {
  const sym = scan.symbol ? `$${scan.symbol.toUpperCase()}` : scan.name ?? "this token";
  const url = canonicalUrl(scan.mint);
  if (scan.verdict === "copycat_detected") {
    return `⚠️ Copycat detected: this "${sym}" is NOT the real ${scan.listedCoin?.name ?? sym} token. Check any Solana token before you buy: ${url}`;
  }
  if (scan.verdict === "possible_impersonator") {
    return `⚠️ Possible copycat: this "${sym}" may be using the ${scan.listedCoin?.name ?? sym} brand. Check any Solana token before you buy: ${url}`;
  }
  return `Copycat checked ${sym}: ${scan.verdict === "verified" ? "Verified" : scan.score.label} · ${scan.score.label} risk. Check any Solana token before you buy: ${url}`;
}

function SharePanel({ scan }: { scan: TokenScanResult }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"link" | "text" | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function copyLink() {
    navigator.clipboard.writeText(canonicalUrl(scan.mint)).catch(() => {});
    setCopied("link");
    setTimeout(() => setCopied(null), 2000);
  }

  function copyText() {
    navigator.clipboard.writeText(buildShareText(scan)).catch(() => {});
    setCopied("text");
    setTimeout(() => setCopied(null), 2000);
  }

  function shareX() {
    window.open(
      `https://x.com/intent/tweet?text=${encodeURIComponent(buildXText(scan))}`,
      "_blank", "noopener,noreferrer"
    );
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Share this scan"
        aria-expanded={open}
        aria-haspopup="true"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 type-small text-ink-muted hover:text-ink border border-line rounded-[4px] transition-colors"
      >
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
          <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>
        Share
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-52 bg-surface-raised border border-line rounded-[6px] shadow-lg z-10 overflow-hidden">
          <button
            onClick={copyLink}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 type-small text-ink hover:bg-line transition-colors text-left"
          >
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className="shrink-0 text-ink-muted">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
            {copied === "link" ? "Copied!" : "Copy link"}
          </button>
          <div className="border-t border-line" />
          <button
            onClick={shareX}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 type-small text-ink hover:bg-line transition-colors text-left"
          >
            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" className="shrink-0 text-ink-muted">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.747l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.911-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
            Share on X
          </button>
          <div className="border-t border-line" />
          <button
            onClick={copyText}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 type-small text-ink hover:bg-line transition-colors text-left"
          >
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className="shrink-0 text-ink-muted">
              <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
            {copied === "text" ? "Copied!" : "Copy as text"}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

type StepState = { id: StepId; status: StepStatus };

export function ScanClient({ mint }: { mint: string }) {
  const [steps, setSteps] = useState<StepState[]>(
    STEP_ORDER.map((id) => ({ id, status: "running" as StepStatus }))
  );
  const [scan, setScan] = useState<TokenScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const noCache = new URLSearchParams(window.location.search).get("refresh") === "1";
    const url = `/api/scan/stream?mint=${encodeURIComponent(mint)}${noCache ? "&refresh=1" : ""}`;
    const es = new EventSource(url);
    esRef.current = es;

    es.onmessage = (e: MessageEvent) => {
      const event = JSON.parse(e.data as string) as ScanProgressEvent;
      if (event.type === "step") {
        setSteps((prev) =>
          prev.map((s) => (s.id === event.id ? { ...s, status: event.status } : s))
        );
      } else if (event.type === "done") {
        setScan(event.result);
        es.close();
      } else if (event.type === "error") {
        setError(event.message);
        es.close();
      }
    };

    es.onerror = () => {
      if (!scan) setError("Could not connect to the scan service. Please try again.");
      es.close();
    };

    return () => {
      es.close();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mint]);

  const doneCount = steps.filter((s) => s.status === "done").length;
  const unavailableCount = steps.filter((s) => s.status === "failed" || s.status === "skipped").length;
  const allFinished = doneCount + unavailableCount === steps.length;

  // ── Error state ──────────────────────────────────────────────────────────
  if (error) {
    return (
      <main className="min-h-screen bg-surface py-6 px-3 sm:py-8 sm:px-4">
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex items-center justify-between py-1">
            <a href="/" className="inline-flex items-center gap-1.5 type-small text-ink-muted hover:text-ink transition-colors">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
              </svg>
              New scan
            </a>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/copycat-lockup-on-dark.svg" alt="Copycat" height="24" style={{ height: 24, width: "auto" }} />
          </div>
          <div role="alert" className="bg-surface-raised border border-line rounded-[6px] p-8 text-center space-y-3">
            <p className="type-heading text-ink">Scan failed</p>
            <p className="type-body text-ink-muted">{error}</p>
            <a href={`/scan/${mint}`} className="inline-block mt-2 type-small text-lime hover:underline">Try again</a>
          </div>
        </div>
      </main>
    );
  }

  // ── Loading / timeline state ──────────────────────────────────────────────
  if (!scan) {
    return (
      <main className="min-h-screen bg-surface py-6 px-3 sm:py-8 sm:px-4">
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex items-center justify-between py-1">
            <a href="/" className="inline-flex items-center gap-1.5 type-small text-ink-muted hover:text-ink transition-colors">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
              </svg>
              New scan
            </a>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/copycat-lockup-on-dark.svg" alt="Copycat" height="24" style={{ height: 24, width: "auto" }} />
          </div>

          <div className="bg-surface-raised border border-line rounded-[6px] p-6">
            <h2 className="type-heading text-ink mb-4">Investigation timeline</h2>
            <div role="status" aria-live="polite" aria-label="Scan progress" className="space-y-3">
              {steps.map((step) => (
                <div key={step.id} className="flex items-center gap-3">
                  <StepIcon status={step.status} />
                  <span className={`type-body ${step.status === "done" ? "text-ink" : step.status === "failed" ? "text-danger" : "text-ink-muted"}`}>
                    {STEP_LABELS[step.id]}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <p aria-live="polite" className="type-small text-ink-muted text-center">
            {truncateMint(mint)} · Scanning…
          </p>
        </div>
      </main>
    );
  }

  // ── Done state: full report ───────────────────────────────────────────────
  const secChecks = scan.checks.filter((c) => !MARKET_CHECK_IDS.has(c.id));
  const needsAttention = secChecks.filter(
    (c) => c.status === "warning" || c.status === "fail" || c.status === "unavailable"
  );
  const passes = secChecks.filter((c) => c.status === "pass" || c.status === "info");

  return (
    <main className="min-h-screen bg-surface py-6 px-3 sm:py-8 sm:px-4">
      <div className="max-w-2xl mx-auto space-y-4">

        {/* Nav row */}
        <div className="flex items-center justify-between py-1">
          <a href="/" className="inline-flex items-center gap-1.5 type-small text-ink-muted hover:text-ink transition-colors">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
              <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
            </svg>
            New scan
          </a>
          <div className="flex items-center gap-3">
            <SharePanel scan={scan} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/copycat-lockup-on-dark.svg" alt="Copycat" height="24" style={{ height: 24, width: "auto" }} />
          </div>
        </div>

        {/* Investigation timeline — collapsed summary */}
        {allFinished && (
          <div className="bg-surface-raised border border-line rounded-[6px] overflow-hidden">
            <button
              onClick={() => setTimelineExpanded((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2.5 type-small text-ink-muted hover:text-ink transition-colors"
            >
              <span>
                {steps.length} checks · {doneCount} completed
                {unavailableCount > 0 ? ` · ${unavailableCount} unavailable` : ""}
              </span>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="square"
                className={`transition-transform duration-150 ${timelineExpanded ? "rotate-180" : ""}`}
                aria-hidden="true">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            {timelineExpanded && (
              <div className="border-t border-line px-4 pb-4 pt-3 space-y-2">
                {steps.map((step) => (
                  <div key={step.id} className="flex items-center gap-3">
                    <StepIcon status={step.status} />
                    <span className={`type-small ${step.status === "done" ? "text-ink" : step.status === "failed" ? "text-danger" : "text-ink-muted"}`}>
                      {STEP_LABELS[step.id]}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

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
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <VerdictBadge verdict={scan.verdict} />
                <RiskLabelBadge label={scan.score.label} />
              </div>
              <div className="flex flex-wrap items-baseline gap-2 mb-1">
                <h1 className="type-title text-ink">{scan.name ?? "Unknown token"}</h1>
                {scan.symbol && <span className="type-label text-ink-muted">{scan.symbol}</span>}
              </div>
              <p className="type-address text-ink-muted break-all" title={scan.mint}>{scan.mint}</p>
            </div>
          </div>

          <p className="type-body text-ink-muted mt-4 leading-relaxed">{scan.verdictDetails}</p>

          {/* Official token reference */}
          {scan.listedCoin && scan.verdict !== "verified" && (
            <div className="mt-4 p-3 bg-caution-soft rounded-[2px] flex items-start gap-2">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className="text-caution shrink-0 mt-0.5" aria-hidden="true">
                <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <p className="type-small text-caution">
                <span className="font-semibold">Official token:</span>{" "}
                {scan.listedCoin.name} ({scan.listedCoin.symbol}){" "}
                {scan.listedCoin.officialMint ? (
                  <>
                    — mint{" "}
                    <a
                      href={`/scan/${scan.listedCoin.officialMint}`}
                      className="underline hover:no-underline"
                    >
                      {truncateMint(scan.listedCoin.officialMint)}
                    </a>
                  </>
                ) : (
                  <>
                    — id: <span className="type-address">{scan.listedCoin.id}</span>
                  </>
                )}
              </p>
            </div>
          )}

          {/* Market data */}
          <div className="mt-5 pt-5 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Price",     value: scan.marketData.priceUsd      ? formatUsd(scan.marketData.priceUsd)      : null },
              { label: "Liquidity", value: scan.marketData.liquidityUsd  ? formatUsd(scan.marketData.liquidityUsd)  : null },
              { label: "24h volume",value: scan.marketData.volume24h     ? formatUsd(scan.marketData.volume24h)     : null },
              { label: "Pool age",  value: scan.marketData.poolAge },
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
        {scan.extensions.length > 0 && <TokenExtensionsPanel extensions={scan.extensions} />}

        {/* Market section */}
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
                  <span className="type-label text-ink-muted shrink-0">{scan.holderOwners.largestOwner.percentage.toFixed(1)}%</span>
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
                      {o.label && <div className="type-small text-ink-muted mt-0.5">{o.label}</div>}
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

        {/* Creator investigation (on-demand) */}
        <CreatorPanel mint={scan.mint} />

        {/* Report footer */}
        <div className="bg-surface-raised border border-line rounded-[6px] p-5 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2">
            <div>
              <div className="type-label text-ink-muted mb-0.5">Scanned</div>
              <div className="type-small text-ink">{new Date(scan.scannedAt).toLocaleString()}</div>
            </div>
            <div>
              <div className="type-label text-ink-muted mb-0.5">Scoring version</div>
              <div className="type-small text-ink">{scan.score.scoringVersion}</div>
            </div>
            <div>
              <div className="type-label text-ink-muted mb-0.5">Evidence coverage</div>
              <div className="type-small text-ink">{scan.score.coverage}%</div>
            </div>
          </div>
          <div className="pt-2 border-t border-line">
            <div className="type-label text-ink-muted mb-0.5">Data sources</div>
            <div className="type-small text-ink-muted">CoinGecko API · Solana RPC · Gemini (explanations)</div>
          </div>
          <p className="type-small text-ink-muted pt-1">
            Risk indicators, not proof of fraud.
          </p>
        </div>

      </div>
    </main>
  );
}
