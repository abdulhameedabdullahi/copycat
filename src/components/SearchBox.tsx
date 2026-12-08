"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

export function SearchBox() {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  function validate(addr: string): boolean {
    // Solana base58 addresses are 32–44 chars
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr.trim());
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const mint = value.trim();
    if (!validate(mint)) {
      setError("Enter a valid Solana mint address (base58, 32–44 characters).");
      return;
    }
    setError("");
    router.push(`/scan/${mint}`);
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-2xl">
      <div className="flex gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(""); }}
          placeholder="Paste a Solana mint address…"
          className="flex-1 px-4 py-3 rounded-xl border border-gray-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          spellCheck={false}
          autoComplete="off"
        />
        <button
          type="submit"
          className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-colors text-sm"
        >
          Scan
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </form>
  );
}
