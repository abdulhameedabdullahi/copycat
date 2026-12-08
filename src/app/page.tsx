import { SearchBox } from "@/components/SearchBox";

const EXAMPLE_ADDRESSES = [
  { label: "BONK (official)", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { label: "USDC (official)", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-16">
      <div className="max-w-2xl w-full text-center space-y-6">
        <div className="inline-flex items-center gap-2 text-blue-600 font-bold text-sm uppercase tracking-widest">
          <span className="text-2xl">◎</span>
          Copycat
        </div>

        <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 leading-tight">
          Real token or copycat?
        </h1>

        <p className="text-lg text-gray-500 leading-relaxed">
          Paste any Solana mint address. Copycat checks it against CoinGecko&apos;s listings,
          runs onchain security checks, and explains every risk in plain English.
        </p>

        <SearchBox />

        <div className="pt-4">
          <p className="text-xs text-gray-400 mb-2 uppercase tracking-wide">Try an example</p>
          <div className="flex flex-wrap gap-2 justify-center">
            {EXAMPLE_ADDRESSES.map((ex) => (
              <a
                key={ex.mint}
                href={`/scan/${ex.mint}`}
                className="text-xs font-mono bg-white border border-gray-200 hover:border-blue-400 px-3 py-1.5 rounded-lg text-gray-600 transition-colors"
              >
                {ex.label}
              </a>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8 text-left">
          {[
            { icon: "◎", title: "Identity check", body: "Mint address vs. CoinGecko listings — not just name or ticker." },
            { icon: "▲", title: "Security checks", body: "Mint authority, freeze authority, liquidity, holders, pool age." },
            { icon: "◈", title: "AI explanations", body: "Every warning explained in plain English, grounded in real data." },
          ].map((card) => (
            <div key={card.title} className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="text-blue-500 text-xl mb-2">{card.icon}</div>
              <div className="font-semibold text-gray-900 text-sm mb-1">{card.title}</div>
              <div className="text-gray-500 text-xs leading-relaxed">{card.body}</div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
