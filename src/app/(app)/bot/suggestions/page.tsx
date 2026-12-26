import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { ModuleHeader } from "../ui";
import { SuggestionsEditor } from "./editor";
import { loadSuggestionsView } from "./data";

export const metadata: Metadata = { get title() { return t("Vorschläge"); } };

export default async function SuggestionsPage() {
  const { m, props } = await loadSuggestionsView();
  return (
    <>
      <ModuleHeader moduleKey="suggestions" enabled={m.enabled} />
      <SuggestionsEditor {...props} />
    </>
  );
}
