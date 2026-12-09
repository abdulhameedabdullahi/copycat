import { getCoinList, getTopSolanaCoins, getNotableCoins, searchCoins, type CoinListEntry, type SearchResult, type NotableCoin } from "./coingecko";
import type { IdentityVerdict } from "@/types";

export interface LookalikChar {
  original: string;
  normalized: string;
  position: number;
  field: "name" | "symbol";
}

export interface IdentityResult {
  verdict: IdentityVerdict;
  verdictDetails: string;
  listedCoin: {
    id: string;
    name: string;
    symbol: string;
    thumb: string | null;
    officialMint: string | null;
  } | null;
  lookalikesFound: LookalikChar[] | null;
  infoMatch: { name: string; symbol: string; hasSolanaListing: boolean } | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function normalize(s: string): string {
  return s.toLowerCase().trim();
}

// Levenshtein distance, bails out early once dist > maxDist.
function levenshtein(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const n = b.length;
  let row = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i;
    let rowMin = prev;
    for (let j = 1; j <= n; j++) {
      const val = a[i - 1] === b[j - 1] ? row[j - 1] : 1 + Math.min(row[j - 1], row[j], prev);
      row[j - 1] = prev;
      prev = val;
      if (val < rowMin) rowMin = val;
    }
    row[n] = prev;
    if (rowMin > maxDist) return maxDist + 1;
  }
  return row[n];
}

// True when `brand` (≥4 chars) appears as a whole space-delimited word inside `text`.
function containsBrand(text: string, brand: string): boolean {
  if (brand.length < 4) return false;
  const idx = text.indexOf(brand);
  if (idx === -1) return false;
  const before = idx === 0 || text[idx - 1] === " ";
  const after = idx + brand.length === text.length || text[idx + brand.length] === " ";
  return before && after;
}

// ── Lookalike character normalization ─────────────────────────────────────────

const ZERO_WIDTH_RE = /[​‌‍﻿­⁠᠎͏]/g;

// Map of Unicode lookalike characters → ASCII equivalents.
// Covers: Cyrillic, Greek, digit substitutions.
const LOOKALIKE_MAP: Record<string, string> = {
  // Cyrillic lowercase
  "а": "a", // а
  "е": "e", // е
  "о": "o", // о
  "р": "p", // р
  "с": "c", // с
  "х": "x", // х
  "у": "y", // у
  "і": "i", // і
  "ј": "j", // ј
  // Cyrillic uppercase
  "А": "A", // А
  "Е": "E", // Е
  "О": "O", // О
  "Р": "P", // Р
  "С": "C", // С
  "Х": "X", // Х
  "У": "Y", // У
  "І": "I", // І
  // Greek lowercase
  "ο": "o", // ο (omicron)
  "α": "a", // α (alpha)
  "ρ": "p", // ρ (rho)
  // Greek uppercase
  "Ο": "O", // Ο
  "Α": "A", // Α
  "Ρ": "P", // Ρ
  // Digit lookalikes
  "0": "o",
  "1": "l",
};

function mapLookalike(c: string): string {
  const cp = c.codePointAt(0) ?? 0;
  // Full-width uppercase A-Z (U+FF21–FF3A)
  if (cp >= 0xff21 && cp <= 0xff3a) return String.fromCharCode(cp - 0xff21 + 65);
  // Full-width lowercase a-z (U+FF41–FF5A)
  if (cp >= 0xff41 && cp <= 0xff5a) return String.fromCharCode(cp - 0xff41 + 97);
  return LOOKALIKE_MAP[c] ?? c;
}

function detectLookalikes(text: string, field: "name" | "symbol"): {
  normalized: string;
  found: LookalikChar[];
} {
  // Strip zero-width characters first
  const stripped = text.replace(ZERO_WIDTH_RE, "");
  const found: LookalikChar[] = [];
  let result = "";
  for (let i = 0; i < stripped.length; i++) {
    const c = stripped[i];
    const normed = mapLookalike(c);
    if (normed !== c) {
      found.push({ original: c, normalized: normed, position: i, field });
    }
    result += normed;
  }
  return { normalized: result, found };
}

// ── listingResult / infoResult helpers ───────────────────────────────────────

function listingResult(
  verdict: IdentityVerdict,
  details: string,
  coin: CoinListEntry | SearchResult,
  lookalikesFound: LookalikChar[] | null = null
): IdentityResult {
  const officialMint = (coin as CoinListEntry).platforms?.["solana"] ?? null;
  return {
    verdict,
    verdictDetails: details,
    lookalikesFound: lookalikesFound ?? null,
    listedCoin: {
      id: coin.id,
      name: coin.name,
      symbol: coin.symbol.toUpperCase(),
      thumb: (coin as SearchResult).thumb ?? null,
      officialMint: officialMint || null,
    },
    infoMatch: null,
  };
}

function infoResult(
  coin: CoinListEntry,
  hasSolanaListing: boolean,
  lookalikesFound: LookalikChar[] | null
): IdentityResult {
  return {
    verdict: "unlisted",
    verdictDetails: "No match by address, name, or symbol in CoinGecko's listings. Unlisted does not mean unsafe — proceed with caution.",
    listedCoin: null,
    lookalikesFound,
    infoMatch: { name: coin.name, symbol: coin.symbol.toUpperCase(), hasSolanaListing },
  };
}

function isNotable(id: string, notableCoins: Map<string, NotableCoin>, top200Fallback: Set<string>): boolean {
  // Empty map means the notable-coins call failed — use top-200 Solana coins as fallback
  if (notableCoins.size === 0) return top200Fallback.has(id);
  const data = notableCoins.get(id);
  return !!data && (data.rank <= 300 || data.marketCap >= 10_000_000);
}

// ── Main identity check ───────────────────────────────────────────────────────

export async function checkIdentity(
  mintAddress: string,
  onchainName: string | null,
  onchainSymbol: string | null,
  preloadedCoinList?: CoinListEntry[],
  topSolanaIds?: Set<string>,
  preloadedNotableCoins?: Map<string, NotableCoin>
): Promise<IdentityResult> {
  const coinList = preloadedCoinList ?? (await getCoinList());

  // 1. Exact mint address match → Verified
  const exactMint = coinList.find(
    (c) =>
      c.platforms?.["solana"] &&
      normalize(c.platforms["solana"]) === normalize(mintAddress)
  );
  if (exactMint) {
    return {
      verdict: "verified",
      verdictDetails: `Mint address matches the official CoinGecko listing for ${exactMint.name} (${exactMint.symbol.toUpperCase()}).`,
      listedCoin: {
        id: exactMint.id,
        name: exactMint.name,
        symbol: exactMint.symbol.toUpperCase(),
        thumb: null,
        officialMint: exactMint.platforms["solana"] ?? null,
      },
      lookalikesFound: null,
      infoMatch: null,
    };
  }

  // Notability map — deferred until after the exact-mint check (common verified case returns early)
  const notableCoins = preloadedNotableCoins ?? (await getNotableCoins());

  // Detect lookalike characters in name and symbol before comparison
  const nameLookalike = onchainName ? detectLookalikes(onchainName, "name") : null;
  const symLookalike = onchainSymbol ? detectLookalikes(onchainSymbol, "symbol") : null;
  const allLookalikes: LookalikChar[] = [
    ...(nameLookalike?.found ?? []),
    ...(symLookalike?.found ?? []),
  ];
  const hasLookalikes = allLookalikes.length > 0;

  // Normalized versions for lookalike-aware matching
  const normalizedName = nameLookalike ? normalize(nameLookalike.normalized) : null;
  const normalizedSym = symLookalike ? normalize(symLookalike.normalized) : null;

  const normedName = onchainName ? normalize(onchainName) : null;
  const normedSym = onchainSymbol ? normalize(onchainSymbol) : null;

  // Non-notable match deferred until after steps 3–5 (which are always notable)
  let deferredInfoMatch: IdentityResult | null = null;

  // Top-200 Solana coins — used for brand/edit-distance/lookalike checks AND as notability fallback
  const top200 = topSolanaIds ?? (await getTopSolanaCoins(200));
  const topSolanaCoins = coinList.filter((c) => c.platforms?.["solana"] && top200.has(c.id));

  // 2. Exact name or exact symbol collision (full coin list)
  if (normedName || normedSym) {
    const nameHit = normedName ? coinList.find((c) => normalize(c.name) === normedName) : null;
    const symHit = normedSym ? coinList.find((c) => normalize(c.symbol) === normedSym) : null;
    const collision = nameHit ?? symHit;

    if (collision) {
      const matchKind = nameHit ? "Name" : "Symbol";
      const matched = nameHit ? onchainName! : onchainSymbol!;
      const solAddr = collision.platforms?.["solana"] ?? null;

      if (isNotable(collision.id, notableCoins, top200)) {
        if (solAddr) {
          return listingResult(
            "possible_impersonator",
            `${matchKind} "${matched}" is an exact match for ${collision.name} (${collision.symbol.toUpperCase()}) — official Solana mint differs (${solAddr.slice(0, 8)}…).`,
            collision,
            hasLookalikes ? allLookalikes : null
          );
        }
        return listingResult(
          "possible_impersonator",
          `${matchKind} matches ${collision.name} (${collision.symbol.toUpperCase()}), which has no listed Solana address.`,
          collision,
          hasLookalikes ? allLookalikes : null
        );
      } else {
        // Not notable — store as info finding and continue checking steps 3–5
        deferredInfoMatch = infoResult(collision, !!solAddr, hasLookalikes ? allLookalikes : null);
      }
    }
  }

  // 3. Name contains a top-200 brand name or symbol (≥4 chars, whole-word)
  if (normedName) {
    for (const coin of topSolanaCoins) {
      const coinNameNorm = normalize(coin.name);
      const coinSymNorm = normalize(coin.symbol);
      const hitName = containsBrand(normedName, coinNameNorm);
      const hitSym = coin.symbol.length >= 4 && containsBrand(normedName, coinSymNorm);
      if (hitName || hitSym) {
        const brand = hitName ? coin.name : coin.symbol.toUpperCase();
        const solAddr = coin.platforms["solana"]!;
        return listingResult(
          "possible_impersonator",
          `Name contains brand "${brand}" — official ${coin.name} (${coin.symbol.toUpperCase()}) mint: ${solAddr.slice(0, 8)}….`,
          coin,
          hasLookalikes ? allLookalikes : null
        );
      }
    }
  }

  // 4. Edit-distance on symbol (onchain symbol ≥5 chars, top-200 Solana only, dist = 1)
  if (normedSym && normedSym.length >= 5) {
    for (const coin of topSolanaCoins) {
      const coinSym = normalize(coin.symbol);
      if (coinSym === normedSym) continue;
      if (levenshtein(normedSym, coinSym, 1) === 1) {
        const solAddr = coin.platforms["solana"]!;
        return listingResult(
          "possible_impersonator",
          `Symbol "${onchainSymbol}" differs by one character from "${coin.symbol.toUpperCase()}" (${coin.name}) — official mint: ${solAddr.slice(0, 8)}….`,
          coin,
          hasLookalikes ? allLookalikes : null
        );
      }
    }
  }

  // 5. Lookalike-normalized re-check against top-200 (exact match after normalization = stronger verdict)
  if (hasLookalikes && (normalizedName || normalizedSym)) {
    const normNameHit = normalizedName
      ? topSolanaCoins.find((c) => normalize(c.name) === normalizedName)
      : null;
    const normSymHit = normalizedSym
      ? topSolanaCoins.find((c) => normalize(c.symbol) === normalizedSym)
      : null;
    const lookalikeCoin = normNameHit ?? normSymHit;

    if (lookalikeCoin) {
      const solAddr = lookalikeCoin.platforms["solana"]!;
      const displayField = normNameHit ? onchainName! : onchainSymbol!;
      const realSymbol = lookalikeCoin.symbol.toUpperCase();
      return listingResult(
        "possible_impersonator",
        `Looks like ${lookalikeCoin.name} (${realSymbol}) but contains lookalike characters — official mint: ${solAddr.slice(0, 8)}….`,
        lookalikeCoin,
        allLookalikes
      );
    }
  }

  // 6. CoinGecko search fallback (name or symbol hit)
  const searchQuery = onchainSymbol ?? onchainName;
  if (searchQuery) {
    const results: SearchResult[] = await searchCoins(searchQuery);
    const hit = results.find(
      (r) =>
        normalize(r.symbol) === normedSym || normalize(r.name) === normedName
    );

    if (hit) {
      const inList = coinList.find((c) => c.id === hit.id);
      const solAddr = inList?.platforms?.["solana"] ?? null;

      if (isNotable(hit.id, notableCoins, top200)) {
        if (solAddr) {
          return listingResult(
            "possible_impersonator",
            `Uses the name or symbol of ${hit.name} (${hit.symbol.toUpperCase()}) — official Solana contract differs (${solAddr.slice(0, 8)}…).`,
            hit,
            hasLookalikes ? allLookalikes : null
          );
        }
        if (inList) {
          return listingResult(
            "possible_impersonator",
            `Name or symbol matches ${hit.name} (${hit.symbol.toUpperCase()}), which has no listed Solana address.`,
            hit,
            hasLookalikes ? allLookalikes : null
          );
        }
      } else if (!deferredInfoMatch && inList) {
        deferredInfoMatch = infoResult(inList, !!solAddr, hasLookalikes ? allLookalikes : null);
      }
    }
  }

  // Return non-notable info match if any (steps 3–5 found nothing notable)
  if (deferredInfoMatch) return deferredInfoMatch;

  // 7. No match — unlisted. Still report lookalikes as a warning if found.
  return {
    verdict: "unlisted",
    verdictDetails:
      "No match by address, name, or symbol in CoinGecko's listings. Unlisted does not mean unsafe — proceed with caution.",
    listedCoin: null,
    lookalikesFound: hasLookalikes ? allLookalikes : null,
    infoMatch: null,
  };
}

// Address match is conclusive — name/symbol mismatches on verified tokens must never downgrade.
export function detectConflict(
  identityResult: IdentityResult,
  _onchainName: string | null,
  _onchainSymbol: string | null
): IdentityResult {
  return identityResult;
}
