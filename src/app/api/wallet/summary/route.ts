import { NextRequest, NextResponse } from "next/server";
import { generateWalletSummary, type WalletStats } from "@/lib/ai";

export async function POST(req: NextRequest): Promise<NextResponse<{ summary: string }>> {
  try {
    const stats = (await req.json()) as WalletStats;
    const summary = await generateWalletSummary(stats);
    return NextResponse.json({ summary });
  } catch {
    return NextResponse.json({ summary: "AI summary unavailable." });
  }
}
