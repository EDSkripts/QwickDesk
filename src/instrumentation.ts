/**
 * Wird einmal beim Start des Next.js-Servers ausgeführt.
 * Startet den Push-Takt (Benachrichtigungen → Web-Push/FCM), nur in der Node.js-Laufzeit.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { installDnsResilience } = await import("./lib/server/dns-resilience");
    installDnsResilience();
    const { startPushDispatcher } = await import("./lib/server/push-dispatcher");
    startPushDispatcher();
  }
}
