export type CheckStatus = "pass" | "warning" | "fail" | "unavailable";

export type IdentityVerdict =
  | "verified"
  | "possible_impersonator"
  | "unlisted"
  | "conflicting";

export type RiskLabel = "Low" | "Caution" | "High" | "Not enough data";

export interface CheckEvidence {
  rawValue: string | null;
  authorityAddress?: string;
  dataSource: "CoinGecko" | "Solana RPC";
  observedAt: string;
}

export interface SecurityCheck {
  id: string;
  label: string;
  status: CheckStatus;
  rawValue: string | null;
  explanation: string | null;
  evidence: CheckEvidence | null;
}

export interface RiskScoreBreakdown {
  contractAuthorities: number;
  liquidityHealth: number;
  holderConcentration: number;
  tradingSignals: number;
  total: number;
  label: RiskLabel;
  coverage: number;
  scoringVersion: string;
  missingChecks: string[];
}

export interface TokenScanResult {
  mint: string;
  scannedAt: string;

  // Identity
  name: string | null;
  symbol: string | null;
  logoUrl: string | null;
  verdict: IdentityVerdict;
  verdictDetails: string;

  // CoinGecko listing reference (if any match)
  listedCoin: {
    id: string;
    name: string;
    symbol: string;
    thumb: string | null;
  } | null;

  // Security checks
  checks: SecurityCheck[];

  // Scoring
  score: RiskScoreBreakdown;

  // AI summary
  aiSummary: string | null;

  // Raw onchain data
  marketData: {
    priceUsd: number | null;
    liquidityUsd: number | null;
    volume24h: number | null;
    poolAge: string | null;
    buySellRatio: number | null;
  };
}

export interface WalletScanResult {
  wallet: string;
  tokens: Array<{
    mint: string;
    balance: number;
    scan: TokenScanResult;
  }>;
}

export interface ApiScanResponse {
  success: true;
  data: TokenScanResult;
}

export interface ApiErrorResponse {
  success: false;
  error: string;
}
