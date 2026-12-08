"use client";

// P1 feature — Wallet scan
// Full implementation goes here on Day 13 Dec per the build schedule.
// Skeleton is in place so routing works from day 1.

import { useState } from "react";
import { SearchBox } from "@/components/SearchBox";

export default function WalletPage() {
  return (
    <main className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-16">
      <div className="max-w-2xl w-full text-center space-y-6">
        <a href="/" className="text-sm text-blue-600 hover:underline">← Back</a>
        <h1 className="text-3xl font-bold text-gray-900">Wallet Scan</h1>
        <p className="text-gray-500">
          Connect your Solana wallet to scan every token you hold, sorted riskiest first.
        </p>
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-gray-400">
          Wallet Adapter integration coming 13 Dec (P1 feature).
        </div>
      </div>
    </main>
  );
}
