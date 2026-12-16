// One-time setup: creates the teacher account.
//   node --env-file=.env.local scripts/create-teacher.mjs you@example.com "Your Name" "a-strong-password"
import { createClient } from "@supabase/supabase-js";

const [email, name, password] = process.argv.slice(2);
if (!email || !name || !password) {
  console.error('Usage: node --env-file=.env.local scripts/create-teacher.mjs <email> "<full name>" "<password>"');
  process.exit(1);
}
if (password.length < 10) {
  console.error("Use a password of at least 10 characters.");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see .env.example).");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

const { data: existing } = await admin.from("profiles").select("id").eq("role", "teacher").limit(1);
if (existing?.length) {
  console.error("A teacher account already exists. Only one teacher is supported.");
  process.exit(1);
}

const { data, error } = await admin.auth.admin.createUser({
  email, password, email_confirm: true,
  app_metadata: { role: "teacher" },
  user_metadata: { full_name: name },
});
if (error) {
  console.error("Could not create the user:", error.message);
  process.exit(1);
}
const { error: pErr } = await admin.from("profiles").insert({ id: data.user.id, role: "teacher", full_name: name });
if (pErr) {
  await admin.auth.admin.deleteUser(data.user.id);
  console.error("Could not create the profile:", pErr.message);
  process.exit(1);
}
console.log(`Teacher account created for ${email}. You can log in now.`);
