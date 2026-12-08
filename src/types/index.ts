export type CheckStatus = "pass" | "info" | "warning" | "fail" | "unavailable";

// Token-2022 extension entry (severity-classified)
export interface TokenExtension {
  type: string;
  severity: "high" | "medium" | "low" | "info";
  label: string;
  value: string | null;
  whyItMatters: string;
}

// Metadata from Metaplex PDA (SPL) or tokenMetadata extension (Token-2022)
export interface TokenMetadata {
  updateAuthority: string | null;
  isMutable: boolean;
  name: string | null;
  symbol: string | null;
  uri: string | null;
  uriReachable: boolean | null; // null = not checked
  source: "metaplex" | "token2022";
}

// Owner-level holder entry
export interface HolderOwnerEntry {
  owner: string;
  percentage: number;
  isProgram: boolean;
}

// Aggregated owner concentration from top-20 token accounts
export interface HolderOwnerConcentration {
  top5Share: number;
  top10Share: number;
  largestOwner: HolderOwnerEntry | null;
  owners: HolderOwnerEntry[];        // top 10 wallet owners (excluding PDAs and DEX programs)
  programVaults: HolderOwnerEntry[]; // PDAs and known DEX programs (pools, bonding curves)
  note: string;
}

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

  // Token-2022 extensions (empty array for SPL tokens)
  extensions: TokenExtension[];

  // Metadata from Metaplex or Token-2022 extension
  tokenMetadata: TokenMetadata | null;

  // Owner-level holder concentration (from top-20 token accounts)
  holderOwners: HolderOwnerConcentration | null;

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
