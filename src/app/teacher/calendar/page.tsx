import { requireTeacher } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { todayDhaka } from "@/lib/time";
import { parseMonth } from "@/lib/teaching";
import type { Search } from "@/lib/utils";
import { TeachingCalendar } from "./teaching-calendar";

export const metadata = { title: "Teaching Calendar" };

export default async function TeachingCalendarPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireTeacher();
  const today = todayDhaka();
  const month = parseMonth(typeof sp.month === "string" ? sp.month : undefined, today.slice(0, 7));
  const year = month.slice(0, 4);

  // The whole year is loaded so month changes and the yearly total need no extra round trips.
  const { data } = await supabase
    .from("teaching_days")
    .select("teaching_date")
    .eq("user_id", user.id)
    .gte("teaching_date", `${year}-01-01`)
    .lte("teaching_date", `${year}-12-31`)
    .limit(400);
  const days = (data ?? []).map((r) => r.teaching_date as string);

  return (
    <>
      <PageHeader title="Teaching Calendar" subtitle="Tap a date to mark the days you taught. Tap again to unmark." />
      <TeachingCalendar key={year} year={year} initialMonth={month} today={today} initialDays={days} />
    </>
  );
}
