import { Connection, PublicKey } from "@solana/web3.js";
import type { ParsedTransactionWithMeta } from "@solana/web3.js";
import type { HolderOwnerConcentration, TokenMetadata } from "@/types";

function getConnection(): Connection {
  const rpc = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
  return new Connection(rpc, "confirmed");
}

class RpcRateLimiter {
  private active = 0;
  private readonly maxConcurrent: number;
  private readonly minIntervalMs: number;
  private lastStartMs = 0;
  private readonly queue: Array<() => void> = [];

  constructor(maxConcurrent = 5, ratePerSecond = 8) {
    this.maxConcurrent = maxConcurrent;
    this.minIntervalMs = Math.floor(1000 / ratePerSecond);
  }

  async run<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    const gap = Date.now() - this.lastStartMs;
    if (gap < this.minIntervalMs) {
      await new Promise((r) => setTimeout(r, this.minIntervalMs - gap));
    }
    this.lastStartMs = Date.now();
    this.active++;
    try {
      let lastErr: unknown;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          return await fn();
        } catch (err: unknown) {
          lastErr = err;
          const is429 =
            err instanceof Error &&
            (err.message.includes("429") ||
              err.message.toLowerCase().includes("rate limit") ||
              err.message.includes("Too Many Requests"));
          if (is429 && attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
            continue;
          }
          throw err;
        }
      }
      throw lastErr;
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }
}

const rpcLimiter = new RpcRateLimiter(5, 8);

export interface RawToken2022Extension {
  extension: string;
  state: Record<string, unknown>;
}

export interface MintAccountInfo {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supply: string | null;
  decimals: number | null;
  isInitialized: boolean;
  program: string; // "spl-token" | "spl-token-2022"
  extensions: RawToken2022Extension[];
}

interface ParsedMintInfo {
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  supply?: string;
  decimals?: number;
  isInitialized?: boolean;
  extensions?: RawToken2022Extension[];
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
    const response = await rpcLimiter.run(() => conn.getParsedAccountInfo(pubkey));

    if (!response.value) {
      return null;
    }

    const data = response.value.data;

    if (!data || typeof data !== "object" || !("parsed" in data)) {
      console.error(
        `[Copycat/Solana] ${mintAddress}: account data was not parsed by RPC.` +
        ` Owner: ${response.value.owner.toBase58()}`
      );
      return null;
    }

    const parsed = data as unknown as ParsedAccountData;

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
      extensions: info.extensions ?? [],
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
    const result = await rpcLimiter.run(() => conn.getTokenLargestAccounts(pubkey));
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

// ── Metaplex metadata PDA ─────────────────────────────────────────────────────

const METAPLEX_PROGRAM_ID_STR = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
const MAX_NAME_LENGTH = 32;
const MAX_SYMBOL_LENGTH = 10;
const MAX_URI_LENGTH = 200;

function readFixedString(buf: Buffer, offset: number, maxLen: number): [string, number] {
  if (offset + 4 > buf.length) return ["", offset + 4 + maxLen];
  const len = buf.readUInt32LE(offset);
  const actual = Math.min(len, maxLen, buf.length - offset - 4);
  const str = buf.slice(offset + 4, offset + 4 + actual).toString("utf8").replace(/\0/g, "").trim();
  return [str, offset + 4 + maxLen];
}

function isSafeHttpsUri(uri: string): boolean {
  if (!uri.startsWith("https://")) return false;
  try {
    const url = new URL(uri);
    const h = url.hostname.toLowerCase();
    if (!h.includes(".")) return false;
    if (/^(localhost|127\.|0\.0\.0\.|::1$|169\.254\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

function normalizeMetadataUri(raw: string): string | null {
  if (raw.startsWith("https://")) return raw;
  if (raw.startsWith("ipfs://")) {
    const hash = raw.slice(7);
    return `https://ipfs.io/ipfs/${hash}`;
  }
  if (raw.startsWith("ar://")) {
    const hash = raw.slice(5);
    return `https://arweave.net/${hash}`;
  }
  return null;
}

async function checkUriReachable(rawUri: string): Promise<boolean> {
  const normalized = normalizeMetadataUri(rawUri);
  if (!normalized) {
    console.info(`[Copycat/URI] blocked — no https form for: ${rawUri}`);
    return false;
  }
  if (!isSafeHttpsUri(normalized)) {
    console.info(`[Copycat/URI] blocked by SSRF rules: ${normalized} (raw: ${rawUri})`);
    return false;
  }

  let current = normalized;
  for (let hop = 0; hop < 3; hop++) {
    if (!isSafeHttpsUri(current)) {
      console.info(`[Copycat/URI] redirect to unsafe URI blocked: ${current}`);
      return false;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5_000);
      const res: Response = await fetch(current, { signal: ctrl.signal, method: "HEAD", redirect: "manual" });
      clearTimeout(timer);
      if (res.ok) return true;
      if (res.status >= 300 && res.status < 400) {
        const loc: string | null = res.headers.get("location");
        if (!loc) {
          console.info(`[Copycat/URI] redirect with no Location header: ${current} → ${res.status}`);
          return false;
        }
        try { current = new URL(loc, current).href; } catch {
          console.info(`[Copycat/URI] invalid redirect Location: ${loc}`);
          return false;
        }
        continue;
      }
      console.info(`[Copycat/URI] unreachable: ${current} → HTTP ${res.status} (raw: ${rawUri})`);
      return false;
    } catch (err) {
      const reason = err instanceof Error ? (err.name === "AbortError" ? "timeout" : err.message) : String(err);
      console.info(`[Copycat/URI] fetch failed: ${current} — ${reason} (raw: ${rawUri})`);
      return false;
    }
  }
  console.info(`[Copycat/URI] too many redirects: ${rawUri}`);
  return false;
}

export async function getMetaplexMetadata(mintAddress: string): Promise<TokenMetadata | null> {
  try {
    const METAPLEX_PROGRAM_ID = new PublicKey(METAPLEX_PROGRAM_ID_STR);
    const mintPubkey = new PublicKey(mintAddress);

    const [metadataPDA] = await PublicKey.findProgramAddress(
      [
        Buffer.from("metadata"),
        Buffer.from(METAPLEX_PROGRAM_ID.toBytes()),
        Buffer.from(mintPubkey.toBytes()),
      ],
      METAPLEX_PROGRAM_ID
    );

    const conn = getConnection();
    const accountInfo = await rpcLimiter.run(() => conn.getAccountInfo(metadataPDA));
    if (!accountInfo?.data || accountInfo.data.length < 1) return null;

    const data = Buffer.from(accountInfo.data);

    // key byte must be 4 (MetadataV1)
    if (data[0] !== 4) return null;

    // updateAuthority at offset 1 (32 bytes)
    const updateAuthority = new PublicKey(data.slice(1, 33)).toBase58();

    // skip mint (32 bytes at offset 33); name starts at offset 65
    let offset = 65;
    let name: string, symbol: string, uri: string;
    [name, offset] = readFixedString(data, offset, MAX_NAME_LENGTH);
    [symbol, offset] = readFixedString(data, offset, MAX_SYMBOL_LENGTH);
    [uri, offset] = readFixedString(data, offset, MAX_URI_LENGTH);

    // seller_fee_basis_points: 2 bytes
    offset += 2;

    // creators: 1 byte option
    if (offset < data.length && data[offset] === 1) {
      offset += 1;
      if (offset + 4 <= data.length) {
        const count = data.readUInt32LE(offset);
        offset += 4 + count * 34; // 32 (address) + 1 (verified) + 1 (share)
      }
    } else {
      offset += 1;
    }

    // primary_sale_happened: 1 byte
    offset += 1;

    // is_mutable: 1 byte
    const isMutable = offset < data.length ? data[offset] === 1 : true;

    const uriReachable = uri ? await checkUriReachable(uri) : null;

    return {
      updateAuthority,
      isMutable,
      name: name || null,
      symbol: symbol || null,
      uri: uri || null,
      uriReachable,
      source: "metaplex",
    };
  } catch (err) {
    console.error(`[Copycat/Solana] getMetaplexMetadata failed for ${mintAddress}:`, err);
    return null;
  }
}

// ── Holder owner concentration ────────────────────────────────────────────────

const BURN_ADDRESS = "1nc1nerator11111111111111111111111111111111";

// On-curve DEX programs whose vaults we exclude from the wallet-owner list
const KNOWN_DEX_PROGRAMS = new Set([
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8", // Raydium AMM v4
  "CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK", // Raydium CLMM
  "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C", // Raydium CPMM
  "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc",  // Orca Whirlpool
  "9W959DqEETiGZocYWCQPaJ6sBmUzgfxXfqGeTEdp3aQP", // Orca v1
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",  // Jupiter Aggregator v6
  "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo",  // Meteora DLMM
  "Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EkSX2zQS", // Meteora dynamic AMM
  "MERLuDFBMmsHnsBPZw2sDQZHvXFMwp8EdjudcU2pgJto",  // Mercurial
  "srmqPvymJeFKQ4zGQed1GFppgkRHL9kaELCbyksJtPX",   // Serum DEX v3
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P",   // pump.fun bonding curve program
]);

function isOwnerPDA(owner: string): boolean {
  try {
    return !PublicKey.isOnCurve(new PublicKey(owner).toBytes());
  } catch {
    return false;
  }
}

interface ParsedTokenAccountInfo {
  program: string;
  parsed: { type: string; info: { owner?: string; mint?: string } };
}

export async function getHolderOwners(
  holders: LargestHolder[],
  supply: string | null,
  knownPoolAddresses?: Set<string>,
): Promise<HolderOwnerConcentration | null> {
  if (holders.length === 0 || !supply) return null;

  let totalSupply: bigint;
  try {
    totalSupply = BigInt(supply);
    if (totalSupply === BigInt(0)) return null;
  } catch {
    return null;
  }

  const conn = getConnection();
  const pubkeys = holders.map((h) => new PublicKey(h.address));

  let accountInfos: unknown[];
  try {
    const res = await rpcLimiter.run(() => conn.getMultipleParsedAccounts(pubkeys));
    accountInfos = res.value as unknown[];
  } catch (err) {
    console.error("[Copycat/Solana] getHolderOwners batch fetch failed:", err);
    return null;
  }

  // Three-way classification:
  // walletMap        → on-curve, not known DEX/pool
  // programMap       → known DEX program OR matches a known pool address
  // unknownProgramMap → off-curve PDA, not matching known DEX/pool
  const walletMap = new Map<string, bigint>();
  const programMap = new Map<string, bigint>();
  const unknownProgramMap = new Map<string, bigint>();

  for (let i = 0; i < holders.length; i++) {
    const holder = holders[i];
    const info = accountInfos![i] as { data?: unknown } | null | undefined;
    if (!info) continue;

    const data = info.data;
    if (!data || typeof data !== "object" || !("parsed" in data)) continue;

    const parsed = data as unknown as ParsedTokenAccountInfo;
    if (parsed.parsed?.type !== "account") continue;

    const owner = parsed.parsed.info?.owner;
    if (!owner) continue;

    if (owner === BURN_ADDRESS || holder.address === BURN_ADDRESS) continue;

    let amount: bigint;
    try { amount = BigInt(holder.amount); } catch { continue; }
    if (amount === BigInt(0)) continue;

    const isKnownDex = KNOWN_DEX_PROGRAMS.has(owner);
    const isKnownPool =
      (knownPoolAddresses?.has(holder.address) ?? false) ||
      (knownPoolAddresses?.has(owner) ?? false);

    if (isKnownDex || isKnownPool) {
      programMap.set(owner, (programMap.get(owner) ?? BigInt(0)) + amount);
    } else if (isOwnerPDA(owner)) {
      unknownProgramMap.set(owner, (unknownProgramMap.get(owner) ?? BigInt(0)) + amount);
    } else {
      walletMap.set(owner, (walletMap.get(owner) ?? BigInt(0)) + amount);
    }
  }

  const pct = (amount: bigint) =>
    Math.round((Number((amount * BigInt(10000)) / totalSupply)) / 100 * 10) / 10;

  const sorted = Array.from(walletMap.entries())
    .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
    .map(([owner, amount]) => ({ owner, percentage: pct(amount), isProgram: false }));

  const programVaults = Array.from(programMap.entries())
    .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
    .map(([owner, amount]) => ({ owner, percentage: pct(amount), isProgram: true }));

  const unknownProgramsSorted = Array.from(unknownProgramMap.entries())
    .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
    .map(([owner, amount]) => ({
      owner,
      percentage: pct(amount),
      isProgram: true,
      label: "program-controlled (may be a multisig, vesting or locker)",
    }));

  const top5Share = Math.round(sorted.slice(0, 5).reduce((s, o) => s + o.percentage, 0) * 10) / 10;
  const walletShare = Math.round(sorted.slice(0, 10).reduce((s, o) => s + o.percentage, 0) * 10) / 10;
  const unknownShare = Math.round(unknownProgramsSorted.reduce((s, o) => s + o.percentage, 0) * 10) / 10;
  const combinedShare = Math.round((walletShare + unknownShare) * 10) / 10;

  return {
    top5Share,
    top10Share: walletShare,
    walletShare,
    combinedShare,
    largestOwner: sorted[0] ?? null,
    owners: sorted.slice(0, 10),
    programVaults,
    unknownPrograms: unknownProgramsSorted.slice(0, 10),
    note: "Based on the 20 largest token accounts",
  };
}

// ── Wallet tokens ─────────────────────────────────────────────────────────────

export interface WalletToken {
  mint: string;
  balance: number;
  decimals: number;
}

export async function getWalletTokens(walletAddress: string): Promise<WalletToken[]> {
  try {
    const conn = getConnection();
    const pubkey = new PublicKey(walletAddress);

    const [splResult, t22Result] = await Promise.allSettled([
      rpcLimiter.run(() =>
        conn.getParsedTokenAccountsByOwner(pubkey, {
          programId: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
        })
      ),
      rpcLimiter.run(() =>
        conn.getParsedTokenAccountsByOwner(pubkey, {
          programId: new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"),
        })
      ),
    ]);

    const splAccounts = splResult.status === "fulfilled" ? splResult.value.value : [];
    const t22Accounts = t22Result.status === "fulfilled" ? t22Result.value.value : [];

    const seenMints = new Set<string>();
    const tokens: WalletToken[] = [];

    for (const a of [...splAccounts, ...t22Accounts]) {
      const info = a.account.data.parsed?.info;
      const amount = info?.tokenAmount;
      const mint = info?.mint as string | undefined;
      if (!mint || seenMints.has(mint)) continue;

      const decimals: number = amount?.decimals ?? 0;
      const rawAmount: number = parseInt(amount?.amount ?? "0", 10);
      const balance: number = amount?.uiAmount ?? 0;

      if (balance <= 0) continue;
      // Skip NFTs: 0 decimals and exactly 1 raw token
      if (decimals === 0 && rawAmount === 1) continue;

      seenMints.add(mint);
      tokens.push({ mint, balance, decimals });
    }

    return tokens.sort((a, b) => b.balance - a.balance);
  } catch (err) {
    console.error("[Copycat/Solana] getWalletTokens failed:", err);
    return [];
  }
}

// ── Batch mint account lookup ─────────────────────────────────────────────────

export async function batchGetMintAccounts(
  mints: string[]
): Promise<Map<string, MintAccountInfo | null>> {
  const result = new Map<string, MintAccountInfo | null>();
  if (mints.length === 0) return result;

  // Build valid pubkeys; track alignment with mints array
  const indexed: { mint: string; pubkey: PublicKey }[] = [];
  for (const mint of mints) {
    try {
      indexed.push({ mint, pubkey: new PublicKey(mint) });
    } catch {
      result.set(mint, null);
    }
  }
  if (indexed.length === 0) return result;

  const conn = getConnection();
  const pubkeys = indexed.map(({ pubkey }) => pubkey);

  try {
    const res = await rpcLimiter.run(() => conn.getMultipleParsedAccounts(pubkeys));

    for (let i = 0; i < indexed.length; i++) {
      const { mint } = indexed[i];
      const info = res.value[i] as { data?: unknown } | null | undefined;

      if (!info?.data || typeof info.data !== "object" || !("parsed" in info.data)) {
        result.set(mint, null);
        continue;
      }

      const parsed = info.data as unknown as ParsedAccountData;
      if (parsed.parsed?.type !== "mint") {
        result.set(mint, null);
        continue;
      }

      const mintData = parsed.parsed.info;
      result.set(mint, {
        mintAuthority: mintData.mintAuthority ?? null,
        freezeAuthority: mintData.freezeAuthority ?? null,
        supply: mintData.supply ?? null,
        decimals: mintData.decimals ?? null,
        isInitialized: mintData.isInitialized ?? false,
        program: parsed.program,
        extensions: mintData.extensions ?? [],
      });
    }
  } catch (err) {
    console.error("[Copycat/Solana] batchGetMintAccounts failed:", err);
    for (const { mint } of indexed) {
      if (!result.has(mint)) result.set(mint, null);
    }
  }

  return result;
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
    const info = await rpcLimiter.run(() => conn.getParsedAccountInfo(pubkey));

    if (!info.value) return { kind: "not-found" };

    const owner = info.value.owner.toBase58();
    const data = info.value.data;

    if (typeof data === "object" && "parsed" in data) {
      const parsed = data as unknown as { program: string; parsed: { type: string } };
      if (parsed.parsed?.type === "mint") return { kind: "mint" };
      if (parsed.parsed?.type === "account") {
        return { kind: "token-account", detail: `owned by ${owner.slice(0, 8)}…` };
      }
    }

    if (address === SYSTEM_PROGRAM) return { kind: "program" };
    if (owner === BPF_LOADER || owner === "BPFLoader2111111111111111111111111111111111") return { kind: "program" };
    if (owner === TOKEN_PROGRAM || owner === TOKEN_2022_PROGRAM) return { kind: "token-account", detail: `owned by ${owner.slice(0, 8)}…` };

    if (owner === SYSTEM_PROGRAM && !info.value.executable) return { kind: "wallet" };
    if (info.value.executable) return { kind: "program" };

    return { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

// ── Creator investigation helpers ─────────────────────────────────────────────

export interface SignatureEntry {
  signature: string;
  blockTime: number | null;
  slot: number;
}

export async function getSignaturesPage(
  address: string,
  before?: string,
  limit = 1000
): Promise<SignatureEntry[]> {
  try {
    const conn = getConnection();
    const pubkey = new PublicKey(address);
    const sigs = await rpcLimiter.run(() =>
      conn.getSignaturesForAddress(pubkey, { before, limit })
    );
    return sigs.map((s) => ({
      signature: s.signature,
      // blockTime may be bigint (web3.js v3) or number (v1) — normalise to seconds
      blockTime: s.blockTime != null ? Number(s.blockTime) : null,
      slot: s.slot != null ? Number(s.slot) : 0,
    }));
  } catch (err) {
    console.error(`[Copycat/Solana] getSignaturesPage failed for ${address}:`, err);
    return [];
  }
}

export async function batchGetParsedTransactions(
  signatures: string[]
): Promise<(ParsedTransactionWithMeta | null)[]> {
  if (signatures.length === 0) return [];
  const conn = getConnection();
  const BATCH = 25;
  const results: (ParsedTransactionWithMeta | null)[] = [];

  for (let i = 0; i < signatures.length; i += BATCH) {
    const batch = signatures.slice(i, i + BATCH);
    try {
      const txs = await rpcLimiter.run(() =>
        conn.getParsedTransactions(batch, { maxSupportedTransactionVersion: 0 })
      );
      results.push(...txs);
    } catch (err) {
      console.error(`[Copycat/Solana] batchGetParsedTransactions batch failed:`, err);
      results.push(...new Array<null>(batch.length).fill(null));
    }
  }
  return results;
}

export async function getOwnerTokenBalance(
  ownerAddress: string,
  mintAddress: string
): Promise<{ rawAmount: bigint; decimals: number } | null> {
  try {
    const conn = getConnection();
    const ownerPubkey = new PublicKey(ownerAddress);
    const mintPubkey = new PublicKey(mintAddress);
    const result = await rpcLimiter.run(() =>
      conn.getParsedTokenAccountsByOwner(ownerPubkey, { mint: mintPubkey })
    );
    let total = BigInt(0);
    let decimals = 0;
    for (const { account } of result.value) {
      const info = (account.data as unknown as { parsed?: { info?: { tokenAmount?: { amount: string; decimals: number } } } }).parsed?.info;
      if (!info?.tokenAmount) continue;
      total += BigInt(info.tokenAmount.amount);
      decimals = info.tokenAmount.decimals;
    }
    return { rawAmount: total, decimals };
  } catch (err) {
    console.error(`[Copycat/Solana] getOwnerTokenBalance failed:`, err);
    return null;
  }
}
