import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { PageHeader } from "@/components/common/page";
import { FormEditor } from "./form-editor";

export const metadata: Metadata = { get title() { return t("Bewerbungsformular"); } };

export default async function ApplicationFormPage() {
  await requirePermission("applications.configure");
  const [positions, questions] = await Promise.all([
    db.applicationPosition.findMany({ orderBy: { position: "asc" }, include: { _count: { select: { applications: true } } } }),
    db.applicationQuestion.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
  ]);
  return (
    <>
      <PageHeader
        kicker="Recruiting"
        title={t("Formular & Positionen")}
        description={t("Diese Fragen stellt der Bot über das Discord-Panel („Jetzt bewerben“) und den Befehl /bewerbung in Discord-Formularen (max. 5 Felder pro Schritt, mehrere Schritte werden automatisch gebildet).")}
      />
      <FormEditor
        positions={positions.map((p) => ({ id: p.id, key: p.key, name: p.name, description: p.description, requirements: p.requirements, discordRoleId: p.discordRoleId, active: p.active, count: p._count.applications }))}
        questions={questions.map((q) => ({ id: q.id, label: q.label, placeholder: q.placeholder, type: q.type, required: q.required, options: q.options, minLength: q.minLength, maxLength: q.maxLength, positionId: q.positionId, active: q.active }))}
      />
    </>
  );
}
