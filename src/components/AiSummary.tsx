"use client";

export function AiSummary({ summary }: { summary: string | null }) {
  if (!summary) return null;

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
      <div className="flex items-start gap-3">
        <div className="text-blue-500 text-xl mt-0.5">◈</div>
        <div>
          <div className="text-sm font-semibold text-blue-800 mb-1">AI Risk Explanation</div>
          <p className="text-sm text-blue-900 leading-relaxed">{summary}</p>
          <p className="text-xs text-blue-500 mt-2 italic">
            Generated only from the data retrieved above. These are risk indicators, not proof of fraud.
          </p>
        </div>
      </div>
    </div>
  );
}
