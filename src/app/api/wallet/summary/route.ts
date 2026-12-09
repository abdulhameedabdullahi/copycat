import { NextRequest, NextResponse } from "next/server";
import { generateWalletSummary, type WalletStats } from "@/lib/ai";
import { ipLimiter, getClientIp } from "@/lib/ratelimit";

const VALID_LABELS = new Set(["Low", "Caution", "High", "Not enough data"]);

function isValidWalletStats(body: unknown): body is WalletStats {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;

  const intFields = [
    "totalScanned", "verified", "unlisted", "copycat",
    "conflicting", "riskyAuthorities", "highRisk", "caution",
  ] as const;

  for (const f of intFields) {
    const v = b[f];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 50 || Math.floor(v) !== v) {
      return false;
    }
  }

  if (b.highestRiskName !== null) {
    if (typeof b.highestRiskName !== "string" || b.highestRiskName.length > 200) return false;
  }

  if (!VALID_LABELS.has(b.highestRiskLabel as string)) return false;

  if (
    typeof b.highRiskValueUsd !== "number" ||
    !Number.isFinite(b.highRiskValueUsd as number) ||
    (b.highRiskValueUsd as number) < 0
  ) {
    return false;
  }

  return true;
}

export async function POST(req: NextRequest): Promise<NextResponse<{ summary: string }>> {
  const ip = getClientIp(req);
  const rl = ipLimiter.check(ip);
  if (!rl.ok) {
    return NextResponse.json({ summary: `Rate limit reached. Try again in ${rl.retryAfter}s.` }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ summary: "AI summary unavailable." }, { status: 400 });
  }

  if (!isValidWalletStats(body)) {
    return NextResponse.json({ summary: "AI summary unavailable." }, { status: 400 });
  }

  try {
    const summary = await generateWalletSummary(body);
    return NextResponse.json({ summary });
  } catch {
    return NextResponse.json({ summary: "AI summary unavailable." });
  }
}
