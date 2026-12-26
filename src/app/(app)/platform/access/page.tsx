import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { loadAccess } from "@/lib/server/access-control";
import { isPlatformAdmin } from "@/lib/server/features";
import { PageHeader } from "@/components/common/page";
import { AccessAdmin } from "./access-client";

export const metadata: Metadata = { get title() { return t("Zugang"); } };
export const dynamic = "force-dynamic";

export default async function AccessPage() {
  const user = await requireUser();
  if (!(await isPlatformAdmin(user.id))) notFound();
  const access = await loadAccess();
  return (
    <>
      <PageHeader kicker={t("QwickDesk-Team")} title={t("Zugang")} description={t("Lege fest, wer sich registrieren und das Dashboard nutzen kann. Änderungen gelten sofort.")} />
      <AccessAdmin access={access} signupConfigured={process.env.DISCORD_SIGNUP_ENABLED === "true"} />
    </>
  );
}
