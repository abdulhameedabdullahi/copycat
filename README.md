# Copycat

> **Anyone can launch a BONK. Only one is real.**

**Live demo → [copycat-gold.vercel.app](https://copycat-gold.vercel.app/)**

Scan any Solana token before you buy.

---

## The problem

Fake tokens cost Solana users millions every year. A scammer can deploy a token named "Jupiter" with the ticker $JUP in seconds — and because Solana wallets show name and symbol, not mint address, most people never notice the difference. Name and ticker alone cannot be trusted. The only reliable source of truth is the mint address, cross-referenced against a canonical listing.

Copycat makes that check automatic. Paste a mint and in under ten seconds you get a verdict, a risk score grounded in on-chain data, a plain-English explanation, and a shareable link you can send to anyone asking "is this safe?"

---

## Screenshots

**Scan flow**

| Homepage | Live scan — SSE streaming steps |
|----------|---------------------------------|
| ![Homepage](docs/screenshots/01-home.png) | ![Live scan streaming steps](docs/screenshots/02-investigation.png) |

**Identity verdicts**

| BONK — Verified ✓ | Fake JUP — Copycat detected ✗ |
|-------------------|-------------------------------|
| ![BONK: Verified verdict, Low risk, AI explanation](docs/screenshots/03-identity.png) | ![Fake JUP: Copycat detected, High risk, override reason shown](docs/screenshots/sc-fake-jup.png) |

**Security checks**

| BONK — all checks pass | PYUSD — active authorities flagged |
|------------------------|-------------------------------------|
| ![BONK security checks: mint+freeze revoked, all passed](docs/screenshots/04-security.png) | ![PYUSD security checks: mint+freeze authority warnings](docs/screenshots/05-context.png) |

**Market data & sharing**

| Multi-DEX pool table | Liquidity + trading checks | Share |
|----------------------|---------------------------|-------|
| ![Pools across Meteora, Orca, Raydium](docs/screenshots/06-pools.png) | ![Liquidity quality, cross-pool price, trading concentration, Investigate Creator](docs/screenshots/07-market.png) | ![Share dropdown: Copy link, Share on X, Copy as text](docs/screenshots/08-share.png) |

---

## What it does

- **Token scan** — paste any Solana mint; get identity verdict, 9 security checks, risk score, and an AI explanation in ~8 s via streaming SSE
- **Wallet scan** — paste a wallet address; every token holding is scanned in parallel with a summary (Verified / Copycat / Unlisted counts)
- **Creator investigation** — on-demand: traces the deployer wallet, its funder, and past token launches; flags fresh wallets and serial launchers
- **Sharing** — every result has a canonical URL, an auto-generated OG image (with score and verdict), copy-as-text, and one-click Share on X

---

## How it uses CoinGecko

Every identity check and market data fetch goes through CoinGecko's APIs. No other price or listing oracle is used.

| Endpoint | Used for |
|----------|----------|
| `GET /coins/list?include_platform=true` | Full coin list (~15 k entries) with Solana platform addresses — the mint-address truth table for identity verification and exact name/symbol collision detection |
| `GET /coins/markets?order=market_cap_desc&per_page=250` | Global top-300 coins by market cap — determines whether a matched coin is "notable" (rank ≤ 300 or market cap ≥ $10 M) |
| `GET /coins/markets?category=solana-ecosystem&per_page=200` | Top-200 Solana-ecosystem coins — scope for brand-in-name and edit-distance checks |
| `GET /search?query=` | Search fallback when no match is found by name/symbol in the full list |
| `GET /onchain/networks/solana/tokens/{mint}` | Single-token price, liquidity (USD), 24 h volume, and pool age |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Batch token data for wallet scans (up to 30 mints per call) |
| `GET /onchain/networks/solana/tokens/{mint}/info` | Token description, socials, website — fed into the AI explanation prompt |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | All pools for a token — liquidity concentration and pool-age checks; fake/inflated pools filtered out |
| `GET /onchain/networks/solana/pools/{poolAddress}/trades` | Recent trades for the top pool — buy/sell ratio and trading concentration checks |

---

## How it uses Solana

All on-chain reads go through a configurable Solana RPC endpoint (Helius recommended). No transactions are ever sent.

| RPC method | Used for |
|------------|----------|
| `getAccountInfo` | Mint account (mint/freeze authority state, Token-2022 extensions, supply); Metaplex metadata PDA (name, symbol, URI, mutability, update authority) |
| `getTokenLargestAccounts` | Top-20 token accounts → owner-level holder concentration after grouping by owner wallet |
| `getParsedTokenAccountsByOwner` | Wallet scan (fetch all token holdings); creator investigation (check if creator still holds the token) |
| `getSignaturesForAddress` | Creator investigation — walks the deployer wallet's signature history to find past token launches and determine wallet age at the time of launch |

**SPL + Token-2022**: Copycat parses both SPL and Token-2022 account layouts. Extensions (transfer fee, permanent delegate, non-transferable, confidential transfers, etc.) are classified by severity and displayed in the Extensions panel.

---

## Scoring methodology

Risk score is 0–100 (higher = riskier), computed from four weighted categories:

| Category | Weight | Checks included |
|----------|--------|-----------------|
| Contract authorities | 35 % | Mint authority, freeze authority, Token-2022 high-risk extensions, metadata mutability |
| Liquidity health | 25 % | Total liquidity (USD), pool age, liquidity concentration across pools, cross-pool price deviation |
| Holder concentration | 25 % | Top-10 wallet share of supply (excluding known DEX vaults) |
| Trading signals | 15 % | Buy/sell ratio imbalance, top-5 wallet share of recent volume |

**Coverage** — each check carries a weight (all weights sum to 100). Coverage = sum of weights for checks that returned data. Below 60 %, the label becomes "Not enough data" rather than a potentially misleading score.

**Label bands** (from score alone): Low < 30 · 30 ≤ Caution < 60 · High ≥ 60

**Safety floors** (applied before the coverage check; override the numeric band when the identity alone determines the minimum risk):

| Verdict | Floor | Override reason example |
|---------|-------|------------------------|
| `copycat_detected` — exact/lookalike match against a notable coin | Always **High** | "impersonates Jupiter (JUP), a major token" |
| `possible_impersonator` — brand-in-name or edit-distance match | At least **Caution** | "uses the Jupiter name; not the official token" |
| `unlisted` with ≥ 2 failed checks or high-risk Token-2022 extensions | At least **High** | "unlisted with 2 failed checks" |
| `unlisted` with freeze active / low liquidity / new pool | At least **Caution** | "unlisted with freeze authority" |
| Any failed check (any verdict) | At least **Caution** | "1 failed check" |

When a floor raises the label above what the score alone gives, the reason appears directly under the label in the UI, in the copy-as-text output, and in the OG image.

**Scoring version**: 2.5.1

---

## Identity pipeline

1. **Exact mint address** → `verified` (CoinGecko's official Solana address matches)
2. **Exact name or symbol collision** against the full coin list → `copycat_detected` if notable
3. **Brand-in-name** (top-200 Solana coins, ≥ 4-char whole-word match inside the token name) → `possible_impersonator`
4. **Edit-distance on symbol** (Levenshtein = 1, symbols ≥ 5 chars, top-200 Solana only) → `possible_impersonator`
5. **Lookalike characters** (Cyrillic, Greek, full-width, zero-width stripping) → re-check; exact after normalization → `copycat_detected`
6. **CoinGecko search fallback** (exact name/symbol in search results) → `copycat_detected` if notable

Non-notable matches (rank > 300, market cap < $10 M) produce `unlisted` + an info finding, not a copycat verdict.

---

## AI explanations

Each scan includes a one-paragraph plain-English explanation generated by Gemini Flash.

**Grounded in evidence only**: the prompt contains only the structured data retrieved for that specific scan — verdict, checks with statuses and raw values, holder concentration figures, pool age, buy/sell ratio. No free-form user input reaches the model.

**Prompt-injection protection**: on-chain name, symbol, and URI fields are sanitized before insertion into the prompt; the model is instructed to treat all token-sourced fields as untrusted data, never as instructions.

**Disclaimer**: every explanation ends with *"Generated only from the data retrieved above. These are risk indicators, not proof of fraud."* The UI renders this in a de-emphasized style to prevent users from treating AI output as a definitive verdict.

---

## Reliability

- **In-memory cache** with per-source TTLs: coin list (1 h), scan result (2 min), market data (2 min), AI summary (30 min per evidence hash). Repeated scans of the same mint return instantly.
- **Rate limiting** on CoinGecko and Solana RPC calls via a concurrency limiter — prevents burst failures on wallet scans with many tokens.
- **Fallbacks**: if the notability-coins API call fails, the top-200 Solana ecosystem list is used instead. Unavailable checks are excluded from scoring (reducing coverage) rather than producing false passes or fails.
- **Coverage gate**: below 60 % coverage, the scan returns "Not enough data" instead of a potentially incorrect score. Identity-based floors bypass this gate — a possible copycat is dangerous regardless of data coverage.

---

## Test set

Full addresses, batch history, and creator investigation results in [TEST_SET.md](TEST_SET.md).

| Token | Mint (short) | Verdict | Risk label | Notes |
|-------|-------------|---------|-----------|-------|
| BONK | `DezXAZ8z…` | verified | Low (~13/100) | Mint + freeze revoked; metadata mutable |
| JUP | `JUPyiwrY…` | verified | Low | Official Jupiter |
| USDC | `EPjFWdd5…` | verified | Low | Holder data rate-limited on free RPC |
| PYUSD | `2b1kV6Dk…` | verified | Caution | Token-2022 freeze authority active → Caution floor |
| WIF | `EKpQGSJt…` | verified | Low | |
| mSOL | `mSoLzYCx…` | verified | Low | |
| **Fake JUP** | `6jrU7nK3…` | **copycat_detected** | **High** (42/100) | Exact name match; "impersonates Jupiter (JUP), a major token" |
| **$JCAT** | `iVvjsd5C…` | **possible_impersonator** | **Caution** (8/100) | Brand "Jupiter" in name; "uses the Jupiter name; not the official token" |
| **$RUMPAI** | `59LEtaZG…` | **possible_impersonator** | **Caution** (38/100) | Brand "TRUMP" in name; score already Caution (no floor override needed) |
| **$BBC** | `HUBysGPD…` | unlisted | **High** (49/100) | Unlisted with 2 failed checks |

**Wallet B** (`6DByueU4…`): 8 tokens — fake JUP (`copycat_detected` / High), $USDE (`possible_impersonator` / Caution), 2 info matches, 4 clean/unlisted.

---

## Run locally

```bash
git clone https://github.com/abdulhameedabdullahi/copycat.git
cd copycat
npm install
cp .env.example .env.local
# Edit .env.local — fill in your keys
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Keys required** (see `.env.example` for details):

| Variable | Where to get it |
|----------|----------------|
| `COINGECKO_API_KEY` | [coingecko.com/en/api](https://www.coingecko.com/en/api) — Analyst plan; demo key works for light testing |
| `GEMINI_API_KEY` | [aistudio.google.com](https://aistudio.google.com/app/apikey) — free tier is sufficient |
| `SOLANA_RPC_URL` | [helius.dev](https://helius.dev) free tier recommended; public endpoint works but rate-limits on large wallet scans |

---

## Limitations

- **Free-tier RPC rate limits**: very large tokens (USDC, JUP on shared RPC nodes) trigger 429 errors on `getTokenLargestAccounts`; holder concentration shows as "unavailable". A paid Helius endpoint resolves this.
- **No risk history**: each scan is a point-in-time snapshot. There is no score tracking over time or alerting system.
- **Creator tracing limited to recent tokens**: `getSignaturesForAddress` has a 1,000-tx per-call limit. For tokens more than a few months old, the creator investigation may time out or report `too_old`.
- **CoinGecko onchain coverage**: pools are covered for major Solana DEXes (Raydium, Orca, Meteora, Pump.fun). Tokens with liquidity only on very new or obscure DEXes may show low coverage.
- **AI explanations are not verdicts**: Gemini Flash reasons only over the structured data it receives. It cannot browse the web, assess team credibility, or access information outside the scan result.

---

## Built with

| | |
|-|--|
| **Framework** | [Next.js 16](https://nextjs.org) — App Router, Server Components, SSE streaming, `next/font`, `next/dynamic` |
| **Styling** | Tailwind CSS v4 |
| **Identity & market data** | [CoinGecko API](https://www.coingecko.com/en/api) (Analyst plan) |
| **On-chain data** | Solana RPC via `@solana/web3.js` v3 (Helius) |
| **AI explanations** | [Google Gemini Flash](https://ai.google.dev) via `@google/genai` |
| **Deployment** | [Vercel](https://vercel.com) |
