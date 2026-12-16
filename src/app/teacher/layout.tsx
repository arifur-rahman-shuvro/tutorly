import type { ReactNode } from "react";
import { requireTeacher } from "@/lib/auth";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function TeacherLayout({ children }: { children: ReactNode }) {
  const { supabase, user, profile } = await requireTeacher();
  return (
    <Shell role="teacher" name={profile.full_name} supabase={supabase} userId={user.id}>
      {children}
    </Shell>
  );
}
