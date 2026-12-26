import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { ModuleHeader } from "../ui";
import { ReviewsEditor } from "./editor";
import { loadReviewsView } from "./data";

export const metadata: Metadata = { get title() { return t("Bewertungen"); } };

export default async function ReviewsPage() {
  const { m, props } = await loadReviewsView();
  return (
    <>
      <ModuleHeader moduleKey="reviews" enabled={m.enabled} />
      <ReviewsEditor {...props} />
    </>
  );
}
