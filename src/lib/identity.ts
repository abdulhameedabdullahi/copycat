import { getCoinList, searchCoins, type CoinListEntry, type SearchResult } from "./coingecko";
import type { IdentityVerdict } from "@/types";

export interface IdentityResult {
  verdict: IdentityVerdict;
  verdictDetails: string;
  listedCoin: {
    id: string;
    name: string;
    symbol: string;
    thumb: string | null;
  } | null;
}

function normalize(s: string): string {
  return s.toLowerCase().trim();
}

export async function checkIdentity(
  mintAddress: string,
  onchainName: string | null,
  onchainSymbol: string | null
): Promise<IdentityResult> {
  const coinList = await getCoinList();

  // 1. Exact mint address match → Verified
  const exactMatch = coinList.find(
    (c) => c.platforms?.["solana"] &&
      normalize(c.platforms["solana"]) === normalize(mintAddress)
  );

  if (exactMatch) {
    return {
      verdict: "verified",
      verdictDetails: `This mint address matches the official CoinGecko listing for ${exactMatch.name} (${exactMatch.symbol.toUpperCase()}).`,
      listedCoin: {
        id: exactMatch.id,
        name: exactMatch.name,
        symbol: exactMatch.symbol.toUpperCase(),
        thumb: null,
      },
    };
  }

  // 2. Name / symbol collision with a listed coin → Possible impersonator
  if (onchainName || onchainSymbol) {
    const nameMatches = onchainName
      ? coinList.filter((c) => normalize(c.name) === normalize(onchainName))
      : [];
    const symbolMatches = onchainSymbol
      ? coinList.filter((c) => normalize(c.symbol) === normalize(onchainSymbol))
      : [];

    const collision = nameMatches[0] ?? symbolMatches[0];

    if (collision) {
      // Check if the official coin has a Solana address at all
      const officialSolanaAddress = collision.platforms?.["solana"];
      if (officialSolanaAddress) {
        // Official coin exists on Solana — this is a likely impersonator
        return {
          verdict: "possible_impersonator",
          verdictDetails: `The name "${onchainName ?? onchainSymbol}" matches CoinGecko's listing for ${collision.name}, but the mint address is different from the official contract (${officialSolanaAddress.slice(0, 8)}…).`,
          listedCoin: {
            id: collision.id,
            name: collision.name,
            symbol: collision.symbol.toUpperCase(),
            thumb: null,
          },
        };
      }
    }
  }

  // 3. Try CoinGecko search for name/symbol collision (broader)
  const searchQuery = onchainSymbol ?? onchainName;
  if (searchQuery) {
    const results: SearchResult[] = await searchCoins(searchQuery);
    const symbolHit = results.find(
      (r) =>
        normalize(r.symbol) === normalize(onchainSymbol ?? "") ||
        normalize(r.name) === normalize(onchainName ?? "")
    );

    if (symbolHit) {
      // The symbol/name is claimed by a popular coin — flag as possible impersonator
      const inList = coinList.find((c) => c.id === symbolHit.id);
      const hasSolanaContract = inList?.platforms?.["solana"];

      if (hasSolanaContract) {
        return {
          verdict: "possible_impersonator",
          verdictDetails: `This token uses the name or symbol of ${symbolHit.name} (${symbolHit.symbol.toUpperCase()}), which is a CoinGecko-listed coin with a different official Solana contract.`,
          listedCoin: {
            id: symbolHit.id,
            name: symbolHit.name,
            symbol: symbolHit.symbol.toUpperCase(),
            thumb: symbolHit.thumb,
          },
        };
      }
    }
  }

  // 4. No match at all → Unlisted (not automatically unsafe)
  return {
    verdict: "unlisted",
    verdictDetails: "This mint address has no match by address, name or symbol in CoinGecko's listings. Unlisted does not mean unsafe, but proceed with caution.",
    listedCoin: null,
  };
}

// Detect metadata conflicts (name/symbol from onchain vs. what the listing claims)
export function detectConflict(
  identityResult: IdentityResult,
  onchainName: string | null,
  onchainSymbol: string | null
): IdentityResult {
  if (!identityResult.listedCoin) return identityResult;
  if (identityResult.verdict !== "verified") return identityResult;

  const listed = identityResult.listedCoin;
  const nameOk = !onchainName || normalize(onchainName) === normalize(listed.name);
  const symbolOk = !onchainSymbol || normalize(onchainSymbol) === normalize(listed.symbol);

  if (!nameOk || !symbolOk) {
    return {
      ...identityResult,
      verdict: "conflicting",
      verdictDetails: `The mint address matches the CoinGecko listing for ${listed.name}, but the token's on-chain metadata (name: "${onchainName}", symbol: "${onchainSymbol}") disagrees with the listing.`,
    };
  }

  return identityResult;
}
