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
  label?: string; // description for program-controlled entries
}

// Aggregated owner concentration from top-20 token accounts
export interface HolderOwnerConcentration {
  top5Share: number;
  top10Share: number;    // alias for walletShare (backward compat)
  walletShare: number;   // wallet-only top-10 share
  combinedShare: number; // wallet + unknown programs share (conservative figure)
  largestOwner: HolderOwnerEntry | null;
  owners: HolderOwnerEntry[];           // top 10 wallet owners
  programVaults: HolderOwnerEntry[];    // known DEX programs / bonding curves
  unknownPrograms: HolderOwnerEntry[];  // off-curve PDAs not matching known programs
  note: string;
}

export interface PoolSummary {
  address: string | null;
  name: string;
  dex: string;
  priceUsd: number | null;
  liquidityUsd: number;
  volume24h: number | null;
  ageDays: number | null;
  quoteTokenMint: string | null;
}

export interface ExcludedPoolSummary {
  name: string;
  dex: string;
  liquidityUsd: number;
  reason: string;
}

export type IdentityVerdict =
  | "verified"
  | "copycat_detected"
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
  labelOverrideReason?: string; // set when a safety rule raises label above what the score alone gives
  coverage: number;
  scoringVersion: string;
  missingChecks: string[];
}

// ── Scan progress (SSE stream) ──────────────────────────────────────────────

export type StepId =
  | "identity" | "mint_account" | "extensions" | "metadata"
  | "pools" | "holders" | "trades" | "scoring" | "explanation";

export type StepStatus = "pending" | "running" | "done" | "failed" | "skipped";

export interface ScanStepEvent  { type: "step"; id: StepId; status: StepStatus }
export interface ScanDoneEvent  { type: "done"; result: TokenScanResult }
export interface ScanErrorEvent { type: "error"; message: string }
export type ScanProgressEvent = ScanStepEvent | ScanDoneEvent | ScanErrorEvent;

// ── Token scan result ────────────────────────────────────────────────────────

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
    officialMint: string | null; // official Solana mint for the matched coin
  } | null;

  // Security checks
  checks: SecurityCheck[];

  // Token-2022 extensions (empty array for SPL tokens)
  extensions: TokenExtension[];

  // Metadata from Metaplex or Token-2022 extension
  tokenMetadata: TokenMetadata | null;

  // Owner-level holder concentration (from top-20 token accounts)
  holderOwners: HolderOwnerConcentration | null;

  // Top pools for the Market section
  topPools: PoolSummary[];
  excludedPools?: ExcludedPoolSummary[];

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

export interface QuickScanResult {
  mint: string;
  scannedAt: string;
  name: string | null;
  symbol: string | null;
  logoUrl: string | null;
  verdict: IdentityVerdict;
  verdictDetails: string;
  listedCoin: {
    id: string;
    name: string;
    symbol: string;
    thumb: string | null;
    officialMint: string | null;
  } | null;
  checks: SecurityCheck[];
  extensions: TokenExtension[];
  score: RiskScoreBreakdown;
  marketData: {
    priceUsd: number | null;
    liquidityUsd: number | null;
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

// ── Creator investigation ────────────────────────────────────────────────────

export interface CreatorInvestigation {
  mint: string;
  investigatedAt: string;
  status: "complete" | "partial" | "too_old";
  tooOldReason?: string;
  creator: {
    address: string;
    isCurrentMintAuthority: boolean;
    walletAgeDays?: number | null;
    firstActivityDate?: string | null;
    holdingPct?: number | null;
    walletAgeHoursAtLaunch?: number | null;
  } | null;
  funder: {
    address: string;
    amountSol: number;
    date: string;
    isFreshWallet: boolean;
    hoursFromFundToLaunch?: number | null;
  } | null;
  pastLaunches: {
    totalFound: number;
    capReached: boolean;
    mints: Array<{ mint: string; name?: string | null; symbol?: string | null; liquidityUsd?: number | null }>;
    serialLauncherWarning: boolean;
  } | null;
  warnings: string[];
  aiSummary?: string | null;
  callsUsed: number;
}
