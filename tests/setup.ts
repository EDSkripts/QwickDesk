import "dotenv/config";
import { randomBytes } from "node:crypto";

process.env.APP_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
// Bestehende Tests prüfen die deutschen Texte
(globalThis as unknown as { __qdLocale: () => "de" | "en" }).__qdLocale = () => "de";
// Reports in Tests nie wirklich senden
delete process.env.DISCORD_WEBHOOK_URL;
