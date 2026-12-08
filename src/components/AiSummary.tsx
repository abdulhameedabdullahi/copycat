"use client";

export function AiSummary({ summary }: { summary: string | null }) {
  if (!summary) return null;

  return (
    <div className="bg-surface-raised border border-line rounded-[6px] p-6">
      <div className="flex items-start gap-4">
        <div className="text-lime shrink-0 mt-0.5">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <div className="type-label text-ink-muted mb-2">Risk explanation</div>
          <p className="type-body text-ink leading-relaxed">{summary}</p>
          <p className="type-small text-ink-muted mt-3">
            Generated only from the data retrieved above. These are risk indicators, not proof of fraud.
          </p>
        </div>
      </div>
    </div>
  );
}
