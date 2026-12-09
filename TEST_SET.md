# Copycat — Test set

Reference addresses and expected scan results. Keep this up to date when scoring logic changes.

---

## Test wallets

| Label | Address | Notes |
|-------|---------|-------|
| Wallet A (whale) | `EXJHiMkj6NRFDfhWBMKccHNwdSpCT7tdvQeRf87yHm6T` | 30 tokens scanned; 2 copycats + 8 info matches after precision fix |
| Wallet B (small) | `6DByueU46di4eSLW19Q5dg3oCBGL4knENTtHqVxrWA3P` | 8 tokens; 2 copycats + 2 info matches after precision fix |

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

### Copycat / impersonator tokens

| Symbol | Mint | Expected verdict | Matches | Reason |
|--------|------|-----------------|---------|--------|
| Copycat JUP (Wallet B) | `6jrU7nK32yeXFpPFfwymdP5NptaZGXW2T3VKyXhX4ChT` | possible_impersonator | Jupiter (JUP) | Name "Jupiter" exact match, different mint; JUP is top-50 global |
| $USDE (Wallet B) | *(in Wallet B)* | possible_impersonator | Ethena USDe (USDE) | Brand "USDE" in name, no Solana listing; USDe is top-50 global |
| $RUMPAI (Wallet A) | `59LEtaZGPBYUDC8dY2wQJbFNgRsTTM594Ui1oP6UxfMe` | possible_impersonator | Official Trump (TRUMP) | Brand "TRUMP" in name; TRUMP is top-100 global |
| $JCAT (Wallet A) | `iVvjsd5C79WVKFVdfEJbtiTNFZwx46JUZSmc8dApump` | possible_impersonator | Jupiter (JUP) | Brand "Jupiter" in name (top-200 Solana brand check) |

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

## Creator investigation (Batch 7)

Triggered on-demand via "Investigate creator" button on `/scan/[mint]`.
Cached 1 hour per mint. Never runs during the normal scan. Does not affect risk score.

| Token | Mint | Status | Creator | Funder | Launches | Warnings |
|-------|------|--------|---------|--------|----------|---------|
| Copycat JUP (Wallet B) | `6jrU7nK32yeXFpPFfwymdP5NptaZGXW2T3VKyXhX4ChT` | complete | 264-day wallet | 0.38 SOL, fresh | 1 found | Fresh wallet created just to launch this token |
| BEARS (fresh pump.fun) | `47nAtiqZfntxRYbpVra7rdPMjUD3pMZhk2nL3uMue4GK` | complete | 0-day wallet | 0.04 SOL, fresh | 0 found | Fresh wallet created just to launch this token |
| BONK | `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | too_old | — | — | — | Token too old or active to trace creation cheaply |
| $LOAD (very fresh pump.fun) | `9V1xKW9dkRENQfwaWyA7d85vakVa9h3dRZ4Jbratpump` | partial | — | — | — | Creation tx not yet available on RPC (race condition for tokens <60s old) |

**Budget**: ~7–21 RPC calls typical. Capped at 60. 25 txns per batch call.

**fail-open fix (Batch 7)**: `isNotable` now uses the top-200 Solana coins as fallback when the notable-coins call fails (empty map), instead of treating every match as notable.

---

## Notability gate (precision fix — Batch 6)

A `possible_impersonator` verdict requires the matched CoinGecko coin to be **notable**:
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
