export default function ScanNotFound() {
  return (
    <main className="min-h-screen bg-surface flex flex-col items-center justify-center px-6">
      <div className="max-w-sm w-full text-center space-y-6">
        {/* Logo mark */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/copycat-mark-lime.svg"
          alt=""
          aria-hidden="true"
          width="40"
          height="40"
          className="mx-auto opacity-40"
        />

        <div className="space-y-2">
          <h1 className="type-title text-ink">Scan failed</h1>
          <p className="type-body text-ink-muted">
            That mint address could not be scanned. It may be invalid, or data sources are temporarily unavailable.
          </p>
        </div>

        <a
          href="/"
          className="inline-block type-body font-semibold text-on-lime bg-lime rounded-[6px] px-6 py-3 hover:opacity-90 transition-opacity"
        >
          Try another address
        </a>
      </div>
    </main>
  );
}
