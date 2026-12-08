"use server";

import { GoogleGenAI } from "@google/genai";
import type { TokenScanResult, SecurityCheck } from "@/types";
import { cache } from "./cache";

const MODEL = "gemini-flash-lite-latest";
const AI_CACHE_TTL = 30 * 60 * 1000;
const TIMEOUT_MS = 10_000;

const SYSTEM_INSTRUCTIONS = `You are Copycat, a Solana token safety assistant.
Write in plain English for a non-technical buyer.
Rules:
- Use only the data provided. Never invent facts.
- For each flagged check, name the check and cite its raw value, then say what it means practically.
  Good: "The top 10 wallets hold 41% of the supply, so a few large holders could move the price significantly."
  Bad: "There is high holder concentration — proceed with caution."
- For verified, well-known tokens (e.g. regulated stablecoins like USDC or USDT), active mint/freeze authority is normal and controlled by the issuer — explain this if relevant.
- Do not state the numeric score or the risk label (Low/Caution/High) — the UI shows them.
- Do not write "risk indicators, not proof of fraud" — the UI already shows that.
- Do not write "proceed with caution" when the token looks safe.
- Do not mention checks that were unavailable — if data could not be fetched, say nothing about it.
- Do not write vague lines like "some data could not be verified" or "certain checks were unavailable".
- Keep the total summary under 80 words.`;

function getClient(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    console.error("[Copycat/AI] GEMINI_API_KEY is not set.");
    throw new Error("GEMINI_API_KEY is not set");
  }
  return new GoogleGenAI({ apiKey: key, apiVersion: "v1beta" });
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

function isRetryable(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.message.includes("timed out")) return true;
  const rich = err as unknown as Record<string, unknown>;
  return rich.status === 429;
}

function logError(label: string, err: unknown): void {
  if (err instanceof Error) {
    console.error(`[Copycat/AI] ${label}:`, err.message);
    const rich = err as unknown as Record<string, unknown>;
    if (rich.status) console.error("[Copycat/AI] HTTP status:", rich.status);
    if (rich.errorDetails) console.error("[Copycat/AI] Details:", JSON.stringify(rich.errorDetails));
    if (rich.response) console.error("[Copycat/AI] Response body:", JSON.stringify(rich.response));
  } else {
    console.error(`[Copycat/AI] ${label}:`, err);
  }
}

async function callGemini(ai: GoogleGenAI, prompt: string): Promise<AiResult> {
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

  return JSON.parse(text) as AiResult;
}

export async function generateExplanations(scan: TokenScanResult, skipCache = false): Promise<AiResult> {
  const cacheKey = `ai:${scan.mint}`;
  if (!skipCache) {
    const cached = cache.get<AiResult>(cacheKey);
    if (cached) return cached;
  }

  try {
    const ai = getClient();

    const flagged = scan.checks.filter(
      (c: SecurityCheck) => c.status === "warning" || c.status === "fail"
    );

    const issuesText = flagged.length > 0
      ? flagged.map((c) => `• [${c.id}] ${c.label} (${c.status}): ${c.rawValue ?? "no data"}`).join("\n")
      : "(none)";

    const isLowRisk = scan.score.label === "Low" || scan.score.label === "Not enough data";

    const prompt = `Scan for Solana token "${scan.name ?? scan.mint}" (${scan.symbol ?? "unknown symbol"}).
Verdict: ${scan.verdict} — ${scan.verdictDetails}

Flagged security checks (warning or fail):
${issuesText}

Respond in this exact JSON shape:
{
  "summary": "<1–2 sentences of plain-English context for a buyer. Under 80 words. Do not mention the numeric score or Low/Caution/High label. Do not write 'risk indicators' or 'not proof of fraud'. Do not say checks 'passed' if they were listed as unavailable${isLowRisk ? ". Do not say 'proceed with caution'" : ""}.>",
  "checkExplanations": {
    "<check_id>": "<one sentence naming the check and citing the raw value>"
  }
}
Only include check IDs with status warning or fail in checkExplanations. If there are none, return an empty object.`;

    try {
      const result = await callGemini(ai, prompt);
      if (result.summary?.trim()) cache.set(cacheKey, result, AI_CACHE_TTL);
      return result;
    } catch (err) {
      if (isRetryable(err)) {
        console.warn("[Copycat/AI] Retrying after 2s:", err instanceof Error ? err.message : err);
        await new Promise((r) => setTimeout(r, 2000));
        try {
          const result = await callGemini(ai, prompt);
          if (result.summary?.trim()) cache.set(cacheKey, result, AI_CACHE_TTL);
          return result;
        } catch (retryErr) {
          logError("Final error after retry", retryErr);
          return FALLBACK;
        }
      }
      throw err;
    }
  } catch (err: unknown) {
    logError("Error", err);
    return FALLBACK;
  }
}
