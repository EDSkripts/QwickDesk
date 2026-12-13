import type { Metadata } from "next";
import { ModuleHeader } from "../ui";
import { SuggestionsEditor } from "./editor";
import { loadSuggestionsView } from "./data";

export const metadata: Metadata = { title: "Vorschläge" };

export default async function SuggestionsPage() {
  const { m, props } = await loadSuggestionsView();
  return (
    <>
      <ModuleHeader moduleKey="suggestions" enabled={m.enabled} />
      <SuggestionsEditor {...props} />
    </>
  );
}
