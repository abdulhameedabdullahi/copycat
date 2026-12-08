export default function ScanNotFound() {
  return (
    <main className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4">
      <div className="text-center space-y-4">
        <div className="text-5xl">◎</div>
        <h1 className="text-2xl font-bold text-gray-900">Scan failed</h1>
        <p className="text-gray-500 max-w-sm">
          That mint address could not be scanned. It may be invalid or data sources are temporarily unavailable.
        </p>
        <a href="/" className="inline-block mt-4 px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-colors">
          Try another address
        </a>
      </div>
    </main>
  );
}
