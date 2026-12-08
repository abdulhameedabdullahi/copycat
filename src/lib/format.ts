/**
 * Format a USD value for display.
 * - $10 and above: round to whole dollars with comma separators ($1,234).
 * - $0.01–$10: exactly 2 decimal places ($0.20, $7.42, $1.50).
 * - Below $0.01: 2 sig figs via toFixed to preserve trailing zeros ($0.000022).
 */
export function formatUsd(value: number): string {
  if (value === 0) return "$0";
  if (value >= 10) return `$${Math.round(value).toLocaleString()}`;
  if (value >= 0.01) return `$${value.toFixed(2)}`;
  const exp = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.min(Math.abs(exp) + 1, 10);
  return `$${value.toFixed(decimals)}`;
}
