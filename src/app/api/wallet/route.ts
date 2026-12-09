import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress, getWalletTokens, classifyAccount } from "@/lib/solana";
import type { ApiErrorResponse } from "@/types";

const MAX_TOKENS = 30;

type WalletToken = { mint: string; balance: number };
type WalletOkResponse = { success: true; tokens: WalletToken[]; skipped: number };
type WalletErrResponse = ApiErrorResponse & { redirect?: string };

export async function GET(
  req: NextRequest
): Promise<NextResponse<WalletOkResponse | WalletErrResponse>> {
  const wallet = req.nextUrl.searchParams.get("wallet")?.trim();

  if (!wallet) {
    return NextResponse.json({ success: false, error: "Missing wallet address" }, { status: 400 });
  }

  if (!isValidSolanaAddress(wallet)) {
    return NextResponse.json({ success: false, error: "Invalid Solana address" }, { status: 400 });
  }

  // Classify the account to detect mints, programs, or missing accounts
  const kind = await classifyAccount(wallet);

  if (kind.kind === "not-found") {
    return NextResponse.json(
      { success: false, error: "No account found at this address on Solana mainnet." },
      { status: 404 }
    );
  }
  if (kind.kind === "mint") {
    return NextResponse.json(
      { success: false, error: "This looks like a token mint address, not a wallet.", redirect: `/scan/${wallet}` },
      { status: 400 }
    );
  }
  if (kind.kind === "token-account") {
    return NextResponse.json(
      { success: false, error: "This is a token account address, not a wallet. Use the wallet that owns it." },
      { status: 400 }
    );
  }
  if (kind.kind === "program") {
    return NextResponse.json(
      { success: false, error: "This is an on-chain program address, not a wallet." },
      { status: 400 }
    );
  }

  const tokens = await getWalletTokens(wallet);

  if (tokens.length === 0) {
    return NextResponse.json({ success: true, tokens: [], skipped: 0 });
  }

  const skipped = Math.max(0, tokens.length - MAX_TOKENS);
  const sliced = tokens.slice(0, MAX_TOKENS).map((t) => ({ mint: t.mint, balance: t.balance }));

  return NextResponse.json({ success: true, tokens: sliced, skipped });
}
