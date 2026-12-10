export const SCORING_VERSION = "2.5.1";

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

  // Liquidity quality (concentration, quote asset, liq/mcap)
  liquidityConcentration: {
    maxPoolShareWarning: 90, // above this % of total liq in one pool → warning
    liqMcapRatioWarning: 1,  // below this % liq/mcap → warning
    volLiqRatioYoungPoolInfo: 10, // above this × vol/liq on pool <30 days → info
    verifiedHighLiqThreshold: 250_000, // verified tokens above this total liq → downgrade liq/mcap to info
  },

  // Cross-pool price deviation
  priceDispersion: {
    deviationInfo: 5,                // above this % deviation from median → info
    deviationWarning: 20,            // above this % deviation → warning
    minLiqForComparison: 5_000,      // minimum pool liquidity ($) to include in comparison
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

  // Trading concentration (top-5 wallet share of recent volume)
  tradingConcentration: {
    top5Info: 40,       // above this % → info
    top5Warning: 60,    // above this % → warning "concentrated trading activity"
    largeTradeInfo: 10, // single trade above this % of pool liquidity → info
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
    mint_authority: 15,
    freeze_authority: 10,
    liquidity: 8,
    pool_age: 5,
    liquidity_concentration: 8,
    price_dispersion: 4,
    holder_concentration: 20,
    buy_sell_ratio: 5,
    trading_concentration: 8,
    token2022_risk: 12,
    metadata_mutability: 5,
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
