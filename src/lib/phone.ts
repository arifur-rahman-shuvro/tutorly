/** Bangladesh mobile numbers. Accepts 01XXXXXXXXX, 8801XXXXXXXXX, +8801XXXXXXXXX (spaces/dashes allowed). Returns 01XXXXXXXXX or null. */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let d = input.replace(/[\s\-().]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("880")) d = d.slice(2);
  if (/^1[3-9]\d{8}$/.test(d)) d = "0" + d;
  return /^01[3-9]\d{8}$/.test(d) ? d : null;
}

export const PHONE_HELP = "Use an 11-digit mobile number like 01712345678.";
