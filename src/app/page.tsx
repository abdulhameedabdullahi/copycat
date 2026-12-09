import { SearchBox } from "@/components/SearchBox";

const EXAMPLES = [
  { label: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", tag: "Verified" },
  { label: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", tag: "Verified" },
  { label: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", tag: "Verified" },
  { label: "Fake JUP", mint: "6jrU7nK32yeXFpPFfwymdP5NptaZGXW2T3VKyXhX4ChT", tag: "Copycat" },
];

const HOW_IT_WORKS = [
  {
    step: "1",
    title: "Paste any mint address",
    body: "Copy the token's mint address from your wallet, a DEX, or Solscan — not the ticker.",
  },
  {
    step: "2",
    title: "Automatic checks run",
    body: "Copycat checks the identity against CoinGecko, reads the mint account onchain, and analyses pools, holders, and trade patterns.",
  },
  {
    step: "3",
    title: "Read the report",
    body: "Every risk explained in plain English. No jargon. If it's a copycat, you'll see exactly which real token it's impersonating.",
  },
];

const FEATURES = [
  {
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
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
      <div className="max-w-2xl w-full flex flex-col items-center gap-10">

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
        <div className="flex flex-col items-center gap-3 w-full">
          <span className="type-label text-ink-muted">Try an example</span>
          <div className="flex flex-wrap gap-2 justify-center">
            {EXAMPLES.map((ex) => (
              <a
                key={ex.mint}
                href={`/scan/${ex.mint}`}
                className={`inline-flex items-center gap-1.5 type-address bg-surface-raised border rounded-[2px] px-3 py-1.5 hover:border-ink-muted transition-colors ${
                  ex.tag === "Copycat"
                    ? "border-caution/40 text-caution hover:border-caution"
                    : "border-line text-ink-muted hover:text-ink"
                }`}
              >
                {ex.label}
                <span className={`type-label text-[9px] ${ex.tag === "Copycat" ? "text-caution" : "text-ink-muted"}`}>
                  {ex.tag}
                </span>
              </a>
            ))}
          </div>
        </div>

        {/* How it works */}
        <div className="w-full space-y-4">
          <h2 className="type-label text-ink-muted text-center">How it works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {HOW_IT_WORKS.map((step) => (
              <div
                key={step.step}
                className="bg-surface-raised border border-line rounded-[6px] p-5 flex flex-col gap-2.5"
              >
                <div className="w-6 h-6 rounded-full bg-lime-soft flex items-center justify-center shrink-0">
                  <span className="type-label text-lime-text text-[11px]">{step.step}</span>
                </div>
                <div>
                  <div className="type-body font-semibold text-ink mb-1">{step.title}</div>
                  <div className="type-small text-ink-muted">{step.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Feature cards */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3">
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
