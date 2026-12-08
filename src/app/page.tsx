import { SearchBox } from "@/components/SearchBox";

const EXAMPLE_ADDRESSES = [
  { label: "BONK (official)", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { label: "USDC (official)", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
];

const FEATURES = [
  {
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 3" />
      </svg>
    ),
    title: "Identity check",
    body: "Mint address vs. CoinGecko listings — not just name or ticker.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <path d="M12 3L4 7v5c0 4.4 3.4 8.5 8 9.5 4.6-1 8-5.1 8-9.5V7l-8-4z" />
      </svg>
    ),
    title: "Security checks",
    body: "Mint authority, freeze authority, liquidity, holders, pool age.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
    title: "Plain English",
    body: "Every warning explained in plain English, grounded in real data.",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-surface flex flex-col items-center justify-center px-6 py-12">
      <div className="max-w-2xl w-full flex flex-col items-center gap-8">

        {/* Lockup */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/copycat-lockup-on-dark.svg"
          alt="Copycat"
          height="40"
          style={{ height: 40, width: "auto" }}
        />

        {/* Headline */}
        <div className="text-center space-y-3">
          <h1 className="type-display text-ink">
            Real token or copycat?
          </h1>
          <p className="type-body text-ink-muted max-w-md mx-auto">
            Paste any Solana mint address. Copycat checks it against CoinGecko&apos;s
            listings, runs onchain security checks, and explains every risk in plain English.
          </p>
        </div>

        {/* Search */}
        <div className="w-full">
          <SearchBox />
        </div>

        {/* Example chips */}
        <div className="flex flex-col items-center gap-3">
          <span className="type-label text-ink-muted">Try an example</span>
          <div className="flex flex-wrap gap-2 justify-center">
            {EXAMPLE_ADDRESSES.map((ex) => (
              <a
                key={ex.mint}
                href={`/scan/${ex.mint}`}
                className="type-address text-ink-muted bg-surface-raised border border-line rounded-[2px] px-3 py-1.5 hover:text-ink hover:border-ink-muted transition-colors"
              >
                {ex.label}
              </a>
            ))}
          </div>
        </div>

        {/* Feature cards */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="bg-surface-raised border border-line rounded-[6px] p-6 flex flex-col gap-3"
            >
              <div className="text-lime-text">{f.icon}</div>
              <div>
                <div className="type-body font-semibold text-ink mb-1">{f.title}</div>
                <div className="type-small text-ink-muted">{f.body}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer note */}
        <p className="type-small text-ink-muted text-center">
          Data from CoinGecko and Solana RPC. Reports risk indicators, not proof of fraud.
        </p>
      </div>
    </main>
  );
}
