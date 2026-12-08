import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { recordEvent } from "@/lib/server/events";
import { addTicketMessage, createTicket, setTicketStatus } from "@/lib/services/tickets";
import { enqueueDiscord } from "@/lib/server/notify";
import { dbAvailable } from "./helpers";

const run = dbAvailable ? describe : describe.skip;
const tag = `test-${Date.now()}`;
let ticketId = "";

run("Integration (Datenbank)", () => {
  beforeAll(async () => {
    const cat = await db.ticketCategory.findFirstOrThrow({ where: { active: true } });
    const t = await createTicket({ categoryId: cat.id, subject: `Integrationstest ${tag}`, creatorName: "Test", creatorDiscordId: "123456789012345678", source: "DISCORD", actor: { id: null, label: "Test" }, discordChannelId: `chan-${tag}` });
    ticketId = t.id;
  });
  afterAll(async () => {
    if (ticketId) await db.ticket.delete({ where: { id: ticketId } }).catch(() => undefined);
    await db.discordOutbox.deleteMany({ where: { dedupeKey: { startsWith: tag } } });
    await db.rateLimitBucket.deleteMany({ where: { key: { startsWith: tag } } });
    await db.systemEvent.deleteMany({ where: { summary: { contains: tag } } });
    await db.auditLog.deleteMany({ where: { summary: { contains: tag } } });
  });

  it("Discord-Nachrichten werden über discordMessageId nur einmal gespeichert (Idempotenz)", async () => {
    const input = { ticketId, content: "Hallo", source: "DISCORD" as const, authorName: "Nutzer", isStaff: false, discordMessageId: `${Date.now()}1` };
    const first = await addTicketMessage(input);
    const second = await addTicketMessage(input);
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.message.id).toBe(first.message.id);
    expect(await db.ticketMessage.count({ where: { discordMessageId: input.discordMessageId } })).toBe(1);
  });

  it("Discord-Nachrichten erzeugen keinen Outbox-Auftrag (keine Sync-Schleife)", async () => {
    const before = await db.discordOutbox.count({ where: { type: "ticket.message" } });
    await addTicketMessage({ ticketId, content: "Noch eine", source: "DISCORD", authorName: "Nutzer", isStaff: false, discordMessageId: `${Date.now()}2` });
    expect(await db.discordOutbox.count({ where: { type: "ticket.message" } })).toBe(before);
  });

  it("Web-Antworten werden genau einmal zur Synchronisation eingereiht", async () => {
    const { message } = await addTicketMessage({ ticketId, content: "Antwort aus dem Web", source: "WEB", authorName: "Team", isStaff: true });
    expect(message.syncStatus).toBe("PENDING");
    expect(await db.discordOutbox.count({ where: { dedupeKey: `ticket-msg:${message.id}` } })).toBe(1);
    await db.discordOutbox.deleteMany({ where: { dedupeKey: `ticket-msg:${message.id}` } });
  });

  it("Statusänderungen aus Discord werden nicht zurückgespiegelt", async () => {
    const before = await db.discordOutbox.count({ where: { type: "ticket.status" } });
    await setTicketStatus({ ticketId, status: "CLOSED", actor: { id: null, label: "Test" }, source: "DISCORD", reason: tag });
    expect(await db.discordOutbox.count({ where: { type: "ticket.status" } })).toBe(before);
    const t = await db.ticket.findUniqueOrThrow({ where: { id: ticketId } });
    expect(t.status).toBe("CLOSED");
    expect(t.closedAt).not.toBeNull();
  });

  it("Outbox-Dedupe verhindert doppelte Aufträge", async () => {
    await enqueueDiscord("test.job", { a: 1 }, `${tag}:dedupe`);
    await enqueueDiscord("test.job", { a: 1 }, `${tag}:dedupe`);
    expect(await db.discordOutbox.count({ where: { dedupeKey: `${tag}:dedupe` } })).toBe(1);
  });

  it("Rate Limiter blockiert nach dem Limit", async () => {
    const key = `${tag}:rl`;
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await rateLimit(key, 3, 60)).ok);
    expect(results).toEqual([true, true, true, false]);
  });

  it("recordEvent protokolliert ohne sensible Werte", async () => {
    const ev = await recordEvent({
      type: "test", category: "system", module: "Test", actor: { id: null, label: "Test" }, source: "SYSTEM", report: false,
      summary: `Test ${tag} https://discord.com/api/webhooks/1/abc`, audit: { action: "test", newValue: { password: "geheim123", token: "xyz", ok: 1 } },
    });
    expect(ev.summary).not.toContain("webhooks/1");
    const audit = await db.auditLog.findFirstOrThrow({ where: { summary: { contains: tag } } });
    expect(JSON.stringify(audit.newValue)).not.toContain("geheim123");
    expect(JSON.stringify(audit.newValue)).not.toContain("xyz");
  });
});
