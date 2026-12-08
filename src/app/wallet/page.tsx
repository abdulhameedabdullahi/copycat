"use client";

export default function WalletPage() {
  return (
    <main className="min-h-screen bg-surface flex flex-col items-center justify-center px-6 py-16">
      <div className="max-w-2xl w-full space-y-8">

        {/* Nav */}
        <a href="/" className="inline-flex items-center gap-1.5 type-small text-ink-muted hover:text-ink transition-colors">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          Back
        </a>

        <div className="space-y-2">
          <h1 className="type-title text-ink">Wallet scan</h1>
          <p className="type-body text-ink-muted">
            Connect your Solana wallet to scan every token you hold, sorted riskiest first.
          </p>
        </div>

        {/* Coming soon card */}
        <div className="bg-surface-raised border border-line rounded-[6px] p-8 flex flex-col items-center gap-4 text-center">
          <div className="text-ink-muted">
            <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
              <rect x="2" y="7" width="20" height="14" rx="2" />
              <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
              <circle cx="12" cy="14" r="2" />
            </svg>
          </div>
          <div>
            <div className="type-body font-semibold text-ink mb-1">Wallet adapter coming soon</div>
            <div className="type-small text-ink-muted">
              Integration arriving 13 Dec (P1 feature).
            </div>
          </div>
        </div>

      </div>
    </main>
  );
}
