import { clsx, type ClassValue } from "clsx";

export const cn = (...v: ClassValue[]) => clsx(v);

export type Search = Record<string, string | undefined>;
export type PageProps<P = Record<string, never>> = { params: Promise<P>; searchParams: Promise<Search> };

export const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

export const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const fmtMarks = (v: unknown) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
};

/** Escape a value for CSV (RFC 4180) and neutralise spreadsheet formula injection. */
export function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Money in taka, e.g. ৳1,250 or ৳300.50. */
export const taka = (v: unknown) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return "৳" + n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
};
export const METHOD_LABEL: Record<string, string> = { cash: "Cash", bkash: "bKash", nagad: "Nagad", bank: "Bank", other: "Other" };
export const receiptNo = (n: unknown) => `R-${String(n).padStart(5, "0")}`;
