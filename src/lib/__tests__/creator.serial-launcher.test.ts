import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SignatureEntry } from "../solana";

// vi.mock is hoisted before imports by Vitest — factories must not reference
// module-level constants defined below.
vi.mock("../cache", () => ({
  cache: { get: vi.fn().mockReturnValue(null), set: vi.fn() },
}));

vi.mock("../solana", () => ({
  getSignaturesPage: vi.fn(),
  batchGetParsedTransactions: vi.fn(),
  getOwnerTokenBalance: vi.fn().mockResolvedValue(null),
}));

vi.mock("../coingecko", () => ({
  getOnchainTokenMulti: vi.fn(),
}));

import { investigateCreator } from "../creator";
import { getSignaturesPage, batchGetParsedTransactions } from "../solana";
import { getOnchainTokenMulti } from "../coingecko";

// ── Test constants ─────────────────────────────────────────────────────────

const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";

const MINT    = "TestMintSerial1111111111111111111111111111111";
const CREATOR = "TestCreatorSerial111111111111111111111111111";
const FUNDER  = "TestFunderSerial1111111111111111111111111111";

const CREATION_S = 1_750_000_000;
// 48 h before creation → wallet is NOT fresh at launch (> 24 h threshold)
const FUND_S = CREATION_S - 48 * 3_600;

// Six distinct past-launch mints
const PAST_MINTS = Array.from(
  { length: 6 },
  (_, i) => `PastMint${i}aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`
);

// ── Mock transaction builders ───────────────────────────────────────────────

function makeCreationTx() {
  return {
    transaction: {
      message: {
        accountKeys: [{ pubkey: { toBase58: () => CREATOR } }],
        instructions: [],
      },
    },
    blockTime: CREATION_S,
    meta: { innerInstructions: [], preTokenBalances: [], postTokenBalances: [] },
  };
}

function makeFundTx() {
  return {
    transaction: {
      message: {
        accountKeys: [{ pubkey: { toBase58: () => FUNDER } }],
        instructions: [
          {
            programId: { toBase58: () => SYSTEM_PROGRAM_ID },
            parsed: {
              type: "transfer",
              info: { source: FUNDER, destination: CREATOR, lamports: 500_000_000 },
            },
          },
        ],
      },
    },
    blockTime: FUND_S,
    meta: { innerInstructions: [], preTokenBalances: [], postTokenBalances: [] },
  };
}

function makePastLaunchTx(mint: string) {
  return {
    transaction: {
      message: {
        accountKeys: [{ pubkey: { toBase58: () => CREATOR } }],
        instructions: [
          {
            programId: { toBase58: () => TOKEN_PROGRAM_ID },
            parsed: { type: "initializeMint", info: { mint } },
          },
        ],
      },
    },
    blockTime: CREATION_S - 1_000,
    meta: { innerInstructions: [], preTokenBalances: [], postTokenBalances: [] },
  };
}

function makePlaceholderTx() {
  return {
    transaction: {
      message: {
        accountKeys: [{ pubkey: { toBase58: () => CREATOR } }],
        instructions: [],
      },
    },
    blockTime: CREATION_S - 500,
    meta: { innerInstructions: [], preTokenBalances: [], postTokenBalances: [] },
  };
}

// ── Shared RPC setup ────────────────────────────────────────────────────────

function setupRpcMocks() {
  vi.mocked(getSignaturesPage).mockImplementation(
    async (addr: string, _before?: string, limit = 1000): Promise<SignatureEntry[]> => {
      if (addr === MINT) {
        return [{ signature: "creation-sig", blockTime: CREATION_S, slot: 1 }];
      }
      if (addr === CREATOR && limit === 1000) {
        // One sig in creator history → oldest activity = FUND_S (48 h before launch)
        return [{ signature: "fund-sig", blockTime: FUND_S, slot: 2 }];
      }
      if (addr === CREATOR && limit === 200) {
        // First 6 sigs produce past-launch txns; remaining 194 are non-create txns
        const launchSigs = PAST_MINTS.map((_, i) => ({
          signature: `launch-sig-${i}`,
          blockTime: CREATION_S - 1_000 - i,
          slot: 100 + i,
        }));
        const otherSigs = Array.from({ length: 194 }, (_, i) => ({
          signature: `other-sig-${i}`,
          blockTime: CREATION_S - 2_000 - i,
          slot: 200 + i,
        }));
        return [...launchSigs, ...otherSigs];
      }
      return [];
    }
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  vi.mocked(batchGetParsedTransactions).mockImplementation(async (sigs: string[]): Promise<any[]> => {
    return sigs.map((sig) => {
      if (sig === "creation-sig") return makeCreationTx();
      if (sig === "fund-sig") return makeFundTx();
      const m = sig.match(/^launch-sig-(\d+)$/);
      if (m) return makePastLaunchTx(PAST_MINTS[parseInt(m[1])]);
      return makePlaceholderTx();
    });
  });
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe("investigateCreator — serial launcher warning", () => {
  beforeEach(() => {
    setupRpcMocks();
  });

  it("fires when 5 of 6 past launches have < $1k liquidity (83% low, threshold 50%)", async () => {
    // 5 tokens below $1k + 1 token at $5k → 83% low → warning fires
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(getOnchainTokenMulti).mockResolvedValue(new Map<string, any>([
      [PAST_MINTS[0], { total_reserve_in_usd: "50" }],    // $50 — low
      [PAST_MINTS[1], { total_reserve_in_usd: "200" }],   // $200 — low
      [PAST_MINTS[2], { total_reserve_in_usd: "0" }],     // $0 — low
      [PAST_MINTS[3], { total_reserve_in_usd: "999" }],   // $999 — low
      [PAST_MINTS[4], { total_reserve_in_usd: "5000" }],  // $5k — healthy
      [PAST_MINTS[5], { total_reserve_in_usd: "10" }],    // $10 — low
    ]));

    const result = await investigateCreator(MINT, null, null);

    expect(result.status).toBe("complete");
    expect(result.pastLaunches?.totalFound).toBe(6);
    expect(result.pastLaunches?.serialLauncherWarning).toBe(true);
    expect(result.warnings).toContain(
      "Serial launcher: most previous tokens have little or no liquidity"
    );
  });

  it("does not fire when only 2 of 6 past launches have < $1k liquidity (33% low, below threshold)", async () => {
    // 4 tokens healthy + 2 tokens below $1k → 33% low → no warning
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(getOnchainTokenMulti).mockResolvedValue(new Map<string, any>([
      [PAST_MINTS[0], { total_reserve_in_usd: "5000" }],   // $5k — healthy
      [PAST_MINTS[1], { total_reserve_in_usd: "10000" }],  // $10k — healthy
      [PAST_MINTS[2], { total_reserve_in_usd: "200" }],    // $200 — low
      [PAST_MINTS[3], { total_reserve_in_usd: "50000" }],  // $50k — healthy
      [PAST_MINTS[4], { total_reserve_in_usd: "15000" }],  // $15k — healthy
      [PAST_MINTS[5], { total_reserve_in_usd: "100" }],    // $100 — low
    ]));

    const result = await investigateCreator(MINT, null, null);

    expect(result.status).toBe("complete");
    expect(result.pastLaunches?.totalFound).toBe(6);
    expect(result.pastLaunches?.serialLauncherWarning).toBe(false);
    expect(result.warnings).not.toContain(
      "Serial launcher: most previous tokens have little or no liquidity"
    );
  });
});
