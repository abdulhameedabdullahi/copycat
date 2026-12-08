export const SCORING_VERSION = "2.1.0";

export const THRESHOLDS = {
  // Contract authorities
  mintAuthority: {
    revoked: 0,
    present: 70,
  },
  freezeAuthority: {
    revoked: 0,
    present: 60,
  },

  // Liquidity health
  liquidity: {
    healthy: 100_000,
    low: 10_000,
    critical: 0,
  },

  poolAge: {
    mature: 30,
    new: 7,
    veryNew: 0,
  },

  // Holder concentration (top 10 holders % of supply)
  holderConcentration: {
    low: 30,
    medium: 60,
    high: 100,
  },

  // Buy/sell imbalance
  buySellRatio: {
    balanced: 2,
    imbalanced: 5,
  },

  // Final score label bands
  labels: {
    low: 30,
    caution: 60,
  },

  // Category weights for the risk score (must sum to 100; identity removed in v2)
  weights: {
    contractAuthorities: 35,
    liquidityHealth: 25,
    holderConcentration: 25,
    tradingSignals: 15,
  },

  // Per-check weights for coverage calculation (must sum to 100)
  checkWeights: {
    mint_authority: 18,
    freeze_authority: 13,
    liquidity: 13,
    pool_age: 8,
    holder_concentration: 20,
    buy_sell_ratio: 12,
    token2022_risk: 8,
    metadata_mutability: 5,
    holder_owners: 3,
  },

  // Coverage threshold: below this %, label becomes "Not enough data"
  coverageThreshold: 60,

  // Cache TTL (milliseconds) — per data source
  cache: {
    coinList: 60 * 60 * 1000,            // 1 hour
    scanResult: 2 * 60 * 1000,           // 2 min (bounded by market data freshness)
    identityAuthorities: 30 * 60 * 1000, // 30 min
    marketData: 2 * 60 * 1000,           // 2 min
    ai: 30 * 60 * 1000,                  // 30 min per evidence hash
  },
} as const;
