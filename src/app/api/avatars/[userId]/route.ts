import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { readStoredFile } from "@/lib/server/storage";

/** Profilbilder – nur für angemeldete Teammitglieder. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  if (!(await getCurrentUser())) return new NextResponse(null, { status: 401 });
  const { userId } = await params;
  const u = await db.user.findUnique({ where: { id: userId }, select: { avatarPath: true, updatedAt: true } });
  if (!u?.avatarPath) return new NextResponse(null, { status: 404 });
  const ext = u.avatarPath.split(".").pop();
  const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "gif" ? "image/gif" : "image/jpeg";
  try {
    const data = await readStoredFile(u.avatarPath);
    return new NextResponse(new Uint8Array(data), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
