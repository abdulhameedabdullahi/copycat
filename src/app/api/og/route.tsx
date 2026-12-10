import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { cache } from "@/lib/cache";
import type { TokenScanResult, IdentityVerdict } from "@/types";

function truncate(s: string, max: number) {
  return s.length > max ? s.slice(0, max) + "..." : s;
}

function mintShort(mint: string) {
  return mint.length > 14 ? mint.slice(0, 8) + "..." + mint.slice(-6) : mint;
}

function verdictStyle(verdict: IdentityVerdict): { bg: string; color: string; label: string } {
  switch (verdict) {
    case "verified":              return { bg: "#2E3A16", color: "#A6DB2E", label: "Verified" };
    case "copycat_detected":      return { bg: "#3A2222", color: "#FF6B6B", label: "Copycat" };
    case "possible_impersonator": return { bg: "#3A3018", color: "#F2B13B", label: "Possible copycat" };
    case "conflicting":           return { bg: "#3A3018", color: "#F2B13B", label: "Caution" };
    default:                      return { bg: "#2A2E35", color: "#9AA3B2", label: "Unlisted" };
  }
}

function riskColor(label: string): string {
  if (label === "High")    return "#FF6B6B";
  if (label === "Caution") return "#F2B13B";
  if (label === "Low")     return "#A6DB2E";
  return "#9AA3B2";
}

export async function GET(req: NextRequest): Promise<Response> {
  const mint = req.nextUrl.searchParams.get("mint") ?? "";
  const scan = mint ? cache.get<TokenScanResult>(`scan:${mint}`) : null;
  const host = process.env.NEXT_PUBLIC_BASE_URL
    ? new URL(process.env.NEXT_PUBLIC_BASE_URL).host
    : req.nextUrl.host;

  const isCopycat = scan?.verdict === "copycat_detected" || scan?.verdict === "possible_impersonator";
  const bg = scan?.verdict === "copycat_detected" ? "#1A1414"
    : scan?.verdict === "possible_impersonator" ? "#191710"
    : "#1C1D1A";
  const symbol = scan ? (scan.symbol?.toUpperCase() ?? mint.slice(0, 6).toUpperCase()) : null;
  const name = scan ? (scan.name ?? "Unknown token") : null;
  const vs = scan ? verdictStyle(scan.verdict) : null;
  const scoreVal = scan ? Math.round(scan.score.total) : null;
  const rc = scan ? riskColor(scan.score.label) : null;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          background: bg,
          padding: "60px 64px",
          fontFamily: "sans-serif",
          justifyContent: "space-between",
        }}
      >
        {/* Top bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ color: "#A6DB2E", fontSize: "20px", fontWeight: 700, letterSpacing: "2px" }}>
            COPYCAT
          </div>
          {vs && (
            <div style={{ background: vs.bg, color: vs.color, fontSize: "20px", fontWeight: 600, padding: "8px 18px", borderRadius: "4px" }}>
              {vs.label}
            </div>
          )}
        </div>

        {/* Token info */}
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ color: "#F2F4EC", fontSize: "88px", fontWeight: 700, letterSpacing: "-3px", lineHeight: "1" }}>
            {symbol ? truncate(symbol, 10) : "Token scan"}
          </div>
          {name && (
            <div style={{ color: "#A3A79B", fontSize: "32px", fontWeight: 400 }}>
              {truncate(name, 42)}
            </div>
          )}
          {isCopycat && scan?.listedCoin && (
            <div style={{ color: "#FF6B6B", fontSize: "24px" }}>
              NOT the real {scan.listedCoin.name} ({scan.listedCoin.symbol})
            </div>
          )}
        </div>

        {/* Score + footer */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          {scoreVal !== null && rc && scan ? (
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ color: "#A3A79B", fontSize: "16px", marginBottom: "4px" }}>Risk score</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "6px" }}>
                <span style={{ color: rc, fontSize: "52px", fontWeight: 700, lineHeight: "1" }}>{scoreVal}</span>
                <span style={{ color: "#A3A79B", fontSize: "24px" }}>/100</span>
                <span style={{ color: rc, fontSize: "24px", marginLeft: "8px" }}>{scan.score.label}</span>
              </div>
              {scan.score.labelOverrideReason && (
                <div style={{ color: "#A3A79B", fontSize: "15px", marginTop: "6px" }}>
                  Raised to {scan.score.label}: {scan.score.labelOverrideReason}
                </div>
              )}
            </div>
          ) : (
            <div style={{ color: "#A3A79B", fontSize: "20px" }}>Solana token security analysis</div>
          )}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px" }}>
            {mint && (
              <div style={{ color: "#A3A79B", fontSize: "16px", fontFamily: "monospace" }}>
                {mintShort(mint)}
              </div>
            )}
            <div style={{ color: "#A6DB2E", fontSize: "20px", fontWeight: 600 }}>{host}</div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
