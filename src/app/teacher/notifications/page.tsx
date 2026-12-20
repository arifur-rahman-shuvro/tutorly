import { requireTeacher } from "@/lib/auth";
import { NotificationsView } from "@/components/notifications";
import type { Search } from "@/lib/utils";

export const metadata = { title: "Notifications" };

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireTeacher();
  return <NotificationsView supabase={supabase} userId={user.id} base="/teacher" ok={sp.ok} err={sp.err} f={sp.f} p={sp.p} reportHref="/teacher/notifications/analytics" />;
}
