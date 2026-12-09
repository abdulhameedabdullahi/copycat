import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress, getMintAccountInfo } from "@/lib/solana";
import { investigateCreator } from "@/lib/creator";
import { generateCreatorSummary } from "@/lib/ai";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const mint = req.nextUrl.searchParams.get("mint")?.trim() ?? "";

  if (!mint || !isValidSolanaAddress(mint)) {
    return NextResponse.json({ success: false, error: "Invalid or missing mint address" }, { status: 400 });
  }

  try {
    // Get mint authority and supply so we can pass to investigateCreator
    const mintInfo = await getMintAccountInfo(mint);
    const mintAuthority = mintInfo?.mintAuthority ?? null;
    const supply = mintInfo?.supply ?? null;

    const investigation = await investigateCreator(mint, mintAuthority, supply);

    // Generate AI summary if not already set
    if (!investigation.aiSummary) {
      investigation.aiSummary = await generateCreatorSummary(investigation);
    }

    return NextResponse.json({ success: true, data: investigation });
  } catch (err) {
    console.error("[Copycat/Creator] Investigation failed:", err);
    return NextResponse.json(
      { success: false, error: "Creator investigation failed" },
      { status: 500 }
    );
  }
}
