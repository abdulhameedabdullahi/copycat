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

async function cgFetch<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: headers() });
    if (!res.ok) return null;
    return res.json() as Promise<T>;
  } catch {
    return null;
  }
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

export interface PoolData {
  data?: Array<{
    attributes?: {
      reserve_in_usd?: string;
      pool_created_at?: string;
      volume_usd?: { h24?: string };
      transactions?: {
        h24?: { buys?: number; sells?: number };
      };
    };
  }>;
}

export async function getTokenPools(mintAddress: string): Promise<PoolData | null> {
  return cgFetch<PoolData>(
    `${ONCHAIN_BASE}/networks/solana/tokens/${mintAddress}/pools`
  );
}
