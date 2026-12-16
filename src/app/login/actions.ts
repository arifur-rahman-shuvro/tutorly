"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, studentEmail } from "@/lib/supabase/admin";

const schema = z.object({
  id: z.string().trim().min(1).max(120),
  password: z.string().min(1).max(200),
});

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_ID = 5;
const MAX_PER_IP = 25;

function back(message: string): never {
  redirect("/login?err=" + encodeURIComponent(message));
}

export async function login(formData: FormData) {
  const parsed = schema.safeParse({ id: formData.get("id"), password: formData.get("password") });
  if (!parsed.success) back("Enter your Student ID and password.");
  const { id, password } = parsed.data;

  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
  const isEmail = id.includes("@");
  const key = isEmail ? id.toLowerCase() : id.toUpperCase();

  // Throttle guessing: failed attempts per ID and per IP in the last 10 minutes.
  const admin = createAdminClient();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const [byId, byIp] = await Promise.all([
    admin.from("login_attempts").select("id", { count: "exact", head: true }).eq("student_code", key).eq("succeeded", false).gte("created_at", since),
    admin.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).eq("succeeded", false).gte("created_at", since),
  ]);
  if ((byId.count ?? 0) >= MAX_PER_ID || (byIp.count ?? 0) >= MAX_PER_IP) {
    back("Too many attempts. Please wait 10 minutes and try again.");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: isEmail ? id.toLowerCase() : studentEmail(id),
    password,
  });
  await admin.from("login_attempts").insert({ student_code: key, ip, succeeded: !error });

  if (error) {
    if (/banned/i.test(error.message)) back("This account is inactive. Please contact your teacher.");
    back("Wrong ID or password.");
  }
  redirect("/");
}
