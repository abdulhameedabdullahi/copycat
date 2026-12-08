import { Connection, PublicKey } from "@solana/web3.js";

function getConnection(): Connection {
  const rpc = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
  return new Connection(rpc, "confirmed");
}

export interface MintAccountInfo {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supply: string | null;
  decimals: number | null;
  isInitialized: boolean;
  program: string; // "spl-token" | "spl-token-2022"
}

interface ParsedMintInfo {
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  supply?: string;
  decimals?: number;
  isInitialized?: boolean;
}

interface ParsedAccountData {
  program: string;
  parsed: {
    type: string;
    info: ParsedMintInfo;
  };
  space: number;
}

/**
 * Fetch mint/freeze authority for any SPL Token or Token-2022 mint.
 * Uses jsonParsed account info from the RPC, which Helius returns for both programs.
 * Returns null only if the account doesn't exist or the RPC call fails.
 */
export async function getMintAccountInfo(mintAddress: string): Promise<MintAccountInfo | null> {
  const conn = getConnection();
  const pubkey = new PublicKey(mintAddress);

  try {
    const response = await conn.getParsedAccountInfo(pubkey);

    if (!response.value) {
      // Account does not exist on-chain
      return null;
    }

    const data = response.value.data;

    // getParsedAccountInfo returns either Buffer (raw, unrecognised program)
    // or ParsedAccountData (spl-token / spl-token-2022 and others with RPC parsers).
    if (!data || typeof data !== "object" || !("parsed" in data)) {
      console.error(
        `[Copycat/Solana] ${mintAddress}: account data was not parsed by RPC.` +
        ` Owner: ${response.value.owner.toBase58()}`
      );
      return null;
    }

    const parsed = data as unknown as ParsedAccountData;

    // Both spl-token and spl-token-2022 mint accounts have type "mint"
    if (parsed.parsed?.type !== "mint") {
      console.error(
        `[Copycat/Solana] ${mintAddress}: account type is "${parsed.parsed?.type}", not "mint".` +
        ` Program: ${parsed.program}`
      );
      return null;
    }

    const info = parsed.parsed.info;

    return {
      mintAuthority: info.mintAuthority ?? null,
      freezeAuthority: info.freezeAuthority ?? null,
      supply: info.supply ?? null,
      decimals: info.decimals ?? null,
      isInitialized: info.isInitialized ?? false,
      program: parsed.program,
    };
  } catch (err) {
    console.error(`[Copycat/Solana] getMintAccountInfo failed for ${mintAddress}:`, err);
    return null;
  }
}

export interface LargestHolder {
  address: string;
  amount: string;
  uiAmount: number | null;
}

export async function getLargestHolders(mintAddress: string): Promise<LargestHolder[]> {
  try {
    const conn = getConnection();
    const pubkey = new PublicKey(mintAddress);
    const result = await conn.getTokenLargestAccounts(pubkey);
    return result.value.map((v) => ({
      address: v.address.toBase58(),
      amount: v.amount,
      uiAmount: v.uiAmount,
    }));
  } catch (err) {
    console.error(`[Copycat/Solana] getLargestHolders failed for ${mintAddress}:`, err);
    return [];
  }
}

export interface WalletToken {
  mint: string;
  balance: number;
  decimals: number;
}

export async function getWalletTokens(walletAddress: string): Promise<WalletToken[]> {
  try {
    const conn = getConnection();
    const pubkey = new PublicKey(walletAddress);
    const accounts = await conn.getParsedTokenAccountsByOwner(pubkey, {
      programId: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
    });

    return accounts.value
      .map((a) => {
        const info = a.account.data.parsed?.info;
        const amount = info?.tokenAmount;
        return {
          mint: info?.mint as string,
          balance: amount?.uiAmount ?? 0,
          decimals: amount?.decimals ?? 0,
        };
      })
      .filter((t) => t.mint && t.balance > 0);
  } catch (err) {
    console.error(`[Copycat/Solana] getWalletTokens failed for ${walletAddress}:`, err);
    return [];
  }
}

export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
}

export type AccountKind =
  | { kind: "not-found" }
  | { kind: "mint" }
  | { kind: "token-account"; detail: string }
  | { kind: "program" }
  | { kind: "wallet" }
  | { kind: "unknown" };

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const SYSTEM_PROGRAM = "11111111111111111111111111111111";
const BPF_LOADER = "BPFLoaderUpgradeab1e11111111111111111111111";

export async function classifyAccount(address: string): Promise<AccountKind> {
  try {
    const conn = getConnection();
    const pubkey = new PublicKey(address);
    const info = await conn.getParsedAccountInfo(pubkey);

    if (!info.value) return { kind: "not-found" };

    const owner = info.value.owner.toBase58();
    const data = info.value.data;

    // Parsed SPL token or token-2022 account
    if (typeof data === "object" && "parsed" in data) {
      const parsed = data as unknown as { program: string; parsed: { type: string } };
      if (parsed.parsed?.type === "mint") return { kind: "mint" };
      if (parsed.parsed?.type === "account") {
        return { kind: "token-account", detail: `owned by ${owner.slice(0, 8)}…` };
      }
    }

    // Native program accounts
    if (address === SYSTEM_PROGRAM) return { kind: "program" };
    if (owner === BPF_LOADER || owner === "BPFLoader2111111111111111111111111111111111") return { kind: "program" };
    if (owner === TOKEN_PROGRAM || owner === TOKEN_2022_PROGRAM) return { kind: "token-account", detail: `owned by ${owner.slice(0, 8)}…` };

    // Wallet = owned by system program, non-executable
    if (owner === SYSTEM_PROGRAM && !info.value.executable) return { kind: "wallet" };

    // Executable = on-chain program
    if (info.value.executable) return { kind: "program" };

    return { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}
