// Muss als erstes importiert werden: lädt .env, bevor der Prisma-Client erstellt wird.
import "dotenv/config";
import { installDnsResilience } from "@/lib/server/dns-resilience";

// DNS-Aussetzer am VPS abfangen (Wiederholen + Zwischenspeicher) – betrifft alle Discord-Aufrufe
installDnsResilience();
