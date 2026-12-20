import { requirePermission } from "@/lib/auth/dal";
import { MODULES, BOT_MODULE_KEYS } from "@/lib/bot/modules";
import { loadModuleStates } from "@/lib/server/bot-modules";
import { lockedModules } from "@/lib/server/features";
import { ModuleLockGate } from "@/components/common/module-lock";
import { BotNav } from "./bot-nav";
import { CORE_ROUTES, MODULE_ROUTES } from "./nav";

/** Geschützter Bereich: alle Bot-Einstellungen – nur mit dem Recht „bot.configure“. */
export default async function BotLayout({ children }: LayoutProps<"/bot">) {
  const user = await requirePermission("bot.configure");
  const [states, locked] = await Promise.all([loadModuleStates(), lockedModules(user.tenant?.guildId)]);
  const isLocked = (k: string) => (locked as string[]).includes(k);
  return (
    <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-xl border bg-card/40 p-2">
          <BotNav
            core={CORE_ROUTES.map((r) => ({ ...r }))}
            modules={BOT_MODULE_KEYS.map((k) => ({ href: MODULE_ROUTES[k], label: MODULES[k].label, icon: MODULES[k].icon, enabled: states[k] && !isLocked(k), wip: isLocked(k) }))}
          />
        </div>
      </aside>
      <div className="min-w-0">
        <ModuleLockGate locked={locked.filter((k) => MODULE_ROUTES[k].startsWith("/bot/")).map((k) => ({ prefix: MODULE_ROUTES[k], label: MODULES[k].label }))}>{children}</ModuleLockGate>
      </div>
    </div>
  );
}
