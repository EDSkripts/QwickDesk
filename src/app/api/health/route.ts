import { NextResponse } from "next/server";
import { db, markRequestTenant } from "@/lib/server/db";

/** Health-Check für Docker/Load-Balancer – gibt keine internen Details preis. */
export async function GET() {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", time: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "error", database: "unreachable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
