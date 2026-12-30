const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

const number = new Intl.NumberFormat("es-MX");

export function formatPrice(value: number): string {
  return mxn.format(value);
}

/** Unknown/empty Blackbox kilometraje is stored as 0 — show a clean label. */
export function formatKm(value: number): string {
  if (!value || value <= 0) return "Consultar km";
  return `${number.format(value)} km`;
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

/** Annual interest rate labels (e.g. 12.99% — avoid rounding whole percents). */
export function formatAnnualRatePercent(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const text =
    Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  return `${text}%`;
}
