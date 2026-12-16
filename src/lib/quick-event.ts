/**
 * Schnelleingabe für Termine, z. B. „Meeting mit Pam morgen 15:30“, „Zahnarzt Fr 9 Uhr 30 min“,
 * „Support-Call 18.12. 14-15 Uhr #12“. Ohne Uhrzeit wird der Termin ganztägig.
 */
export type QuickEvent = { title: string; start: Date; end: Date; allDay: boolean; ticketNumber: number | null };

const WEEKDAYS: [RegExp, number][] = [
  [/^(mo|mon|montag)$/, 1], [/^(di|die|dienstag)$/, 2], [/^(mi|mittwoch)$/, 3], [/^(do|don|donnerstag)$/, 4],
  [/^(fr|fre|freitag)$/, 5], [/^(sa|samstag)$/, 6], [/^(so|sonntag)$/, 0],
];

const at = (d: Date, h: number, m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0);
const dayOnly = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());

export function parseQuickEvent(input: string, now = new Date()): QuickEvent | null {
  let text = ` ${input.trim().replace(/\s+/g, " ")} `;
  if (text.trim().length < 2) return null;
  const take = (re: RegExp) => {
    const m = text.match(re);
    if (m) text = text.replace(m[0], " ");
    return m;
  };

  // Ticket „#12“
  const t = take(/\s#(\d{1,7})(?=\s)/);
  const ticketNumber = t ? Number(t[1]) : null;

  // Dauer „30 min“, „2 std“, „1,5h“
  let durationMin: number | null = null;
  const dur = take(/\s(\d+(?:[.,]\d+)?)\s?(min|minuten|std|stunden|h)(?=\s)/i);
  if (dur) {
    const v = Number(dur[1].replace(",", "."));
    durationMin = /^min/i.test(dur[2]) ? Math.round(v) : Math.round(v * 60);
  }

  // Uhrzeit, auch als Spanne „14-15 Uhr“ / „14:00–15:30“
  let sh: number | null = null, sm = 0, eh: number | null = null, em = 0;
  const range = take(/\s(?:von\s)?(\d{1,2})(?:[:.](\d{2}))?\s?(?:-|–|bis)\s?(\d{1,2})(?:[:.](\d{2}))?\s?(?:uhr)?(?=\s)/i);
  if (range) {
    sh = +range[1]; sm = +(range[2] ?? 0); eh = +range[3]; em = +(range[4] ?? 0);
  } else {
    const time = take(/\s(?:um\s)?(\d{1,2})[:.](\d{2})\s?(?:uhr)?(?=\s)/i) ?? take(/\s(?:um\s)?(\d{1,2})\s?uhr(?=\s)/i);
    if (time) { sh = +time[1]; sm = +(time[2] ?? 0); }
  }
  if ((sh !== null && (sh > 23 || sm > 59)) || (eh !== null && (eh > 24 || em > 59))) return null;

  // Datum
  let day = dayOnly(now);
  let dated = false;
  const rel = take(/\s(heute|morgen|übermorgen|uebermorgen)(?=\s)/i);
  if (rel) {
    const w = rel[1].toLowerCase();
    day = addDays(day, w === "heute" ? 0 : w === "morgen" ? 1 : 2);
    dated = true;
  } else {
    const dm = take(/\s(?:am\s)?(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?=\s)/);
    if (dm) {
      const y = dm[3] ? (dm[3].length === 2 ? 2000 + +dm[3] : +dm[3]) : now.getFullYear();
      const cand = new Date(y, +dm[2] - 1, +dm[1]);
      if (cand.getMonth() !== +dm[2] - 1) return null;
      // Ohne Jahr und schon vorbei → nächstes Jahr
      day = !dm[3] && cand < dayOnly(now) ? new Date(y + 1, +dm[2] - 1, +dm[1]) : cand;
      dated = true;
    } else {
      const words = text.trim().split(" ");
      for (const w of words) {
        const hit = WEEKDAYS.find(([re]) => re.test(w.toLowerCase().replace(/[.,]$/, "")));
        if (hit) {
          const diff = (hit[1] - now.getDay() + 7) % 7 || 7;
          day = addDays(dayOnly(now), diff === 7 && sh !== null && at(now, sh, sm) > now && hit[1] === now.getDay() ? 0 : diff);
          text = text.replace(` ${w} `, " ");
          dated = true;
          break;
        }
      }
    }
  }
  void dated;

  const title = text.replace(/\s(am|um|von|bis)(?=\s)/gi, " ").replace(/\s+/g, " ").trim().replace(/[,;-]+$/, "").trim() || "Termin";
  if (sh === null) {
    return { title, start: day, end: addDays(day, 1), allDay: true, ticketNumber };
  }
  const start = at(day, sh, sm);
  let end = eh !== null ? at(day, eh === 24 ? 23 : eh, eh === 24 ? 59 : em) : new Date(start.getTime() + (durationMin ?? 60) * 60_000);
  if (end <= start) end = new Date(start.getTime() + (durationMin ?? 60) * 60_000);
  return { title: title.slice(0, 160), start, end, allDay: false, ticketNumber };
}
