# Tutorly — Your Teaching, Simplified

A lightweight private-tuition manager: one teacher, many students. Next.js 15 (App Router), TypeScript, Tailwind, Supabase (Postgres, Auth, RLS, Storage), deployable on Vercel.

## What is inside
Teacher: Today dashboard, students (single + bulk add with printable credentials, deactivate / reactivate, reset password, delete data), groups, Drive-link notes library, notices, exams (competitive / practice / self-paced, paste-import MCQs, per-student exceptions, versioning, answer sheets, question analysis, CSV export), results (exam / student / group), Problem Box, homework with feedback, lecture calendar (not attendance), search, notifications, JSON backup, settings.
Student: home, notes, exams (timed runner with server-enforced deadline, autosave, leaderboard, result review), results, homework, Problem Box, notices, lecture calendar, notifications, settings.
Deliberately excluded: attendance, fees, live classes, AI tutor, public sign-up, chat, gamification.

## Setup
1. Create a Supabase project.
2. Apply `supabase/migrations/0001…0004` in order (SQL editor or `supabase db push`). Enable the `pg_cron` extension first if you want expired attempts auto-finalised in the background (they are also finalised whenever read).
3. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only, never expose) and `STUDENT_EMAIL_DOMAIN`.
4. In Supabase Auth settings, disable public sign-ups.
5. `npm install`, then create the teacher: `npm run create-teacher -- you@example.com "Your Name" "a-strong-password"`.
6. `npm run dev`, then log in with your email. Add students; they log in with their Student ID.

## Questions: JSON import, statements, explanations
Exam -> Questions -> **Import JSON** accepts `{"questions":[{"question","options"(2-8),"answer":"B" or "খ","statements"?,"explanation"?,"marks"?,"label_style"?}]}`. `statements` makes a multi-statement (বহুপদী) question; options can be labelled A B C D or ক খ গ ঘ. Exactly one option is correct. Explanations are shown to students only when the answer review opens. The prompt to give an AI together with a book / question PDF / photo is in `docs/ai-question-prompt.md` and behind the **Copy the AI prompt** button. Apply migration `0007` before using it.

## Deploy on Cloudflare Workers (free plan)
The app also runs on Cloudflare Workers through the OpenNext adapter (config: `wrangler.jsonc`, `open-next.config.ts`).
1. Cloudflare dashboard -> Workers & Pages -> Create -> Import a repository (GitHub) -> `tutorly`.
2. Build command: `npx opennextjs-cloudflare build`. Deploy command: `npx opennextjs-cloudflare deploy`.
3. Add the four variables under Settings -> Variables and Secrets. Set `SUPABASE_SERVICE_ROLE_KEY` as a **Secret**. The two `NEXT_PUBLIC_` values must also exist as **build** variables, because Next.js bakes them in at build time.
4. Local check in the Workers runtime: copy `.dev.vars.example` to `.dev.vars`, then `npm run cf:preview`.

Free-plan limits to watch (Cloudflare docs): 100,000 requests/day, 10 ms CPU per request, 50 subrequests per request. Tutorly was **only checked locally** against these: the build and the local Workers runtime work, but the real 10 ms CPU limit is not enforced locally. If a heavy page fails in production with a CPU-limit error, use Vercel instead (same code, same database).
Bulk student add is capped at 10 per submit for the 50-subrequest limit.

## Deploy (Vercel)
Import the repo, set the four env vars, deploy. The service-role key must only be set as a server env var.

## Tests
- `npm test` — unit tests (parsers, CSV, time, ranking).
- `npm run test:db` — needs a local PostgreSQL 16; runs the RLS / exam-engine suite on a throwaway cluster.
- `npm run typecheck`, `npm run build`.

## Notes and caveats
- Notes are Google Drive links only. Set the Drive file's sharing so your students can open it; Tutorly cannot change Drive permissions.
- Students log in with a Student ID, mapped to a hidden email `<id>@students.tutorly.invalid`.
- Images (homework photos, problem photos) are compressed in the browser and stored in one private bucket, readable only by their owner and the teacher.
- Backup: Settings → Export backup (JSON). Check Supabase free-tier limits for your own usage; they were not verified here.
- Not verified: end-to-end behaviour against a live Supabase project (none was available while building). Run through the flows once after setup.
