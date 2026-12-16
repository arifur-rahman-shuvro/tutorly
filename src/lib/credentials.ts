import "server-only";
import { cookies } from "next/headers";

export type Credential = { name: string; code: string; password: string };
const NAME = "tutorly_creds";

/**
 * Freshly generated passwords are shown once on a printable sheet. They travel in a short-lived,
 * httpOnly, same-site cookie (never in a URL or log) and are not stored anywhere else.
 */
export async function setCredentials(list: Credential[]) {
  const jar = await cookies();
  jar.set(NAME, JSON.stringify(list), { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/teacher/students", maxAge: 300 });
}

export async function readCredentials(): Promise<Credential[]> {
  const jar = await cookies();
  const raw = jar.get(NAME)?.value;
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? (v as Credential[]) : [];
  } catch {
    return [];
  }
}
