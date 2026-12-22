/**
 * Every notification title/body lives here (English + Bangla). To add a type: add one entry to KINDS
 * (and its kind to PUSH_KINDS if people should be able to mute it). Pure module, no imports.
 */
export type Lang = "en" | "bn";
export type Priority = "urgent" | "normal" | "low";
export type Role = "teacher" | "student";
export type Params = { item?: string; name?: string; when?: string; type?: string; image?: string } | null | undefined;
type L = { en: string; bn: string };
type Def = {
  emoji: string; priority: Priority; open: L;
  title: (p: NonNullable<Params>, role: Role) => L;
  body: (p: NonNullable<Params>, role: Role) => L | null; // null -> use the item/stored text
};

const t = (en: string, bn: string): L => ({ en, bn });

export const KINDS: Record<string, Def> = {
  exam: { emoji: "📝", priority: "normal", open: t("Open exam", "পরীক্ষা খুলুন"),
    title: (p) => (p.type === "quiz" ? t("New quiz", "নতুন কুইজ") : t("New exam", "নতুন পরীক্ষা")), body: () => null },
  homework: { emoji: "📚", priority: "normal", open: t("Open homework", "হোমওয়ার্ক খুলুন"),
    title: (_, r) => (r === "teacher" ? t("Homework submitted", "হোমওয়ার্ক জমা পড়েছে") : t("New homework", "নতুন হোমওয়ার্ক")), body: () => null },
  notice: { emoji: "📢", priority: "normal", open: t("Read notice", "নোটিশ পড়ুন"), title: () => t("New notice", "নতুন নোটিশ"), body: () => null },
  resource: { emoji: "📖", priority: "low", open: t("Open note", "নোট খুলুন"), title: () => t("New note", "নতুন নোট"), body: () => null },
  reply: { emoji: "💬", priority: "normal", open: t("See answer", "উত্তর দেখুন"), title: () => t("Your question was answered", "আপনার প্রশ্নের উত্তর এসেছে"),
    body: () => t("Tap to read the answer", "উত্তর পড়তে ট্যাপ করুন") },
  feedback: { emoji: "✅", priority: "low", open: t("See feedback", "মন্তব্য দেখুন"), title: () => t("Homework feedback", "হোমওয়ার্কের মন্তব্য"), body: () => null },
  problem: { emoji: "❓", priority: "normal", open: t("Answer now", "উত্তর দিন"), title: () => t("New question", "নতুন প্রশ্ন"),
    body: () => t("A student asked a question", "একজন শিক্ষার্থী প্রশ্ন করেছে") }, // no name on the lock screen
  reset: { emoji: "🔑", priority: "normal", open: t("Open", "খুলুন"), title: () => t("Password reset request", "পাসওয়ার্ড রিসেট অনুরোধ"),
    body: () => t("A student needs a new password", "একজন শিক্ষার্থীর নতুন পাসওয়ার্ড দরকার") },
  exam_reminder: { emoji: "⏰", priority: "urgent", open: t("Open exam", "পরীক্ষা খুলুন"),
    title: (p) => (p.when === "1d" ? t("Exam tomorrow", "আগামীকাল পরীক্ষা") : t("Exam starts in 30 minutes", "৩০ মিনিটে পরীক্ষা শুরু")), body: () => null },
  homework_reminder: { emoji: "⏳", priority: "normal", open: t("Open homework", "হোমওয়ার্ক খুলুন"),
    title: (p) => (p.when === "1h" ? t("Homework due in 1 hour", "১ ঘণ্টার মধ্যে হোমওয়ার্ক জমা দিন") : t("Homework due tomorrow", "আগামীকাল হোমওয়ার্ক জমার শেষ দিন")), body: () => null },
  fee_cycle: { emoji: "💳", priority: "normal", open: t("View fees", "ফি দেখুন"), title: () => t("New fee cycle started", "নতুন ফি সাইকেল শুরু হয়েছে"), body: (p) => p.item ? t(p.item, "আপনার ব্যাচের ১২টি ক্লাস সম্পন্ন হয়েছে। নতুন ফি পরিশোধের সময় শুরু হয়েছে। সুবিধামতো পেমেন্ট সম্পন্ন করুন।") : t("Your batch completed 12 lectures. A new fee payment cycle has started.", "আপনার ব্যাচের ১২টি ক্লাস সম্পন্ন হয়েছে। নতুন ফি পরিশোধের সময় শুরু হয়েছে।") },
  test: { emoji: "🔔", priority: "normal", open: t("Open Tutorly", "Tutorly খুলুন"), title: () => t("Notifications are working", "নোটিফিকেশন কাজ করছে"),
    body: () => t("You will get alerts like this one.", "এভাবেই আপনি জানতে পারবেন।") },
};

/** Kinds a person can mute (reminders share one switch each so settings stay short). */
export const PUSH_KINDS = ["exam", "homework", "notice", "resource", "reply", "feedback", "problem", "exam_reminder", "homework_reminder", "fee_cycle"] as const;

export type Rendered = { emoji: string; title: string; body: string; open: string; priority: Priority };
export type NotificationLike = { kind: string; title: string; params?: Params; priority?: string | null };

export function defaultPriority(kind: string): Priority {
  return KINDS[kind]?.priority ?? "normal";
}

/** Localised text for one notification. Rows without params (older ones) fall back to the stored English title. */
export function renderNotification(n: NotificationLike, lang: Lang = "en", role: Role = "student"): Rendered {
  const def = KINDS[n.kind];
  const priority = (n.priority === "urgent" || n.priority === "low" || n.priority === "normal" ? n.priority : defaultPriority(n.kind)) as Priority;
  if (!def) {
    const m = /^([^:]{1,40}):\s*(.+)$/.exec(n.title);
    return { emoji: "🔔", title: m ? m[1] : lang === "bn" ? "আপডেট" : "Update", body: m ? m[2] : n.title, open: lang === "bn" ? "খুলুন" : "Open", priority };
  }
  const p = n.params ?? {};
  if (!p.item && !def.body(p, role)) {
    // Stored title only ("New exam: Chapter 3 test"). Split it like before.
    const m = /^([^:]{1,40}):\s*(.+)$/.exec(n.title);
    return { emoji: def.emoji, title: m ? m[1] : n.title, body: m ? m[2] : "", open: def.open[lang], priority };
  }
  const title = def.title(p, role)[lang];
  const body = def.body(p, role)?.[lang] ?? p.item ?? "";
  return { emoji: def.emoji, title, body, open: def.open[lang], priority };
}

/** Single line for the in-app list. */
export function renderLine(n: NotificationLike, lang: Lang = "en", role: Role = "student"): string {
  if (!n.params) return n.title;
  const r = renderNotification(n, lang, role);
  return r.body ? `${r.title}: ${r.body}` : r.title;
}

/** Labels for the settings screen. */
export const KIND_LABELS: Record<string, { label: L; hint: L }> = {
  exam: { label: t("Exams and quizzes", "পরীক্ষা ও কুইজ"), hint: t("When a new one is published", "নতুন কিছু প্রকাশ হলে") },
  homework: { label: t("Homework", "হোমওয়ার্ক"), hint: t("New homework, or a student handing in work", "নতুন হোমওয়ার্ক বা জমা পড়লে") },
  notice: { label: t("Notices", "নোটিশ"), hint: t("Messages from your teacher", "শিক্ষকের বার্তা") },
  resource: { label: t("New notes", "নতুন নোট"), hint: t("Study material", "পড়ার উপকরণ") },
  reply: { label: t("Answers to your questions", "প্রশ্নের উত্তর"), hint: t("When your teacher replies", "শিক্ষক উত্তর দিলে") },
  feedback: { label: t("Homework feedback", "হোমওয়ার্কের মন্তব্য"), hint: t("When your work is reviewed", "আপনার কাজ দেখা হলে") },
  problem: { label: t("Student questions", "শিক্ষার্থীর প্রশ্ন"), hint: t("When a student asks something", "কেউ প্রশ্ন করলে") },
  exam_reminder: { label: t("Exam reminders", "পরীক্ষার রিমাইন্ডার"), hint: t("Before an exam starts", "পরীক্ষা শুরুর আগে") },
  fee_cycle: { label: t("Fee cycle updates", "ফি সাইকেলের আপডেট"), hint: t("When your batch completes 12 lectures", "আপনার ব্যাচের ১২টি ক্লাস সম্পন্ন হলে") },
  homework_reminder: { label: t("Homework reminders", "হোমওয়ার্কের রিমাইন্ডার"), hint: t("Before a deadline", "জমার সময় শেষ হওয়ার আগে") },
};
export const KINDS_FOR: Record<Role, string[]> = {
  student: ["exam", "homework", "notice", "resource", "reply", "feedback", "exam_reminder", "homework_reminder", "fee_cycle"],
  teacher: ["problem", "homework"],
};
