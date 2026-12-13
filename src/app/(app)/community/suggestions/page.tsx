import type { Metadata } from "next";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { SuggestionsEditor } from "../../bot/suggestions/editor";
import { loadSuggestionsView } from "../../bot/suggestions/data";

export const metadata: Metadata = { title: "Vorschläge" };

export default async function CommunitySuggestionsPage() {
  const user = await requirePermission(["bot.configure", "bot.moderate"]);
  const { props } = await loadSuggestionsView();
  return (
    <>
      <PageHeader
        title="Vorschläge"
        description="Ideen der Community aus Discord – mit Abstimmung. Hier annehmen, ablehnen oder dem Ersteller antworten."
        actions={hasPerm(user, "bot.configure") ? <Button asChild variant="outline"><Link href="/bot/suggestions"><Settings2 /> Einstellungen</Link></Button> : undefined}
      />
      <SuggestionsEditor {...props} manageOnly />
    </>
  );
}
