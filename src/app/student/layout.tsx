import type { ReactNode } from "react";
import { requireStudent } from "@/lib/auth";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: ReactNode }) {
  const { supabase, user, profile } = await requireStudent();
  return (
    <Shell role="student" name={profile.full_name} supabase={supabase} userId={user.id}>
      {children}
    </Shell>
  );
}
