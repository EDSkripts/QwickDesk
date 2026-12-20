import { NextResponse } from "next/server";
import { loadPartners } from "@/lib/server/partners";
import { readStoredFile } from "@/lib/server/storage";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

/** Öffentlich: hochgeladenes Partner-Logo (nur Bilder, nur von eingetragenen Partnern). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const p = (await loadPartners()).find((x) => x.id === id && x.enabled);
  if (!p || !p.logo.startsWith("upload:")) return new NextResponse(null, { status: 404 });
  const rel = p.logo.slice("upload:".length);
  const type = TYPES[rel.split(".").pop()?.toLowerCase() ?? ""];
  if (!type) return new NextResponse(null, { status: 404 });
  try {
    const data = await readStoredFile(rel);
    return new NextResponse(new Uint8Array(data), {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
