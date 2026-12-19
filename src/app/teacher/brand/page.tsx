import { requireTeacher } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { LogoAnimationPlayground } from "@/components/brand/logo-animation-playground";

export const metadata = { title: "Brand & loader" };

export default async function BrandPage() {
  await requireTeacher();
  return (
    <>
      <PageHeader title="Brand & loader" subtitle="Logo animation playground (pause, replay, storyboard, light and dark)." />
      <LogoAnimationPlayground />
    </>
  );
}
