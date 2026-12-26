"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { t as tt } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "./form";

/** URL-basierte Filter (teilbar, serverseitig ausgewertet). */
export function FilterBar({ filters, searchPlaceholder = tt("Suchen …") }: {
  filters?: { key: string; label: string; options: { value: string; label: string }[] }[];
  searchPlaceholder?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) update("q", q);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="h-9 pl-9" />
      </div>
      {filters?.map((f) => (
        <NativeSelect key={f.key} value={params.get(f.key) ?? ""} onChange={(e) => update(f.key, e.target.value)} className="sm:w-48">
          <option value="">{f.label}</option>
          {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </NativeSelect>
      ))}
    </div>
  );
}

export function Pagination({ page, pageCount }: { page: number; pageCount: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  if (pageCount <= 1) return null;
  const go = (p: number) => {
    const next = new URLSearchParams(params.toString());
    next.set("page", String(p));
    router.push(`${pathname}?${next.toString()}`);
  };
  return (
    <div className="mt-4 flex items-center justify-end gap-2 text-sm text-muted-foreground">
      <button disabled={page <= 1} onClick={() => go(page - 1)} className="rounded-lg border px-3 py-1.5 transition-colors hover:text-foreground disabled:opacity-40">{tt("Zurück")}</button>
      <span className="nx-num px-2">{tt("Seite")} {page} / {pageCount}</span>
      <button disabled={page >= pageCount} onClick={() => go(page + 1)} className="rounded-lg border px-3 py-1.5 transition-colors hover:text-foreground disabled:opacity-40">{tt("Weiter")}</button>
    </div>
  );
}
