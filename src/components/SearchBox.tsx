"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

export function SearchBox() {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  function validate(addr: string): boolean {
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
    <form onSubmit={handleSubmit} className="w-full">
      <label htmlFor="mint-input" className="sr-only">Solana mint address</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id="mint-input"
          type="text"
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(""); }}
          placeholder="Paste a Solana mint address…"
          className="flex-1 type-address text-ink bg-surface-raised border border-line rounded-[2px] px-4 py-3 placeholder:text-ink-muted focus:outline-none focus:border-lime transition-colors min-w-0"
          spellCheck={false}
          autoComplete="off"
          aria-describedby={error ? "mint-error" : undefined}
        />
        <button
          type="submit"
          className="type-body font-semibold text-on-lime bg-lime rounded-[6px] px-6 py-3 hover:opacity-90 transition-opacity sm:whitespace-nowrap"
        >
          Scan
        </button>
      </div>
      {error && (
        <p id="mint-error" role="alert" className="type-small text-danger mt-2">{error}</p>
      )}
    </form>
  );
}
