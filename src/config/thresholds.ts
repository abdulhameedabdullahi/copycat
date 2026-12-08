// All scoring thresholds live here so they can be tuned after testing real tokens.

export const THRESHOLDS = {
  // Identity verdict weights (out of 100)
  identity: {
    verified: 0,         // No identity risk
    unlisted: 40,        // Unknown, not automatically bad
    conflicting: 80,     // Metadata disagrees with claim
    possible_impersonator: 100, // Always → High risk label
  },

  // Contract authorities
  mintAuthority: {
    revoked: 0,          // pass
    present: 70,         // warning — dev can mint more
  },
  freezeAuthority: {
    revoked: 0,          // pass
    present: 60,         // warning — dev can freeze accounts
  },

  // Liquidity health
  liquidity: {
    healthy: 100_000,    // USD — pass
    low: 10_000,         // USD — warning
    critical: 0,         // below → fail
  },

  poolAge: {
    mature: 30,          // days — pass
    new: 7,              // days — warning
    veryNew: 0,          // below → fail
  },

  // Holder concentration (top 10 holders % of supply)
  holderConcentration: {
    low: 30,             // % — pass
    medium: 60,          // % — warning
    high: 100,           // % — fail
  },

  // Buy/sell imbalance: ratio of max side to min side (e.g. 3 means 3:1)
  buySellRatio: {
    balanced: 2,         // max/min ≤ 2 → pass
    imbalanced: 5,       // max/min ≥ 5 → fail (between 2–5 → warning)
  },

  // Final score label bands
  labels: {
    low: 30,             // 0–29 → Low
    caution: 60,         // 30–59 → Caution
    // 60–100 → High
  },

  // Category weights (must sum to 100)
  // holderConcentration was bumped from 15→20 when honeypot check was removed
  weights: {
    identityConfidence: 30,
    contractAuthorities: 25,
    liquidityHealth: 20,
    holderConcentration: 20,
    tradingSignals: 5,
  },

  // Cache TTL (milliseconds)
  cache: {
    coinList: 60 * 60 * 1000,      // 1 hour
    scanResult: 5 * 60 * 1000,     // 5 minutes
  },
} as const;
