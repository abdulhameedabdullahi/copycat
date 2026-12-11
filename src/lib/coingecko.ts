import { cache } from "./cache";
import { THRESHOLDS } from "@/config/thresholds";

const BASE = "https://pro-api.coingecko.com/api/v3";
const ONCHAIN_BASE = "https://pro-api.coingecko.com/api/v3/onchain";

function headers() {
  return {
    "x-cg-pro-api-key": process.env.COINGECKO_API_KEY ?? "",
    "Content-Type": "application/json",
  };
}

const CG_TIMEOUT_MS = 8_000;

async function cgFetch<T>(url: string): Promise<T | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CG_TIMEOUT_MS);
    try {
      const res = await fetch(url, { headers: headers(), signal: controller.signal });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) {
        if (attempt === 0) {
          const retryAfter = res.headers.get("Retry-After");
          const delay = retryAfter ? Math.min(parseInt(retryAfter) * 1000, 5_000) : 2_000;
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        return null;
      }
      if (!res.ok) return null;
      return res.json() as Promise<T>;
    } catch {
      clearTimeout(timer);
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 1_000));
        continue;
      }
      return null;
    }
  }
  return null;
}

// ── Coin list ────────────────────────────────────────────────────────────────

export interface CoinListEntry {
  id: string;
  symbol: string;
  name: string;
  platforms: Record<string, string>;
}

export async function getCoinList(): Promise<CoinListEntry[]> {
  const cached = cache.get<CoinListEntry[]>("coingecko:coin_list");
  if (cached) return cached;

  const data = await cgFetch<CoinListEntry[]>(
    `${BASE}/coins/list?include_platform=true`
  );
  if (!data) return [];

  cache.set("coingecko:coin_list", data, THRESHOLDS.cache.coinList);
  return data;
}

// Global top-N coins by market cap — used for notability gate in identity checks.
export interface NotableCoin {
  id: string;
  rank: number;
  marketCap: number;
}

export async function getNotableCoins(): Promise<Map<string, NotableCoin>> {
  const key = "coingecko:notable_coins";
  const cached = cache.get<[string, NotableCoin][]>(key);
  if (cached) return new Map(cached);

  const data = await cgFetch<Array<{ id: string; market_cap_rank: number; market_cap: number }>>(
    `${BASE}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&sparkline=false`
  );
  if (!data || data.length === 0) return new Map();

  const map = new Map<string, NotableCoin>();
  for (const c of data) {
    if (!c.id) continue;
    const rank = c.market_cap_rank ?? 9999;
    const marketCap = c.market_cap ?? 0;
    if (rank <= 300 || marketCap >= 10_000_000) {
      map.set(c.id, { id: c.id, rank, marketCap });
    }
  }

  cache.set(key, [...map.entries()], THRESHOLDS.cache.coinList);
  return map;
}

// Top-N Solana tokens by market cap — used for name-brand and edit-distance matching.
// Returns a Set of CoinGecko IDs. Cached 1 hour.
export async function getTopSolanaCoins(n: number): Promise<Set<string>> {
  const key = `coingecko:top_solana_${n}`;
  const cached = cache.get<string[]>(key);
  if (cached) return new Set(cached);

  const data = await cgFetch<Array<{ id: string }>>(
    `${BASE}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${Math.min(n, 250)}&category=solana-ecosystem`
  );
  if (!data || data.length === 0) return new Set();

  const ids = data.map((c) => c.id);
  cache.set(key, ids, THRESHOLDS.cache.coinList);
  return new Set(ids);
}

// ── Search ───────────────────────────────────────────────────────────────────

export interface SearchResult {
  id: string;
  name: string;
  symbol: string;
  thumb: string | null;
}

export async function searchCoins(query: string): Promise<SearchResult[]> {
  const data = await cgFetch<{ coins: SearchResult[] }>(
    `${BASE}/search?query=${encodeURIComponent(query)}`
  );
  return data?.coins ?? [];
}

// ── Onchain token data ───────────────────────────────────────────────────────

export interface OnchainToken {
  data?: {
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      image_url?: string;
      price_usd?: string;
      fdv_usd?: string;
      market_cap_usd?: string;
      total_reserve_in_usd?: string;
      volume_usd?: { h24?: string };
    };
  };
}

export async function getOnchainToken(mintAddress: string): Promise<OnchainToken | null> {
  return cgFetch<OnchainToken>(
    `${ONCHAIN_BASE}/networks/solana/tokens/${mintAddress}`
  );
}

export type OnchainTokenAttrs = NonNullable<NonNullable<OnchainToken["data"]>["attributes"]>;

export async function getOnchainTokenMulti(
  mints: string[]
): Promise<Map<string, OnchainTokenAttrs>> {
  const map = new Map<string, OnchainTokenAttrs>();
  if (mints.length === 0) return map;

  const addresses = mints.join(",");
  const data = await cgFetch<{ data?: Array<{ id?: string; attributes?: OnchainTokenAttrs }> }>(
    `${ONCHAIN_BASE}/networks/solana/tokens/multi/${addresses}`
  );

  // GeckoTerminal may lowercase addresses in the `id` field (Ethereum-style normalization).
  // Build a case-insensitive intermediate map, then re-key with the original sent addresses
  // so callers can always look up by the exact address they passed in.
  const lowerToAttrs = new Map<string, OnchainTokenAttrs>();
  for (const item of data?.data ?? []) {
    const id = item.id ?? "";
    const idMint = id.startsWith("solana_") ? id.slice(7) : id;
    // attributes.address is the canonical on-chain value and takes precedence over parsed id
    const attrMint = item.attributes?.address ?? "";
    const resolvedMint = attrMint || idMint;
    if (resolvedMint && item.attributes) {
      lowerToAttrs.set(resolvedMint.toLowerCase(), item.attributes);
    }
  }

  for (const sentMint of mints) {
    const attrs = lowerToAttrs.get(sentMint.toLowerCase());
    if (attrs) map.set(sentMint, attrs);
  }

  return map;
}

// ── Token security info ──────────────────────────────────────────────────────

export interface TokenSecurityInfo {
  data?: {
    attributes?: {
      mint_authority?: string | null;
      freeze_authority?: string | null;
      top_holders?: Array<{ percentage: number }>;
      // CoinGecko may return boolean or string ("yes" / "no" / "unknown")
      is_honeypot?: boolean | string | null;
    };
  };
}

export async function getTokenSecurityInfo(mintAddress: string): Promise<TokenSecurityInfo | null> {
  return cgFetch<TokenSecurityInfo>(
    `${ONCHAIN_BASE}/networks/solana/tokens/${mintAddress}/info`
  );
}

// ── Pools ────────────────────────────────────────────────────────────────────

export interface PoolEntry {
  id?: string;
  attributes?: {
    name?: string;
    address?: string;
    base_token_price_usd?: string;
    quote_token_price_usd?: string;
    reserve_in_usd?: string;
    fdv_usd?: string;
    market_cap_usd?: string;
    pool_created_at?: string;
    volume_usd?: { h24?: string; h1?: string; m5?: string };
    transactions?: {
      h24?: { buys?: number; sells?: number; buyers?: number; sellers?: number };
    };
  };
  relationships?: {
    dex?: { data?: { id?: string } };
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
  };
}

export interface PoolData {
  data?: PoolEntry[];
}

export function getPoolAddress(pool: PoolEntry): string | null {
  if (pool.attributes?.address) return pool.attributes.address;
  if (pool.id?.startsWith("solana_")) return pool.id.slice(7);
  return null;
}

export async function getTokenPools(mintAddress: string): Promise<PoolData | null> {
  return cgFetch<PoolData>(
    `${ONCHAIN_BASE}/networks/solana/tokens/${mintAddress}/pools`
  );
}

// Trusted Solana mint addresses – always accepted as a pool partner regardless of coin-list coverage.
const ALWAYS_TRUSTED = new Set([
  "So11111111111111111111111111111111111111112",    // wSOL / native SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
].map((s) => s.toLowerCase()));

/** Build a Set of verified lowercase Solana mint addresses from the CoinGecko coin list. */
export function buildVerifiedMints(coinList: CoinListEntry[]): Set<string> {
  const set = new Set<string>(ALWAYS_TRUSTED);
  for (const c of coinList) {
    const sol = c.platforms?.["solana"];
    if (sol) set.add(sol.toLowerCase());
  }
  return set;
}

export interface ExcludedPool {
  name: string;
  dex: string;
  liquidityUsd: number;
  reason: string;
}

export interface PoolFilterResult {
  valid: PoolEntry[];
  excluded: ExcludedPool[];
}

/**
 * Filter out fake/inflated pools and return valid pools (top 10 by 24h volume) + excluded list.
 *
 * A pool is excluded when ANY of the following hold:
 *   (a) The partner token is not in the CoinGecko coin list (and not SOL/USDC/USDT)
 *   (b) Reserve > 50× 24h volume on a pool younger than 30 days
 *   (c) Reserve > 2× scanned token's market cap or FDV (if known)
 *   (d) Reserve > $100k but 24h volume < 0.1% of reserve (any age, any pair)
 */
export function getTopPools(
  pools: PoolData | null,
  options?: {
    scannedMint?: string;
    verifiedMints?: Set<string>;
    scannedMarketCapUsd?: number;
    scannedFdvUsd?: number;
  }
): PoolFilterResult {
  const all = pools?.data ?? [];
  if (all.length === 0) return { valid: [], excluded: [] };

  const now = Date.now();
  const { scannedMint, verifiedMints, scannedMarketCapUsd, scannedFdvUsd } = options ?? {};

  const valid: PoolEntry[] = [];
  const excluded: ExcludedPool[] = [];

  for (const p of all) {
    const reserve = parseFloat(p.attributes?.reserve_in_usd ?? "0") || 0;
    const volume24h = parseFloat(p.attributes?.volume_usd?.h24 ?? "0") || 0;
    const createdAt = p.attributes?.pool_created_at;
    const ageMs = createdAt ? now - new Date(createdAt).getTime() : Infinity;
    const ageDays = ageMs === Infinity ? null : ageMs / 86_400_000;
    const isOldPool = ageDays !== null && ageDays > 30;
    const name = p.attributes?.name ?? "Unknown";
    const dex = p.relationships?.dex?.data?.id ?? "";

    // ── Filter (a): partner token must be in CoinGecko coin list ────────────
    if (verifiedMints && scannedMint) {
      const baseId = p.relationships?.base_token?.data?.id ?? null;
      const quoteId = p.relationships?.quote_token?.data?.id ?? null;
      const baseMint = baseId?.startsWith("solana_") ? baseId.slice(7) : (baseId ?? null);
      const quoteMint = quoteId?.startsWith("solana_") ? quoteId.slice(7) : (quoteId ?? null);

      const scannedLower = scannedMint.toLowerCase();
      const otherMint =
        baseMint?.toLowerCase() === scannedLower ? quoteMint :
        quoteMint?.toLowerCase() === scannedLower ? baseMint :
        quoteMint; // fallback: treat quote as other if neither matches

      if (!otherMint || !verifiedMints.has(otherMint.toLowerCase())) {
        excluded.push({ name, dex, liquidityUsd: reserve, reason: "Paired with unlisted token" });
        continue;
      }
    }

    // ── Filter (d): near-zero vol/reserve — fake liquidity (any age, any pair) ─
    if (reserve > 100_000 && volume24h < reserve * 0.001) {
      const pct = volume24h > 0 ? ((volume24h / reserve) * 100).toFixed(3) : "0";
      excluded.push({ name, dex, liquidityUsd: reserve, reason: `${pct}% vol/reserve (near-zero activity)` });
      continue;
    }

    // ── Filter (b): reserve ≤ 50× 24h volume (new pools only) ──────────────
    if (!isOldPool) {
      if (volume24h === 0 && reserve > 1_000_000) {
        excluded.push({ name, dex, liquidityUsd: reserve, reason: "No trading activity" });
        continue;
      }
      if (volume24h > 0 && reserve > 50 * volume24h) {
        const ratio = Math.round(reserve / volume24h);
        excluded.push({ name, dex, liquidityUsd: reserve, reason: `Reserve is ${ratio}× 24h volume` });
        continue;
      }
    }

    // ── Filter (c): reserve ≤ 2× token valuation (market cap, then FDV) ────
    const valuation = (scannedMarketCapUsd && scannedMarketCapUsd > 0 ? scannedMarketCapUsd : 0)
      || (scannedFdvUsd && scannedFdvUsd > 0 ? scannedFdvUsd : 0);
    if (valuation > 0 && reserve > 2 * valuation) {
      excluded.push({ name, dex, liquidityUsd: reserve, reason: "Reserve exceeds 2× token valuation" });
      continue;
    }

    valid.push(p);
  }

  valid.sort((a, b) => {
    const va = parseFloat(a.attributes?.volume_usd?.h24 ?? "0") || 0;
    const vb = parseFloat(b.attributes?.volume_usd?.h24 ?? "0") || 0;
    return vb - va;
  });

  return { valid: valid.slice(0, 10), excluded };
}

// ── Trades ───────────────────────────────────────────────────────────────────

export interface TradeEntry {
  id?: string;
  attributes?: {
    block_timestamp?: string;
    kind?: string;
    volume_in_usd?: string;
    from_token_amount?: string;
    to_token_amount?: string;
    tx_from_address?: string;
    tx_hash?: string;
  };
}

export interface TradeData {
  data?: TradeEntry[];
}

export async function getPoolTrades(poolAddress: string): Promise<TradeData | null> {
  return cgFetch<TradeData>(
    `${ONCHAIN_BASE}/networks/solana/pools/${poolAddress}/trades`
  );
}
