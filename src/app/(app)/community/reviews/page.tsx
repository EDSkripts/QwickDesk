import type { Metadata } from "next";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { ReviewsEditor } from "../../bot/reviews/editor";
import { loadReviewsView } from "../../bot/reviews/data";

export const metadata: Metadata = { title: "Bewertungen" };

export default async function CommunityReviewsPage() {
  const user = await requirePermission(["bot.configure", "bot.moderate"]);
  const { props } = await loadReviewsView();
  return (
    <>
      <PageHeader
        title="Bewertungen"
        description="Was die Community in Discord über Maavim Modding schreibt. Hier antworten, ausblenden oder löschen."
        actions={hasPerm(user, "bot.configure") ? <Button asChild variant="outline"><Link href="/bot/reviews"><Settings2 /> Einstellungen</Link></Button> : undefined}
      />
      <ReviewsEditor {...props} manageOnly />
    </>
  );
}
