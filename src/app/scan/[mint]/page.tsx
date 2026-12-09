import type { Metadata } from "next";
import { ScanClient } from "./ScanClient";
import type { TokenScanResult, ApiScanResponse, ApiErrorResponse } from "@/types";

export const instant = false;
export const maxDuration = 30;

interface Props {
  params: Promise<{ mint: string }>;
}

async function fetchScanLight(mint: string): Promise<TokenScanResult | null> {
  try {
    const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
    const res = await fetch(`${base}/api/scan?mint=${mint}`, {
      next: { revalidate: 300 },
    });
    const json = (await res.json()) as ApiScanResponse | ApiErrorResponse;
    return json.success ? json.data : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { mint } = await params;
  const scan = await fetchScanLight(mint).catch(() => null);

  if (!scan) {
    return {
      title: `Scan ${mint.slice(0, 8)}… — Copycat`,
      description: `Solana token security scan for mint address ${mint}`,
    };
  }

  const sym = scan.symbol ? `$${scan.symbol.toUpperCase()}` : mint.slice(0, 8);
  const name = scan.name ?? "Unknown token";
  const verdictLabel: Record<string, string> = {
    verified: "Verified",
    possible_impersonator: "Copycat detected",
    unlisted: "Unlisted",
    conflicting: "Caution",
  };
  const verdict = verdictLabel[scan.verdict] ?? scan.verdict;
  const risk = scan.score.label;
  const isCopycat = scan.verdict === "possible_impersonator";

  const title = isCopycat
    ? `⚠️ Copycat: ${sym} is NOT the real ${scan.listedCoin?.name ?? name} — Copycat`
    : `${sym} (${name}): ${verdict} · ${risk} risk — Copycat`;

  const description = isCopycat
    ? `This "${sym}" token is a possible impersonator of ${scan.listedCoin?.name ?? name}. Mint: ${mint.slice(0, 8)}…`
    : `${scan.verdictDetails.slice(0, 155)}`;

  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
  const ogImageUrl = `${base}/api/og?mint=${mint}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      url: `${base}/scan/${mint}`,
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ScanPage({ params }: Props) {
  const { mint } = await params;
  return <ScanClient mint={mint} />;
}
