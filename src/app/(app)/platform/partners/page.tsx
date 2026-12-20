import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { isPlatformAdmin } from "@/lib/server/features";
import { loadPartners } from "@/lib/server/partners";
import { partnerLogoSrc } from "@/lib/site/partners";
import { PageHeader } from "@/components/common/page";
import { PartnersAdmin } from "./partners-client";

export const metadata: Metadata = { title: "Partner" };
export const dynamic = "force-dynamic";

export default async function PartnersPage() {
  const user = await requireUser();
  if (!(await isPlatformAdmin(user.id))) notFound();
  const list = await loadPartners();
  return (
    <>
      <PageHeader
        kicker="QwickDesk-Team"
        title="Partner"
        description="Partner laufen als Logo-Band auf der Startseite und stehen auf der Seite qwickdesk.de/partner. Reihenfolge, Sichtbarkeit und Logos legst du hier fest."
      />
      <PartnersAdmin items={list.map((p) => ({ ...p, src: partnerLogoSrc(p) }))} />
    </>
  );
}
