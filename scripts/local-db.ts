/**
 * Startet eine echte, lokale PostgreSQL-Instanz für die Entwicklung (ohne Docker).
 * Daten liegen persistent in ./.data/postgres. Für Produktion: docker-compose (siehe docs/DEPLOYMENT.md).
 *
 *   npm run db:local
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const port = Number(process.env.LOCAL_PG_PORT ?? 54329);
const dataDir = path.resolve(".data/postgres");
const password = process.env.LOCAL_PG_PASSWORD ?? "nexora_local";

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "nexora",
    password,
    port,
    persistent: true,
    // UTF-8 erzwingen (Windows würde sonst WIN1252 wählen → Emojis/Unicode nicht speicherbar)
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });

  const fresh = !existsSync(path.join(dataDir, "PG_VERSION"));
  if (fresh) {
    console.log("[db] Initialisiere neuen Cluster in", dataDir);
    await pg.initialise();
  }
  await pg.start();
  if (fresh) await pg.createDatabase("nexora");

  console.log(`[db] PostgreSQL läuft auf Port ${port}`);
  console.log(`[db] DATABASE_URL=postgresql://nexora:${password}@localhost:${port}/nexora`);

  const shutdown = async () => {
    console.log("\n[db] Stoppe PostgreSQL …");
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[db] Fehler:", err);
  process.exit(1);
});
