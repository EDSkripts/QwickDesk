import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { SuggestionsEditor } from "../../bot/suggestions/editor";
import { loadSuggestionsView } from "../../bot/suggestions/data";

export const metadata: Metadata = { get title() { return t("Vorschläge"); } };

export default async function CommunitySuggestionsPage() {
  const user = await requirePermission(["bot.configure", "bot.moderate"]);
  const { props } = await loadSuggestionsView();
  return (
    <>
      <PageHeader
        title={t("Vorschläge")}
        description={t("Ideen der Community aus Discord – mit Abstimmung. Hier annehmen, ablehnen oder dem Ersteller antworten.")}
        actions={hasPerm(user, "bot.configure") ? <Button asChild variant="outline"><Link href="/bot/suggestions"><Settings2 /> {t("Einstellungen")}</Link></Button> : undefined}
      />
      <SuggestionsEditor {...props} manageOnly />
    </>
  );
}
