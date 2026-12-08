import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Avatar: Bild über die geschützte Avatar-Route, sonst Initialen auf neutralem Grund. */
export function UserAvatar({ userId, name, hasAvatar, className }: { userId?: string | null; name: string; hasAvatar?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-white/10 bg-secondary text-[11px] font-semibold text-foreground/80", className)}>
      {hasAvatar && userId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/avatars/${userId}`} alt="" className="size-full object-cover" />
      ) : (
        initials(name) || "?"
      )}
    </span>
  );
}
