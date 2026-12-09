import { ImageResponse } from "next/og";
import type { TokenScanResult, ApiScanResponse, ApiErrorResponse, IdentityVerdict } from "@/types";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

interface Props {
  params: Promise<{ mint: string }>;
}

async function fetchScan(mint: string): Promise<TokenScanResult | null> {
  try {
    const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    const res = await fetch(`${base}/api/scan?mint=${mint}`, {
      next: { revalidate: 300 },
      signal: controller.signal,
    });
    clearTimeout(timer);
    const json = (await res.json()) as ApiScanResponse | ApiErrorResponse;
    return json.success ? json.data : null;
  } catch {
    return null;
  }
}

function verdictStyle(verdict: IdentityVerdict): {
  bg: string; color: string; label: string;
} {
  switch (verdict) {
    case "verified":           return { bg: "#2E3A16", color: "#A6DB2E", label: "✓ Verified" };
    case "possible_impersonator": return { bg: "#3A2222", color: "#FF6B6B", label: "⚠ Copycat detected" };
    case "conflicting":        return { bg: "#3A3018", color: "#F2B13B", label: "△ Caution" };
    default:                   return { bg: "#2A2E35", color: "#9AA3B2", label: "○ Unlisted" };
  }
}

function riskColor(label: string): string {
  if (label === "High")    return "#FF6B6B";
  if (label === "Caution") return "#F2B13B";
  if (label === "Low")     return "#A6DB2E";
  return "#9AA3B2";
}

export default async function Image({ params }: Props) {
  const { mint } = await params;
  const scan = await fetchScan(mint);

  // Generic fallback for un-cached tokens
  if (!scan) {
    return new ImageResponse(
      (
        <div
          style={{
            display: "flex", flexDirection: "column", width: "100%", height: "100%",
            background: "#1C1D1A", padding: "64px", fontFamily: "sans-serif",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", color: "#A6DB2E", fontSize: "22px", fontWeight: 700, letterSpacing: "2px" }}>
            COPYCAT
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ color: "#F2F4EC", fontSize: "56px", fontWeight: 700, letterSpacing: "-1px" }}>
              Token scan
            </div>
            <div style={{ color: "#A3A79B", fontSize: "28px", fontFamily: "monospace" }}>
              {mint.slice(0, 8)}…{mint.slice(-6)}
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", color: "#A3A79B", fontSize: "20px" }}>
            <div>Solana token security analysis</div>
            <div>copycat.so</div>
          </div>
        </div>
      ),
      { width: 1200, height: 630 }
    );
  }

  const vs = verdictStyle(scan.verdict);
  const scoreVal = Math.round(100 - scan.score.total);
  const rc = riskColor(scan.score.label);
  const isCopycat = scan.verdict === "possible_impersonator";
  const symbol = scan.symbol ?? mint.slice(0, 6);
  const name = scan.name ?? "Unknown token";

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex", flexDirection: "column", width: "100%", height: "100%",
          background: isCopycat ? "#1A1414" : "#1C1D1A",
          padding: "60px 64px", fontFamily: "sans-serif",
          justifyContent: "space-between",
          borderTop: isCopycat ? "4px solid #FF6B6B" : "none",
        }}
      >
        {/* Top bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ color: "#A6DB2E", fontSize: "20px", fontWeight: 700, letterSpacing: "2px" }}>
            COPYCAT
          </div>
          <div
            style={{
              background: vs.bg, color: vs.color, fontSize: "20px", fontWeight: 600,
              padding: "8px 18px", borderRadius: "4px",
            }}
          >
            {vs.label}
          </div>
        </div>

        {/* Token info */}
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "8px" }}>
          <div style={{ color: "#F2F4EC", fontSize: "88px", fontWeight: 700, letterSpacing: "-3px", lineHeight: "1" }}>
            {symbol.length > 10 ? symbol.slice(0, 10) + "…" : symbol}
          </div>
          <div style={{ color: "#A3A79B", fontSize: "32px", fontWeight: 400 }}>
            {name.length > 42 ? name.slice(0, 42) + "…" : name}
          </div>
          {isCopycat && scan.listedCoin && (
            <div style={{ color: "#FF6B6B", fontSize: "24px", marginTop: "4px" }}>
              NOT the real {scan.listedCoin.name} ({scan.listedCoin.symbol})
            </div>
          )}
        </div>

        {/* Score + footer */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ color: "#A3A79B", fontSize: "16px", marginBottom: "4px" }}>Risk score</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "6px" }}>
                <span style={{ color: rc, fontSize: "52px", fontWeight: 700, lineHeight: "1" }}>{scoreVal}</span>
                <span style={{ color: "#A3A79B", fontSize: "24px" }}>/100</span>
                <span style={{ color: rc, fontSize: "24px", marginLeft: "8px" }}>{scan.score.label}</span>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px" }}>
            <div style={{ color: "#A3A79B", fontSize: "16px", fontFamily: "monospace" }}>
              {mint.slice(0, 8)}…{mint.slice(-6)}
            </div>
            <div style={{ color: "#A6DB2E", fontSize: "20px", fontWeight: 600 }}>copycat.so</div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
