import { normalizePhone } from "./phone.ts";

/** wa.me link. With a phone number it opens that chat (Bangladesh +88 added); without one WhatsApp lets you pick the contact. */
export function waLink(text: string, phone?: string | null): string {
  const p = normalizePhone(phone);
  return `https://wa.me/${p ? "88" + p : ""}?text=${encodeURIComponent(text)}`;
}
