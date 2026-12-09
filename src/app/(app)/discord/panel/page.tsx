import { redirect } from "next/navigation";

/** Verschoben in den geschützten Bereich „Bot-Einstellungen“. */
export default function MovedPage() {
  redirect("/bot/tickets");
}
