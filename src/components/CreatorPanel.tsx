"use client";

import { useState } from "react";
import type { CreatorInvestigation } from "@/types";

interface Props {
  mint: string;
}

type LoadState = "idle" | "loading" | "done" | "error";

function fmt(addr: string) {
  return `${addr.slice(0, 8)}…${addr.slice(-4)}`;
}

function solscanWallet(addr: string) {
  return `https://solscan.io/account/${addr}`;
}

function solscanToken(addr: string) {
  return `https://solscan.io/token/${addr}`;
}

function WarnBadge({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 bg-caution-soft rounded-[4px] px-3 py-2">
      <svg viewBox="0 0 24 24" width="14" height="14" className="text-caution shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
      <span className="type-small text-caution leading-relaxed">{text}</span>
    </div>
  );
}

function Step({ label, done, active }: { label: string; done: boolean; active: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${done ? "bg-lime-soft text-lime" : active ? "bg-surface-raised border border-line" : "bg-surface-raised border border-line opacity-40"}`}>
        {done ? (
          <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : active ? (
          <span className="w-2 h-2 rounded-full bg-lime-text animate-pulse" />
        ) : null}
      </span>
      <span className={`type-small ${done ? "text-ink" : active ? "text-ink" : "text-ink-muted"}`}>{label}</span>
    </div>
  );
}

export function CreatorPanel({ mint }: Props) {
  const [state, setState] = useState<LoadState>("idle");
  const [result, setResult] = useState<CreatorInvestigation | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  async function investigate() {
    if (state === "loading") return;
    setState("loading");
    setOpen(true);
    try {
      const res = await fetch(`/api/scan/creator?mint=${mint}`);
      const json = await res.json() as { success: boolean; data?: CreatorInvestigation; error?: string };
      if (!res.ok || !json.success) {
        setErrMsg(json.error ?? "Investigation failed");
        setState("error");
        return;
      }
      setResult(json.data!);
      setState("done");
    } catch {
      setErrMsg("Network error — please try again");
      setState("error");
    }
  }

  const isLoading = state === "loading";
  const isDone = state === "done";
  const isError = state === "error";
  const r = result;

  return (
    <div className="bg-surface-raised border border-line rounded-[6px] overflow-hidden">
      {/* Header / trigger */}
      <button
        onClick={open && isDone ? () => setOpen((v) => !v) : investigate}
        disabled={isLoading}
        className="w-full flex items-center justify-between p-5 text-left hover:bg-surface-hover transition-colors"
        aria-expanded={open}
      >
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 24 24" width="16" height="16" className="text-ink-muted shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <span className="type-label text-ink">Investigate creator</span>
          {isDone && r?.status === "partial" && (
            <span className="type-small text-ink-muted">(partial results)</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isLoading && (
            <svg className="animate-spin text-ink-muted" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
              <path d="M22 12a10 10 0 00-10-10" />
            </svg>
          )}
          {isDone && (
            <svg viewBox="0 0 24 24" width="14" height="14" className={`text-ink-muted transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          )}
        </div>
      </button>

      {/* Expandable body */}
      {open && (
        <div className="border-t border-line p-5 space-y-4">
          {/* Loading state: mini timeline */}
          {isLoading && (
            <div className="space-y-2.5">
              <Step label="Finding creator" done={false} active={true} />
              <Step label="Tracing funding source" done={false} active={false} />
              <Step label="Checking past launches" done={false} active={false} />
              <Step label="Checking creator holdings" done={false} active={false} />
              <p className="type-small text-ink-muted pt-1">This may take up to 30 seconds…</p>
            </div>
          )}

          {/* Error state */}
          {isError && (
            <div className="space-y-3">
              <p className="type-small text-danger">{errMsg}</p>
              <button onClick={investigate} className="type-label text-ink-muted underline underline-offset-2">
                Retry
              </button>
            </div>
          )}

          {/* Results */}
          {isDone && r && (
            <div className="space-y-5">
              {/* Disclaimer */}
              <p className="type-small text-ink-muted italic">Investigative leads, not proof of wrongdoing.</p>

              {/* Too-old banner */}
              {r.status === "too_old" && (
                <p className="type-small text-ink-muted">{r.tooOldReason}</p>
              )}

              {/* Completed timeline */}
              {r.status !== "too_old" && (
                <div className="space-y-2">
                  <Step label={r.creator ? `Creator: ${fmt(r.creator.address)}` : "Creator: not found"} done={!!r.creator} active={false} />
                  <Step label={r.funder ? `Funder: ${fmt(r.funder.address)}` : "Funder: not identified"} done={!!r.funder} active={false} />
                  <Step label={r.pastLaunches ? `Past launches: ${r.pastLaunches.totalFound} found${r.pastLaunches.capReached ? " (capped)" : ""}` : "Past launches: not checked"} done={!!r.pastLaunches} active={false} />
                  <Step label={r.creator?.holdingPct != null ? `Creator holdings: ${r.creator.holdingPct}%` : "Creator holdings: none detected"} done={true} active={false} />
                </div>
              )}

              {/* Warnings */}
              {r.warnings.length > 0 && (
                <div className="space-y-2">
                  {r.warnings.map((w, i) => <WarnBadge key={i} text={w} />)}
                </div>
              )}

              {/* Creator */}
              {r.creator && (
                <div className="space-y-2">
                  <div className="type-label text-ink-muted">Creator wallet</div>
                  <div className="flex flex-wrap gap-x-6 gap-y-1.5">
                    <div>
                      <div className="type-small text-ink-muted mb-0.5">Address</div>
                      <a href={solscanWallet(r.creator.address)} target="_blank" rel="noopener noreferrer" className="type-address text-ink hover:text-lime transition-colors font-mono text-xs">
                        {r.creator.address}
                      </a>
                    </div>
                    {(r.creator.walletAgeHoursAtLaunch != null || r.creator.walletAgeDays != null) && (
                      <div>
                        <div className="type-small text-ink-muted mb-0.5">Wallet age</div>
                        <div className="type-small text-ink">
                          {r.creator.walletAgeHoursAtLaunch != null ? (
                            <>
                              {r.creator.walletAgeHoursAtLaunch < 1
                                ? `${Math.round(r.creator.walletAgeHoursAtLaunch * 60)} min`
                                : `${r.creator.walletAgeHoursAtLaunch.toFixed(1)} h`}
                              {" old when it launched this token"}
                              {r.creator.walletAgeDays != null && (
                                <span className="text-ink-muted">
                                  {` (${r.creator.walletAgeDays} day${r.creator.walletAgeDays !== 1 ? "s" : ""} old today)`}
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              {`${r.creator.walletAgeDays} day${r.creator.walletAgeDays !== 1 ? "s" : ""} old today`}
                              <span className="text-ink-muted"> (age at launch unknown)</span>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="type-small text-ink-muted mb-0.5">Mint authority</div>
                      <div className="type-small text-ink">{r.creator.isCurrentMintAuthority ? "Still has it" : "No longer holds it"}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Funder */}
              {r.funder && (
                <div className="space-y-2">
                  <div className="type-label text-ink-muted">Funding source</div>
                  <div className="flex flex-wrap gap-x-6 gap-y-1.5">
                    <div>
                      <div className="type-small text-ink-muted mb-0.5">Funder</div>
                      <a href={solscanWallet(r.funder.address)} target="_blank" rel="noopener noreferrer" className="type-address text-ink hover:text-lime transition-colors font-mono text-xs">
                        {r.funder.address}
                      </a>
                    </div>
                    <div>
                      <div className="type-small text-ink-muted mb-0.5">Amount</div>
                      <div className="type-small text-ink">{r.funder.amountSol} SOL</div>
                    </div>
                    <div>
                      <div className="type-small text-ink-muted mb-0.5">Date</div>
                      <div className="type-small text-ink">{new Date(r.funder.date).toLocaleDateString()}</div>
                    </div>
                    {r.funder.hoursFromFundToLaunch != null && (
                      <div>
                        <div className="type-small text-ink-muted mb-0.5">Fund → launch</div>
                        <div className="type-small text-ink">
                          {r.funder.hoursFromFundToLaunch < 1
                            ? `${Math.round(r.funder.hoursFromFundToLaunch * 60)} min`
                            : `${r.funder.hoursFromFundToLaunch.toFixed(1)} h`}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Past launches */}
              {r.pastLaunches && r.pastLaunches.totalFound > 0 && (
                <div className="space-y-2">
                  <div className="type-label text-ink-muted">
                    Past token launches ({r.pastLaunches.totalFound} found{r.pastLaunches.capReached ? ", capped" : ""})
                  </div>
                  <div className="space-y-1.5">
                    {r.pastLaunches.mints.slice(0, 10).map((m) => (
                      <div key={m.mint} className="flex items-center justify-between gap-4">
                        <a href={solscanToken(m.mint)} target="_blank" rel="noopener noreferrer" className="type-address text-ink-muted hover:text-ink transition-colors font-mono text-xs truncate max-w-[260px]">
                          {m.symbol ? `${m.symbol} · ` : ""}{m.mint.slice(0, 12)}…
                        </a>
                        <span className="type-small text-ink-muted shrink-0">
                          {m.liquidityUsd != null
                            ? m.liquidityUsd < 1000
                              ? `$${Math.round(m.liquidityUsd)} liq`
                              : `$${(m.liquidityUsd / 1000).toFixed(1)}k liq`
                            : "no data"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {r.pastLaunches && r.pastLaunches.totalFound === 0 && (
                <p className="type-small text-ink-muted">No previous token launches found in last 200 transactions.</p>
              )}

              {/* AI summary */}
              {r.aiSummary && r.aiSummary !== "AI summary unavailable." && (
                <div className="pt-1 border-t border-line space-y-1.5">
                  <div className="type-label text-ink-muted">AI summary</div>
                  <p className="type-small text-ink leading-relaxed">{r.aiSummary}</p>
                </div>
              )}

              {/* Metadata */}
              <div className="pt-1 border-t border-line flex flex-wrap gap-x-4 gap-y-1">
                <span className="type-small text-ink-muted">{r.callsUsed} RPC calls</span>
                <span className="type-small text-ink-muted">{new Date(r.investigatedAt).toLocaleString()}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
