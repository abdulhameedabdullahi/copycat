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
}

export async function getMintAccountInfo(mintAddress: string): Promise<MintAccountInfo | null> {
  try {
    const conn = getConnection();
    const pubkey = new PublicKey(mintAddress);
    const info = await conn.getParsedAccountInfo(pubkey);

    const parsed = (info.value?.data as { parsed?: { info?: {
      mintAuthority?: string;
      freezeAuthority?: string;
      supply?: string;
      decimals?: number;
      isInitialized?: boolean;
    } } })?.parsed?.info;

    if (!parsed) return null;

    return {
      mintAuthority: parsed.mintAuthority ?? null,
      freezeAuthority: parsed.freezeAuthority ?? null,
      supply: parsed.supply ?? null,
      decimals: parsed.decimals ?? null,
      isInitialized: parsed.isInitialized ?? false,
    };
  } catch {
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
  } catch {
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
  } catch {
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
