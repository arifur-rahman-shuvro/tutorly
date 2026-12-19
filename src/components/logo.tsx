import { TutorlyLogo } from "@/components/brand/TutorlyLogo";

/** Compact app mark (official app-icon tile). */
export function Logo({ size = 30 }: { size?: number }) {
  return <TutorlyLogo variant="tile" size={size} className="drop-shadow-sm" />;
}
