import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden px-4 py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-30%] h-[640px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(79_140_255/0.14),transparent)]" />
      </div>
      <div className="relative w-full max-w-[400px]">
        <Link href="/" className="mb-10 flex justify-center">
          <Logo />
        </Link>
        <div className="nx-card p-7 shadow-[0_30px_80px_-40px_rgb(0_0_0/0.8)] sm:p-8">
          <h1 className="text-xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
          <div className="mt-7">{children}</div>
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground/70">
          Zugang nur für autorisierte Teammitglieder. Eine öffentliche Registrierung gibt es nicht.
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
