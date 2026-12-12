import "server-only";
import { NextResponse } from "next/server";

/** Erlaubte Herkünfte für die öffentliche Bewerbungs-Schnittstelle (eigene Bewerbungsseite). */
function allowed() {
  return (process.env.PUBLIC_APPLY_ORIGINS ?? "https://bewerbung.maavim-modding-team.de").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const o = (origin ?? "").toLowerCase();
  if (!o || !allowed().includes(o)) return { Vary: "Origin" };
  return { "Access-Control-Allow-Origin": origin!, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600", Vary: "Origin" };
}

export function json(req: Request, body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { ...corsHeaders(req.headers.get("origin")), "Cache-Control": "no-store" } });
}

export function preflight(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get("origin")) });
}

export function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}

/** Body als JSON lesen, höchstens 64 KB. */
export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  const text = await req.text().catch(() => "");
  if (!text || text.length > 64_000) return null;
  try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
}
