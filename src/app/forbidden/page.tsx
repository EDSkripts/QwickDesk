import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="grid size-12 place-items-center rounded-2xl border bg-card">
        <ShieldX className="size-5 text-muted-foreground" />
      </span>
      <h1 className="text-2xl font-semibold">Kein Zugriff</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Für diesen Bereich fehlt dir die nötige Berechtigung. Wende dich bei Bedarf an die Teamleitung.
      </p>
      <Button asChild variant="outline" className="rounded-full">
        <Link href="/dashboard">Zum Dashboard</Link>
      </Button>
    </main>
  );
}
