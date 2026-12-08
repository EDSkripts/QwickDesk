import { AuthShell } from "../auth-shell";
import { ResetForm } from "./reset-form";
import type { PageArgs } from "@/lib/types";

export default async function ResetPasswordPage({ searchParams }: PageArgs) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return (
    <AuthShell title="Neues Passwort festlegen" subtitle="Mindestens 10 Zeichen, mit Buchstaben und Zahlen.">
      <ResetForm token={token} />
    </AuthShell>
  );
}
