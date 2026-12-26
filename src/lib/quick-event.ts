/**
 * Schnelleingabe für Termine, z. B. „Meeting mit Pam morgen 15:30“, „Zahnarzt Fr 9 Uhr 30 min“,
 * „Support-Call 18.12. 14-15 Uhr #12“. Ohne Uhrzeit wird der Termin ganztägig.
 */
import { t as tt, getLocale } from "@/lib/i18n";
export type QuickEvent = { title: string; start: Date; end: Date; allDay: boolean; ticketNumber: number | null };

const WEEKDAYS: [RegExp, number][] = [
  [/^(mo|mon|montag|monday)$/, 1], [/^(di|die|dienstag|tues?|tuesday)$/, 2], [/^(mi|mittwoch|wed|wednesday)$/, 3], [/^(do|don|donnerstag|thu|thurs?|thursday)$/, 4],
  [/^(fr|fre|freitag|fri|friday)$/, 5], [/^(sa|samstag|sat|saturday)$/, 6], [/^(so|sonntag|sun|sunday)$/, 0],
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
  const dur = take(/\s(\d+(?:[.,]\d+)?)\s?(minutes?|mins?|minuten|std|stunden|hours?|hrs?|h)(?=\s)/i);
  if (dur) {
    const v = Number(dur[1].replace(",", "."));
    durationMin = /^min/i.test(dur[2]) ? Math.round(v) : Math.round(v * 60);
  }

  // Uhrzeit, auch als Spanne „14-15 Uhr“ / „14:00–15:30“
  let sh: number | null = null, sm = 0, eh: number | null = null, em = 0;
  const en = getLocale() === "en";
  const range = take(new RegExp(`\\s(?:(?:von|from)\\s)?(\\d{1,2})(?:[:.](\\d{2}))?\\s?(?:-|–|bis|to)\\s?(\\d{1,2})(?:[:.](\\d{2}))?\\s?(?:uhr)?(?=\\s)(?!\\s${en ? "[ap]m" : "pm"}\\s)`, "i"));
  // Englisch: „3pm“, „3:30 pm“, „2-3:30pm“, „from 2pm to 3pm“
  const ap = en ? "\\s?(am|pm)" : "(am|pm)";
  const h12 = (h: string, half: string) => (Number(h) % 12) + (half.toLowerCase() === "pm" ? 12 : 0);
  const range12 = range ? null : take(new RegExp(`\\s(?:(?:from|at)\\s)?(\\d{1,2})(?::(\\d{2}))?(?:${ap})?\\s?(?:-|–|to)\\s?(\\d{1,2})(?::(\\d{2}))?${ap}(?=\\s)`, "i"));
  const time12 = range || range12 ? null : take(new RegExp(`\\s(?:at\\s)?(\\d{1,2})(?::(\\d{2}))?${ap}(?=\\s)`, "i"));
  if (range12 || time12) {
    const hours = range12 ? [range12[1], range12[4]] : [time12![1]];
    if (hours.some((h) => +h! < 1 || +h! > 12)) return null;
  }
  if (range12) {
    sh = h12(range12[1]!, range12[3] ?? range12[6]!); sm = +(range12[2] ?? 0); eh = h12(range12[4]!, range12[6]!); em = +(range12[5] ?? 0);
    if (!range12[3] && sh > eh) sh -= 12; // „11-1pm“ → 11 Uhr vormittags
  } else if (time12) {
    sh = h12(time12[1]!, time12[3]!); sm = +(time12[2] ?? 0);
  } else if (range) {
    sh = +range[1]; sm = +(range[2] ?? 0); eh = +range[3]; em = +(range[4] ?? 0);
  } else {
    const time = take(/\s(?:(?:um|at)\s)?(\d{1,2})[:.](\d{2})\s?(?:uhr)?(?=\s)/i) ?? take(/\s(?:um\s)?(\d{1,2})\s?uhr(?=\s)/i);
    if (time) { sh = +time[1]; sm = +(time[2] ?? 0); }
  }
  if ((sh !== null && (sh > 23 || sm > 59)) || (eh !== null && (eh > 24 || em > 59))) return null;

  // Datum
  let day = dayOnly(now);
  let dated = false;
  const rel = take(/\s(day after tomorrow|heute|morgen|übermorgen|uebermorgen|today|tomorrow)(?=\s)/i);
  if (rel) {
    const w = rel[1].toLowerCase();
    day = addDays(day, ["heute", "today"].includes(w) ? 0 : ["morgen", "tomorrow"].includes(w) ? 1 : 2);
    dated = true;
  } else {
    const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
    const mName = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
    const enDate = take(new RegExp(`\\s(?:on\\s)?(\\d{1,2})(?:st|nd|rd|th)?\\s${mName}(?:\\s(\\d{4}))?(?=\\s)`, "i"));
    const usDate = enDate ? null : take(new RegExp(`\\s(?:on\\s)?${mName}\\s(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s(\\d{4}))?(?=\\s)`, "i"));
    const month = (n: string) => String(MONTHS.indexOf(n.slice(0, 3).toLowerCase()) + 1);
    const dm = enDate ? [enDate[0], enDate[1]!, month(enDate[2]!), enDate[3]] : usDate ? [usDate[0], usDate[2]!, month(usDate[1]!), usDate[3]] : take(/\s(?:am\s)?(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?=\s)/);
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
          text = text.replace(new RegExp(` (?:on )?${w.replace(/[.,]$/, "[.,]")} `, "i"), " ");
          dated = true;
          break;
        }
      }
    }
  }
  void dated;

  const title = text.replace(/\s(am|um|von|bis)(?=\s)/gi, " ").replace(/\s+/g, " ").trim().replace(/[,;-]+$/, "").trim() || tt("Termin");
  if (sh === null) {
    return { title, start: day, end: addDays(day, 1), allDay: true, ticketNumber };
  }
  const start = at(day, sh, sm);
  let end = eh !== null ? at(day, eh === 24 ? 23 : eh, eh === 24 ? 59 : em) : new Date(start.getTime() + (durationMin ?? 60) * 60_000);
  if (end <= start) end = new Date(start.getTime() + (durationMin ?? 60) * 60_000);
  return { title: title.slice(0, 160), start, end, allDay: false, ticketNumber };
}
