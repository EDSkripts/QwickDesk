import { z } from "zod";

/** Eskalationsstufen für Tickets (Stufe 1 = erste Eskalation, höher = höhere Teammitglieder) */
export const escalationLevelSchema = z.object({
  name: z.string().trim().min(1, "Name der Stufe fehlt").max(40),
  roleIds: z.array(z.string().regex(/^\d{17,20}$/)).max(10),
});
export const escalationSchema = z.array(escalationLevelSchema).max(5);
export type EscalationLevel = z.infer<typeof escalationLevelSchema>;

export function parseEscalation(raw: unknown): EscalationLevel[] {
  const r = escalationSchema.safeParse(raw);
  return r.success ? r.data : [];
}
