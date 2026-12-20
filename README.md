# Tutorly — Your Teaching, Simplified

A lightweight private-tuition manager: one teacher, many students. Next.js 15 (App Router), TypeScript, Tailwind, Supabase (Postgres, Auth, RLS, Storage), deployable on Vercel.

## What is inside
**Teacher:** dashboard (pinned notices, reset requests, backup reminder), students (single + bulk add, phone required, printable/WhatsApp login details, reset password), batches, teaching calendar (just mark the days you taught), curriculum, notes library, notices (everyone / batch / student, pinned banner on home), exams built from the question bank (random fill, negative marking, versions, answer sheets, analysis, print, CSV, JSON for Learivo), question bank with AI prompt maker, figures and math, homework, Problem Box, fees, reports, search, notifications, JSON backup, audit log, settings.
**Student:** home, exams (timed runner, ordered autosave that survives offline/refresh, result review), mistake notebook with a self-test, homework, notes, syllabus, Problem Box, notices, fees, notifications, settings.
**Forgot password:** a student asks from the login page (Student ID + the phone the teacher saved); the teacher sees the request on the dashboard and sets a new password. The teacher resets by email.
Deliberately excluded: per-student attendance, live classes, AI tutor, public sign-up, chat, gamification, sending fee-due reminders to phones.

## Setup
1. Create a Supabase project and run `supabase/setup-all.sql` (or `supabase/migrations/0001…0020` in order). Enable `pg_cron` first if you want expired attempts finalised in the background.
2. Copy `.env.example` to `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only) and `STUDENT_EMAIL_DOMAIN`.
3. Supabase Auth: disable public sign-ups. For the teacher's email reset add your site (for example `https://your-site/**`) under Authentication > URL Configuration > Redirect URLs.
4. `npm install`, then create the teacher: `npm run create-teacher -- you@example.com "Your Name" "a-strong-password"`.
5. `npm run dev`, log in, add students (phone required); they log in with their Student ID.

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

## Tests and checks
- `npm test` unit tests, `npm run typecheck`, `npm run lint`, `npm run build`.
- `npm run test:db` needs a local PostgreSQL 16; runs the RLS / exam-engine suite on a throwaway cluster.
- `npm run smoke` public-page smoke test against a running server (`SMOKE_URL=...`; needs `playwright`).
- GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, lint, tests, build and the smoke test on every push.

## Notes and caveats
- Notes are Google Drive links only. Set the Drive file's sharing so your students can open it; Tutorly cannot change Drive permissions.
- Students log in with a Student ID, mapped to a hidden email `<id>@students.tutorly.invalid`.
- Images (homework photos, problem photos) are compressed in the browser and stored in one private bucket, readable only by their owner and the teacher. Question figures go to a separate public bucket (`question-images`, teacher upload only); put `![](url)` in question text and `$math$` for equations.
- Backup: Settings → Export backup (JSON); the dashboard reminds you every 14 days. The free Supabase plan has no automatic backup. Check Supabase free-tier limits for your own usage; they were not verified here.
- Not covered by automated tests: logged-in browser journeys (they need a live Supabase project). Run through the flows once after setup.

## Email codes for forgotten passwords (optional)

Students may save a recovery email (teacher form or Student settings). It is never required. When `BREVO_API_KEY` and `MAIL_FROM` are set as runtime variables, the "Forgot your password?" page offers a 6-digit code by email (valid 10 minutes, 5 tries, 60 s between requests). Without them, the phone-request and teacher-assisted reset still work. Brevo free plan: 300 emails/day; verify the sender address in Brevo first.

## Push notifications

Every row in `notifications` (new exam, homework, notice, note, answer, feedback, student question, password-reset request) is also pushed to the user's devices. A database trigger (`pg_net`) calls `/api/push/send` with a shared secret; the Worker encrypts the message (Web Push, VAPID, WebCrypto) and sends it. VAPID keys and the secret are created automatically on first use and stored in the private `push_config` table (no policies, service role only), so nothing extra is needed in Cloudflare. Users turn it on in Settings (or the home-page prompt), can mute kinds, and send a test. `public/sw.js` shows the notification with Open / Mark as read buttons and sets the app badge. Android Chrome works in the browser; iPhone needs the app added to the Home Screen.

### Notification Center, reminders and monitoring

- **Center**: `/student/notifications` and `/teacher/notifications`: All/Unread/Read, grouped by day, mark one/all read, delete one, clear read or all (with confirmation), 30 per page. Refreshes when the tab is shown again (no polling), so read state follows you across devices.
- **No duplicates**: every event has an `event_key`; `(user_id, event_key)` is unique and all inserts use `on conflict do nothing`. Push is claimed per (notification, device) in `push_deliveries`, so a repeated call sends nothing new.
- **Reminders**: pg_cron runs `generate_reminders()` every 5 minutes. Exam: 30 minutes (default) and 1 day (optional) before `window_start`. Homework: 24 hours (default) and 1 hour (optional) before `deadline`. Only assigned students who have not finished; the key contains the scheduled time, so a rescheduled item gets a fresh reminder, and an unpublished exam gets none. A short grace window covers brief downtime; old reminders are never sent late.
- **Delivery log** (`push_deliveries`, no user ids, no message text): pending/sent/failed/expired/retry/skipped, attempts, HTTP status, tap time. Temporary failures (network, 429, 5xx) retry after 1, 5 and 30 minutes, then stop. 404/410 removes the device. "Sent" means the push service accepted it, not that the phone displayed it.
- **Quiet hours** use the person's time zone and overnight ranges; alerts still arrive, silently. Sound off also turns vibration off (browser limit).
- **Priority**: urgent (reminders about to start), normal, low (notes, feedback). Templates for English and Bangla live in `src/lib/notification-templates.ts`.
- **Report**: `/teacher/notifications/analytics` (totals only, date range).
- Logging out removes that device's subscription. Student deletion/anonymisation removes theirs.
