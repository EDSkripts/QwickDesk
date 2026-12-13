import type { Metadata } from "next";
import { ModuleHeader } from "../ui";
import { ReviewsEditor } from "./editor";
import { loadReviewsView } from "./data";

export const metadata: Metadata = { title: "Bewertungen" };

export default async function ReviewsPage() {
  const { m, props } = await loadReviewsView();
  return (
    <>
      <ModuleHeader moduleKey="reviews" enabled={m.enabled} />
      <ReviewsEditor {...props} />
    </>
  );
}
