import Link from "next/link";
import { t } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/common/language-switch";
import { Logo } from "@/components/brand/logo";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden bg-black px-4 py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-1/3 h-[560px] w-[860px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(59_130_246/0.10),transparent)]" />
      </div>
      <div className="relative w-full max-w-[400px]">
        <Link href="/" className="mb-12 flex justify-center">
          <Logo size="lg" />
        </Link>
        <div className="nx-card p-7 shadow-[0_30px_80px_-40px_rgb(0_0_0/0.8)] sm:p-8">
          <h1 className="text-xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
          <div className="mt-7">{children}</div>
        </div>
        <div className="mt-6 flex justify-center"><LanguageSwitch /></div>
        <p className="mt-4 text-center text-xs text-muted-foreground/70">
          {t("QwickDesk – der All-in-One-Bot für deine Discord-Community.")}
        </p>
      </div>
    </main>
  );
}

export function FormMessage({ error, success }: { error?: string; success?: string }) {
  if (!error && !success) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={
        error
          ? "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          : "rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success"
      }
    >
      {error ?? success}
    </p>
  );
}
