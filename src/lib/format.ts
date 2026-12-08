/**
 * Format a USD value for display.
 * - $1 and above: round to whole dollars with comma separators.
 * - Below $1: show 2–4 significant digits (no trailing zeros, no sci notation).
 */
export function formatUsd(value: number): string {
  if (value === 0) return "$0";
  if (value >= 1) return `$${Math.round(value).toLocaleString()}`;
  // Determine how many decimal places to show based on magnitude.
  // Math.floor(log10(0.000022)) = -5, so we need 6 decimal places for 2 sig figs.
  const exp = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.abs(exp) + 1; // +1 gives ~2 sig figs
  return `$${parseFloat(value.toFixed(Math.min(decimals, 10)))}`;
}
