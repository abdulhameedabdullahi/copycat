"use server";

import { GoogleGenAI } from "@google/genai";
import type { TokenScanResult, SecurityCheck } from "@/types";
import { cache } from "./cache";

const MODEL = "gemini-3.5-flash-lite";
const AI_CACHE_TTL = 30 * 60 * 1000; // 30 minutes
const TIMEOUT_MS = 15_000;

const SYSTEM_INSTRUCTIONS = `You are Copycat, a Solana token safety assistant.
Your only job is to explain security findings in plain English that a non-technical crypto buyer can understand.
Rules:
- Only use the scan data provided. Never invent facts.
- Always describe findings as "risk indicators, not proof of fraud".
- Keep the overall summary under 120 words.
- Keep each per-check explanation under 40 words.
- Be direct and calm — not alarmist.`;

function getClient(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error("[Copycat/AI] GEMINI_API_KEY is not set.");
    throw new Error("GEMINI_API_KEY is not set");
  }
  return new GoogleGenAI({ apiKey: key });
}

export interface AiResult {
  summary: string;
  checkExplanations: Record<string, string>;
}

const FALLBACK: AiResult = {
  summary:
    "AI explanation is unavailable right now. Please review the security checks and their raw values directly.",
  checkExplanations: {},
};

export async function generateExplanations(scan: TokenScanResult): Promise<AiResult> {
  // Return cached explanation if available (avoids burning quota on repeat scans)
  const cacheKey = `ai:${scan.mint}`;
  const cached = cache.get<AiResult>(cacheKey);
  if (cached) return cached;

  try {
    const ai = getClient();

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

    const prompt = `Here is the security scan for Solana token "${scan.name ?? scan.mint}" (mint: ${scan.mint}).

${JSON.stringify(scanSummary, null, 2)}

Respond in this exact JSON shape:
{
  "summary": "<overall plain-English summary, max 120 words, state the risk level>",
  "checkExplanations": {
    "<check_id>": "<plain-English explanation, max 40 words>"
  }
}
Only include check IDs with status "warning" or "fail". Never invent findings not present in the data above.`;

    const responsePromise = ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS,
        responseMimeType: "application/json",
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Gemini timed out after ${TIMEOUT_MS}ms`)), TIMEOUT_MS)
    );

    const response = await Promise.race([responsePromise, timeoutPromise]);
    const text = (response.text ?? "").trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "");

    const result = JSON.parse(text) as AiResult;

    cache.set(cacheKey, result, AI_CACHE_TTL);
    return result;
  } catch (err: unknown) {
    // Log the full error so it appears in the Next.js server console
    if (err instanceof Error) {
      console.error("[Copycat/AI] Error:", err.message);
      const rich = err as unknown as Record<string, unknown>;
      if (rich.status) console.error("[Copycat/AI] HTTP status:", rich.status);
      if (rich.errorDetails) console.error("[Copycat/AI] Details:", JSON.stringify(rich.errorDetails));
      if (rich.response) console.error("[Copycat/AI] Response body:", JSON.stringify(rich.response));
    } else {
      console.error("[Copycat/AI] Unknown error:", err);
    }
    return FALLBACK;
  }
}
