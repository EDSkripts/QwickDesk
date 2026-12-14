/**
 * Emoji-Auswahl fürs Dashboard (Ticket-Antworten). Standard-Unicode-Emojis – Discord zeigt sie
 * genauso an. Jede Zeile: Emoji + deutsche Suchbegriffe.
 */
export type EmojiGroup = { key: string; label: string; icon: string; items: { e: string; k: string }[] };

const g = (key: string, label: string, icon: string, list: string): EmojiGroup => ({
  key, label, icon,
  items: list.trim().split("\n").map((l) => {
    const [e, ...k] = l.trim().split(" ");
    return { e, k: k.join(" ").toLowerCase() };
  }),
});

export const EMOJI_GROUPS: EmojiGroup[] = [
  g("smileys", "Smileys", "😀", `
😀 grinsen lachen freude
😃 lachen freude glücklich
😄 lachen glücklich
😁 grinsen zähne
😆 lachen lustig
😅 schwitzen erleichtert puh
😂 tränen lachen lustig
🤣 lachen boden lustig
🙂 lächeln freundlich
😉 zwinkern
😊 lächeln erröten froh
😇 engel unschuldig
🥰 verliebt herzen
😍 herzaugen verliebt
🤩 sternaugen begeistert wow
😘 kuss
😋 lecker
😛 zunge
😜 zwinkern zunge verrückt
🤪 verrückt
🤗 umarmung danke
🤭 kichern hoppla
🤫 psst leise
🤔 nachdenken überlegen hmm
🤐 mund zu schweigen
🤨 skeptisch augenbraue
😐 neutral
😑 ausdruckslos
😶 sprachlos
😏 grinsen schelmisch
😒 genervt
🙄 augenrollen
😬 grimasse oops
😌 erleichtert
😔 nachdenklich traurig
😪 müde
😴 schlafen müde
😷 krank maske
🤒 krank fieber
🥵 heiß schwitzen
🥶 kalt frieren
🥴 benommen
😵 schwindelig
🤯 kopf explodiert schock
🤠 cowboy
🥳 party feiern
😎 cool sonnenbrille
🤓 nerd brille
🧐 monokel prüfen
😕 verwirrt
😟 besorgt
🙁 traurig
😮 überrascht staunen
😲 erstaunt
😳 erröten verlegen
🥺 bitte flehen
😢 weinen traurig
😭 heulen weinen
😱 schreien schock angst
😖 verzweifelt
😞 enttäuscht
😓 schweiß
😩 erschöpft
😫 müde fertig
🥱 gähnen müde
😤 schnauben wütend
😡 wütend rot
😠 böse wütend
🤬 fluchen wütend
😈 teufel grinsen
💀 totenkopf tot
💩 haufen kacke
🤡 clown
👻 geist
👽 alien
🤖 roboter bot
`),
  g("gestures", "Gesten", "👍", `
👍 daumen hoch gut ok ja
👎 daumen runter schlecht nein
👌 ok perfekt
✌️ peace sieg
🤞 daumen drücken glück
🤟 love you
🤘 rock
🤙 ruf an
👈 links zeigen
👉 rechts zeigen
👆 oben zeigen
👇 unten zeigen
☝️ zeigefinger achtung
✋ hand stopp
🤚 hand
🖐️ hand finger
🖖 vulkanier
👋 winken hallo tschüss
👏 klatschen applaus
🙌 hände hoch feiern
👐 offene hände
🤲 hände
🤝 handschlag deal einigung
🙏 bitte danke beten
✍️ schreiben
💪 stark muskel
🫡 salut verstanden
🫶 herz hände
👀 augen schauen
🧠 gehirn denken
`),
  g("hearts", "Herzen", "❤️", `
❤️ herz rot liebe
🧡 herz orange
💛 herz gelb
💚 herz grün
💙 herz blau
💜 herz lila
🖤 herz schwarz
🤍 herz weiß
🤎 herz braun
💔 gebrochenes herz
❣️ herz ausrufezeichen
💕 zwei herzen
💞 herzen kreisend
💓 herz schlagend
💗 herz wachsend
💖 herz funkelnd
💘 herz pfeil
💝 herz geschenk
`),
  g("objects", "Dinge", "🎉", `
🎉 party konfetti feiern glückwunsch
🎊 konfetti
🎁 geschenk
🏆 pokal sieger
🥇 gold erster
⭐ stern
🌟 stern glänzend
✨ funkeln neu
🔥 feuer heiß stark
💯 hundert perfekt
💡 idee glühbirne tipp
🔧 werkzeug schraubenschlüssel fix
🛠️ werkzeuge reparatur
⚙️ zahnrad einstellungen
🔨 hammer
🧰 werkzeugkasten
🔒 schloss gesperrt
🔓 entsperrt offen
🔑 schlüssel lizenz
🛡️ schild schutz
📌 pin wichtig
📎 büroklammer anhang
📝 notiz schreiben
📄 dokument
📁 ordner
📦 paket lieferung
📢 lautsprecher ankündigung
📣 megafon
🔔 glocke benachrichtigung
⏰ wecker zeit
⏳ sanduhr warten
⌛ sanduhr fertig
📅 kalender datum
💻 laptop computer
🖥️ bildschirm pc
⌨️ tastatur
🖱️ maus
🎮 controller spielen gaming
🕹️ joystick
🎧 kopfhörer musik
🎵 musik note
📷 kamera foto
🎥 video kamera
💬 sprechblase chat
💭 gedanke
📧 email mail
💰 geld sack
💳 karte zahlung
🛒 einkaufswagen shop
🚗 auto fahrzeug
🚓 polizei auto
🚑 krankenwagen
🚒 feuerwehr
🏠 haus
🌍 welt erde
☕ kaffee
🍕 pizza
🍺 bier
`),
  g("symbols", "Symbole", "✅", `
✅ haken erledigt ok fertig
☑️ haken box
✔️ haken
❌ kreuz nein falsch fehler
❎ kreuz box
⚠️ warnung achtung
⛔ verboten stopp
🚫 verboten
❗ ausrufezeichen wichtig
❓ fragezeichen frage
❕ ausrufezeichen weiß
❔ frage weiß
‼️ doppelt ausrufezeichen
⁉️ ausrufe frage
ℹ️ info information
🆕 neu
🆗 ok
🆘 hilfe sos
🔴 rot kreis
🟠 orange kreis
🟡 gelb kreis
🟢 grün kreis
🔵 blau kreis
🟣 lila kreis
⚫ schwarz kreis
⚪ weiß kreis
➡️ pfeil rechts
⬅️ pfeil links
⬆️ pfeil oben
⬇️ pfeil unten
🔄 aktualisieren neu laden
🔁 wiederholen
➕ plus
➖ minus
💤 schlafen
🎫 ticket
`),
];

export const ALL_EMOJIS = EMOJI_GROUPS.flatMap((x) => x.items);

/** Suche über Emoji und deutsche Begriffe (alle Wörter müssen passen). */
export function searchEmojis(q: string, limit = 64) {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return ALL_EMOJIS.filter((x) => words.every((w) => x.k.includes(w) || x.e === w)).slice(0, limit);
}

/** Emoji an der Cursor-Position einfügen – gibt neuen Text und neue Cursor-Position zurück. */
export function insertAt(text: string, emoji: string, start: number, end: number, max = 4000) {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  const next = text.slice(0, s) + emoji + text.slice(e);
  if (next.length > max) return { text, cursor: e };
  return { text: next, cursor: s + emoji.length };
}
