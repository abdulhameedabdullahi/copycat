# Copycat — Test set

Reference addresses and expected scan results. Keep this up to date when scoring logic changes.

---

## Test wallets

| Label | Address | Notes |
|-------|---------|-------|
| Wallet A (whale) | `EXJHiMkj6NRFDfhWBMKccHNwdSpCT7tdvQeRf87yHm6T` | 30 tokens scanned (40 skipped), 10 possible copycats |
| Wallet B (small) | `6DByueU46di4eSLW19Q5dg3oCBGL4knENTtHqVxrWA3P` | 8 tokens, 4 possible copycats inc. copycat JUP |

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
| Copycat JUP (Wallet B) | `6jrU7nK32yeXFpPFfwymdP5NptaZGXW2T3VKyXhX4ChT` | possible_impersonator | Jupiter (JUP) | Name "Jupiter" exact match, different mint |
| Copycat ARC (Wallet B) | `4HUVobGSUsUr7eVhpb6gzyj39wTMvXfuebHRXr9epump` | possible_impersonator | AI Rig Complex (ARC) | Symbol "Arc" exact match, different mint |

### Wallet A copycats (as of 2026-12-09)

| Symbol | Mint | Matches | Reason |
|--------|------|---------|--------|
| $RUMPAI | `59LEtaZGPBYUDC8dY2wQJbFNgRsTTM594Ui1oP6UxfMe` | Trump AI ($TRAIMP) | Name exact match, different mint |
| $MCAT | `8qPsjmBxJmSvEe2SWp8ysyjeFujZHyKQV8DZegDK1xqc` | Mooncat ($MOONCAT) | Name exact match, different mint |
| $CANDLE | `CANRSB3v9Z3ufjfaWDbQtz4cTR84vBi1f2XHj7vaHNFA` | Candle Cat ($CANDLE) | Symbol exact match, different mint |
| $JCAT | `iVvjsd5C79WVKFVdfEJbtiTNFZwx46JUZSmc8dApump` | Jupiter Cat ($JUPCAT) | Name exact match, different mint |
| $BBC | `HUBysGPDkLoZCj58ZJyhwnFfZtofy8QysPYN8aGasaXJ` | Big Bonus Coin ($BBC) | Symbol match, no listed Solana address |
| $URA | `CpKHRSnbph5w8DL96PREJnZg2Ng6nu5wz6y7KqK343Kw` | URANUS ($URANUS) | Name match, no listed Solana address |
| $MEOW | `C9Di62N6Ey7zv6f3oSYJ5f1vwAeanP2ZHvHRnMPxjups` | Meow Meow Coin ($MEOW) | Symbol match, no listed Solana address |
| $JUNO | `3QsEPPYRZrYHsHyMyhR1JDNimDjVn3x6inj562TDXZmw` | Juno Agent ($JUNO) | Symbol match, no listed Solana address |
| $BOBO | `B1vuzqTrKYzg2cKrp6T7tpWcndEoV29BE5PeWZ6fpump` | Bobo ($BOBO) | Symbol match, no listed Solana address |
| $BBTC | `D7zjfSM96GNL7228ZER2Kn2vaBdq5Sz1adCm8HC6pump` | Binance Wrapped BTC ($BBTC) | Symbol match, no listed Solana address |

### Other test tokens

| Symbol | Mint | Expected verdict | Notes |
|--------|------|-----------------|-------|
| XSTOK | *(no known mint)* | — | Not yet used in testing |

---

## Lookalike detection test

To test Unicode lookalike normalization without a real on-chain token, the inline unit test in `src/lib/identity.ts` covers BОNK (Cyrillic О at U+041E). A real on-chain test requires deploying a mint with a lookalike name.

---

## Score interpretation

`score.total` is the **risk score** (0 = safe, 100 = max risk). The UI and share text show it directly (e.g. "13/100 Low risk"). It is NOT inverted.
