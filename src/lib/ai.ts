import { GoogleGenerativeAI } from "@google/generative-ai";
import type { TokenScanResult, SecurityCheck } from "@/types";

function getClient() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error("[Copycat] GEMINI_API_KEY is not set — AI summaries disabled.");
    throw new Error("GEMINI_API_KEY is not set");
  }
  return new GoogleGenerativeAI(key);
}

const SYSTEM_INSTRUCTIONS = `You are Copycat, a Solana token safety assistant.
Your only job is to explain security findings in plain English that a non-technical crypto buyer can understand.
Rules:
- Only use the scan data provided. Never invent facts.
- Always note findings are "risk indicators, not proof of fraud".
- Keep the overall summary under 120 words.
- Keep each per-check explanation under 40 words.
- Be direct and calm — not alarmist.`;

export async function generateExplanations(scan: TokenScanResult): Promise<{
  summary: string;
  checkExplanations: Record<string, string>;
}> {
  const failback = {
    summary:
      "AI explanation is unavailable right now. Please review the security checks and their raw values directly.",
    checkExplanations: {},
  };

  try {
    const genAI = getClient();
    const model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash",
      systemInstruction: SYSTEM_INSTRUCTIONS,
    });

    const scanSummary = {
      verdict: scan.verdict,
      verdictDetails: scan.verdictDetails,
      riskScore: scan.score.total,
      riskLabel: scan.score.label,
      checks: scan.checks.map((c: SecurityCheck) => ({
        id: c.id,
        label: c.label,
        status: c.status,
        rawValue: c.rawValue,
      })),
      marketData: scan.marketData,
    };

    const prompt = `Here is the scan result for Solana token ${scan.name ?? scan.mint}:

${JSON.stringify(scanSummary, null, 2)}

Respond with valid JSON (no markdown) in this exact shape:
{
  "summary": "<overall plain-English summary, max 120 words, include the risk level>",
  "checkExplanations": {
    "<check_id>": "<plain-English explanation of this finding, max 40 words>"
  }
}
Only include check IDs that are "warning" or "fail" status. Do not include "pass" or "unavailable" checks.`;

    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();

    const json = text.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/, "");
    const parsed = JSON.parse(json) as {
      summary: string;
      checkExplanations: Record<string, string>;
    };

    return parsed;
  } catch (err) {
    console.error("[Copycat] Gemini error:", err);
    return failback;
  }
}
