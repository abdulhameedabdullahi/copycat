# Copycat — Test set

Reference addresses and expected scan results. Keep this up to date when scoring logic changes.

---

## Test wallets

| Label | Address | Notes |
|-------|---------|-------|
| Wallet A (whale) | `EXJHiMkj6NRFDfhWBMKccHNwdSpCT7tdvQeRf87yHm6T` | 30 tokens; JCAT (Possible copycat/Caution), RUMPAI (Possible copycat/Caution), 8 info matches |
| Wallet B (small) | `6DByueU46di4eSLW19Q5dg3oCBGL4knENTtHqVxrWA3P` | 8 tokens; fake JUP (Copycat detected/High), USDE (Possible copycat/Caution), 2 info matches |

---

## Individual tokens

### Real / verified tokens

| Symbol | Mint | Expected verdict | Expected risk | Notes |
|--------|------|-----------------|---------------|-------|
| BONK | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | verified | Low (~13/100) | Mint+freeze revoked, metadata mutable, holder concentration warning |
| JUP | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` | verified | Low | Jupiter; large holder concentration expected |
| USDC | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | verified | Low | holder_concentration unavailable on Helius free tier (429) |
| USDT | `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB` | verified | Low | |
| PYUSD | `2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo` | verified | Caution | Token-2022; freeze authority active → Caution floor |
| WIF | `EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm` | verified | Low | |
| mSOL | `mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So` | verified | Low | |

### Copycat / impersonator tokens (scoring v2.5.1 two-tier system)

**Tier 1 — `copycat_detected` → High floor** (exact name/symbol match, or lookalike characters after normalization)

| Symbol | Mint | Expected verdict | Expected risk | Matches | Reason |
|--------|------|-----------------|---------------|---------|--------|
| Copycat JUP (Wallet B) | `6jrU7nK32yeXFpPFfwymdP5NptaZGXW2T3VKyXhX4ChT` | copycat_detected | **High** (42/100) | Jupiter (JUP) | Name "Jupiter" is an exact match; different mint → impersonates Jupiter (JUP), a major token |

**Tier 2 — `possible_impersonator` → Caution floor** (brand-in-name or edit-distance match)

| Symbol | Mint | Expected verdict | Expected risk | Matches | Reason |
|--------|------|-----------------|---------------|---------|--------|
| $JCAT (Wallet A) | `iVvjsd5C79WVKFVdfEJbtiTNFZwx46JUZSmc8dApump` | possible_impersonator | **Caution** (8/100) | Jupiter (JUP) | Name contains brand "Jupiter" (Step 3 brand-in-name); score 8 → raised to Caution: uses the Jupiter name |
| $RUMPAI (Wallet A) | `59LEtaZGPBYUDC8dY2wQJbFNgRsTTM594Ui1oP6UxfMe` | possible_impersonator | **Caution** (38/100) | Official Trump (TRUMP) | Name contains brand "TRUMP"; score 38 is already Caution (no floor override needed) |
| $USDE (Wallet B) | *(in Wallet B)* | possible_impersonator | **Caution** | Ethena USDe (USDE) | Brand "USDE" in name, no Solana listing; USDe is top-50 global |

### Wallet A — info matches (non-notable coin, name/ticker collision)

These tokens share a name or symbol with a CoinGecko-listed coin that is NOT in the global top 300 by market cap.
Verdict stays `unlisted`; a `name_collision` info finding is added.

| Symbol | Mint | Matched coin | Info finding |
|--------|------|-------------|--------------|
| $BBC | `HUBysGPDkLoZCj58ZJyhwnFfZtofy8QysPYN8aGasaXJ` | Big Bonus Coin (BBC) | Shares its ticker with Big Bonus Coin (BBC) on another blockchain |
| $URA | `CpKHRSnbph5w8DL96PREJnZg2Ng6nu5wz6y7KqK343Kw` | URANUS (URANUS) | Shares its ticker with URANUS (URANUS) on another blockchain |
| $MEOW | `C9Di62N6Ey7zv6f3oSYJ5f1vwAeanP2ZHvHRnMPxjups` | Meow Meow Coin (MEOW) | Shares its ticker with Meow Meow Coin (MEOW) on another blockchain |
| $MCAT | `8qPsjmBxJmSvEe2SWp8ysyjeFujZHyKQV8DZegDK1xqc` | Mooncat (MOONCAT) | Shares its name/ticker with Mooncat (MOONCAT), a small listed token |
| $CANDLE | `CANRSB3v9Z3ufjfaWDbQtz4cTR84vBi1f2XHj7vaHNFA` | Candle Cat (CANDLE) | Shares its name/ticker with Candle Cat (CANDLE), a small listed token |
| $JUNO | `3QsEPPYRZrYHsHyMyhR1JDNimDjVn3x6inj562TDXZmw` | Juno Agent (JUNO) | Shares its ticker with Juno Agent (JUNO) on another blockchain |
| $BOBO | `B1vuzqTrKYzg2cKrp6T7tpWcndEoV29BE5PeWZ6fpump` | Bobo (BOBO) | Shares its ticker with Bobo (BOBO) on another blockchain |
| $BBTC | `D7zjfSM96GNL7228ZER2Kn2vaBdq5Sz1adCm8HC6pump` | Binance Wrapped BTC (BBTC) | Shares its ticker with Binance Wrapped BTC (BBTC) on another blockchain |

### Wallet B — info matches (non-notable coin, name/ticker collision)

| Symbol | Mint | Matched coin | Info finding |
|--------|------|-------------|--------------|
| $ARC | `4HUVobGSUsUr7eVhpb6gzyj39wTMvXfuebHRXr9epump` | AI Rig Complex (ARC) | Shares its name/ticker with AI Rig Complex (ARC), a small listed token |
| $GQ | *(in Wallet B)* | Blink Galaxy (GQ) | Shares its ticker with Blink Galaxy (GQ) on another blockchain |

---

## Creator investigation (Batch 7 + Batch 8 fixes)

Triggered on-demand via "Investigate creator" button on `/scan/[mint]`.
Cached 1 hour per mint. Never runs during the normal scan. Does not affect risk score.

| Token | Mint | Status | Creator | walletAgeHoursAtLaunch | Funder / fundHrs | Launches | Warnings |
|-------|------|--------|---------|------------------------|-----------------|----------|---------|
| Copycat JUP (Wallet B) | `6jrU7nK32yeXFpPFfwymdP5NptaZGXW2T3VKyXhX4ChT` | complete | `EwQFxxE8…` 264-day | 0.2h | 0.38 SOL / 0.2h | 1 | "Fresh wallet created just to launch this token" (correct — wallet was 12 min old at launch 264 days ago) |
| BEARS (fresh pump.fun) | `47nAtiqZfntxRYbpVra7rdPMjUD3pMZhk2nL3uMue4GK` | complete | `GW9bW612…` 0-day | 0h | 0.04 SOL / 0h | 0 | "Fresh wallet created just to launch this token" (correct) |
| BONK | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | too_old | — | — | — | — | Token too old or active to trace creation cheaply |
| $LOAD (very fresh pump.fun) | `9V1xKW9dkRENQfwaWyA7d85vakVa9h3dRZ4Jbratpump` | partial | — | — | — | — | Creation tx not yet available on RPC (race condition for tokens <60s old) |

**Budget**: ~7–21 RPC calls typical. Capped at 60. 25 txns per batch call.

### Fresh-wallet fix (Batch 8)

**Bug fixed**: Warning previously only checked `|fundMs - tokenCreationMs| < 24h`. A 264-day-old wallet got the warning because the first funding found happened to be within 24h of the creation tx — but that event was 264 days ago (the wallet WAS fresh then).

**Fix**: Warning now requires BOTH:
1. Wallet's first activity (oldest signature) is within 24h BEFORE the token creation tx
2. First funding is also within 24h before the token creation tx

If `creatorFirstActivityMs` is null (can't determine wallet age), warning does NOT fire.

**New evidence fields** shown in UI:
- `walletAgeHoursAtLaunch` (on `creator`) — age of wallet at the moment of token launch
- `hoursFromFundToLaunch` (on `funder`) — hours between first funding and token creation

**Copycat JUP re-test**: Warning still fires. The wallet is "264 days old NOW" because the token was created 264 days ago; the wallet was actually 0.2h old at launch. This is correct behaviour — it was a fresh wallet created specifically to impersonate JUP.

**Non-fresh wallet example**: `E4HmgDKaGv2PGLXQJxqpvb92m8y5M2678u4kz4Dcpump` — creator wallet was 288h (12 days) old at launch → warning does NOT fire (correct).

### Serial launcher check (Batch 7 — implementation)

The check fires when: `pastLaunches.totalFound ≥ 5` AND `>50%` of those tokens (with available liquidity) have `< $1k` liquidity.

**Test case**: Not found live. Covered by unit test instead (see below).

**Unit test**: `src/lib/__tests__/creator.serial-launcher.test.ts` — run with `npm test`.
- Case 1: 6 past launches, 5 with < $1k liquidity (83% low) → `serialLauncherWarning: true` ✓
- Case 2: 6 past launches, 2 with < $1k liquidity (33% low) → `serialLauncherWarning: false` ✓

Both tests mock RPC and CoinGecko responses; no live RPC calls are made.

**fail-open fix (Batch 7)**: `isNotable` now uses the top-200 Solana coins as fallback when the notable-coins call fails (empty map), instead of treating every match as notable.

---

## Two-tier copycat system (scoring v2.5.1)

Copycat verdicts are split by match confidence:

| Verdict | Match type | Risk floor | Label override reason example |
|---------|-----------|-----------|-------------------------------|
| `copycat_detected` | Exact name/symbol (Step 2), lookalike chars (Step 5), exact search result (Step 6) | **High** | "impersonates Jupiter (JUP), a major token" |
| `possible_impersonator` | Brand-in-name (Step 3), edit-distance symbol (Step 4) | **Caution** | "uses the Jupiter name; not the official token" |

Both floors are applied **before** the coverage check, so low-data tokens are never downgraded to "Not enough data" just because CoinGecko rate-limited.

## Notability gate (precision fix — Batch 6)

Both verdict tiers require the matched CoinGecko coin to be **notable**:
- CoinGecko global market-cap rank ≤ 300, OR
- Market cap ≥ $10M

Non-notable matches produce `unlisted` + an info finding (`name_collision` check).
Steps 3–5 (brand-in-name, edit-distance, lookalike re-check) only run against the top-200 Solana ecosystem coins, which are inherently notable — these never produce info-only matches.

---

## Other test tokens

| Symbol | Mint | Expected verdict | Notes |
|--------|------|-----------------|-------|
| XSTOK | *(no known mint)* | — | Not yet used in testing |

---

## Lookalike detection test

To test Unicode lookalike normalization without a real on-chain token, the inline unit test in `src/lib/identity.ts` covers BОNK (Cyrillic О at U+041E). A real on-chain test requires deploying a mint with a lookalike name.

---

## Score interpretation

`score.total` is the **risk score** (0 = safe, 100 = max risk). The UI and share text show it directly (e.g. "13/100 Low risk"). It is NOT inverted.

## Share URL

Share links and copy-as-text use the canonical URL (`NEXT_PUBLIC_BASE_URL + /scan/<mint>`), not `window.location.href`. This ensures `?refresh=1` and other query params are never shared.
