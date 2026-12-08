import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress, getWalletTokens } from "@/lib/solana";
import type { ApiErrorResponse } from "@/types";

export const runtime = "nodejs";

// Wallet scan: returns token list sorted by risk (heavy scans happen client-side
// by calling /api/scan per token to keep this route fast and cacheable).
export async function GET(
  req: NextRequest
): Promise<NextResponse<{ success: true; mints: string[] } | ApiErrorResponse>> {
  const wallet = req.nextUrl.searchParams.get("wallet")?.trim();

  if (!wallet) {
    return NextResponse.json({ success: false, error: "Missing wallet address" }, { status: 400 });
  }

  if (!isValidSolanaAddress(wallet)) {
    return NextResponse.json({ success: false, error: "Invalid Solana wallet address" }, { status: 400 });
  }

  const tokens = await getWalletTokens(wallet);

  // Return mint addresses ordered by balance descending; frontend fetches scans
  const mints = tokens
    .sort((a, b) => b.balance - a.balance)
    .map((t) => t.mint);

  return NextResponse.json({ success: true, mints });
}
