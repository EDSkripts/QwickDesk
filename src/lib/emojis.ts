/**
 * Emoji-Auswahl fürs Dashboard (Ticket-Antworten). Standard-Unicode-Emojis – Discord zeigt sie
 * genauso an. Jede Zeile: Emoji + deutsche Suchbegriffe; EN_WORDS ergänzt die englischen.
 */
import { t } from "@/lib/i18n";
export type EmojiGroup = { key: string; label: string; icon: string; items: { e: string; k: string }[] };

/** Englische Suchbegriffe zu den deutschen Wörtern der Listen */
const EN_WORDS: Record<string, string> = {"achtung":"attention","aktualisieren":"refresh update","angst":"fear scared","anhang":"attachment","ankündigung":"announcement","applaus":"applause","augen":"eyes","augenbraue":"eyebrow","augenrollen":"eyeroll","ausdruckslos":"expressionless","ausrufe":"exclamation","ausrufezeichen":"exclamation mark","auto":"car","begeistert":"excited","benachrichtigung":"notification","benommen":"dizzy","besorgt":"worried","beten":"pray","bier":"beer","bildschirm":"screen monitor","bitte":"please","blau":"blue","boden":"floor rofl","braun":"brown","brille":"glasses","böse":"angry evil","büroklammer":"paperclip","danke":"thanks thank you","datum":"date","daumen":"thumb","denken":"think","dokument":"document","doppelt":"double","drücken":"hug press","einigung":"agreement","einkaufswagen":"cart shopping","einstellungen":"settings","engel":"angel","entsperrt":"unlocked","enttäuscht":"disappointed","erde":"earth","erledigt":"done","erleichtert":"relieved","erröten":"blush","erschöpft":"exhausted","erstaunt":"astonished","erster":"first","explodiert":"exploding","fahrzeug":"vehicle","falsch":"wrong","fehler":"error bug","feiern":"celebrate","fertig":"done finished","feuer":"fire","feuerwehr":"fire truck","fieber":"fever","flehen":"pleading","fluchen":"swearing","foto":"photo","frage":"question","fragezeichen":"question mark","freude":"joy","freundlich":"friendly","frieren":"freezing","froh":"glad","funkeln":"sparkle","funkelnd":"sparkling","gebrochenes":"broken","gedanke":"thought","gehirn":"brain","geist":"ghost","gelb":"yellow","geld":"money","genervt":"annoyed","geschenk":"gift present","gesperrt":"locked","glocke":"bell","glänzend":"shiny","glück":"luck","glücklich":"happy","glückwunsch":"congratulations","glühbirne":"light bulb","grimasse":"grimace","grinsen":"grin","grün":"green","gut":"good","gähnen":"yawn","haken":"check mark","hallo":"hello","handschlag":"handshake","haufen":"poop pile","haus":"house home","heiß":"hot","herz":"heart","herzaugen":"heart eyes","herzen":"hearts","heulen":"crying","hilfe":"help","hoch":"up","hundert":"hundred","hände":"hands","idee":"idea","ja":"yes","kacke":"poop","kaffee":"coffee","kalender":"calendar","kalt":"cold","kamera":"camera","karte":"card map","kichern":"giggle","klatschen":"clap","konfetti":"confetti","kopf":"head","kopfhörer":"headphones","krank":"sick","krankenwagen":"ambulance","kreis":"circle","kreisend":"revolving","kreuz":"cross","kuss":"kiss","lachen":"laugh","laden":"loading store","lautsprecher":"speaker","lecker":"yummy","leise":"quiet","liebe":"love","lieferung":"delivery","lila":"purple","links":"left","lizenz":"license","lustig":"funny","lächeln":"smile","maske":"mask","maus":"mouse","megafon":"megaphone","mund":"mouth","musik":"music","muskel":"muscle","müde":"tired","nachdenken":"thinking","nachdenklich":"thoughtful","nein":"no","neu":"new","notiz":"note","oben":"up","offen":"open","offene":"open","ordner":"folder","paket":"package","perfekt":"perfect","pfeil":"arrow","pokal":"trophy","polizei":"police","prüfen":"check","rechts":"right","reparatur":"repair","roboter":"robot","rot":"red","ruf":"call","runter":"down","sack":"bag","sanduhr":"hourglass","schauen":"look","schelmisch":"smirk","schild":"shield","schlafen":"sleep","schlagend":"beating","schlecht":"bad","schloss":"lock","schlüssel":"key","schnauben":"huff","schock":"shock","schraubenschlüssel":"wrench","schreiben":"write","schreien":"scream","schutz":"protection","schwarz":"black","schweigen":"silence","schweiß":"sweat","schwindelig":"dizzy","schwitzen":"sweat","sieg":"victory","sieger":"winner","skeptisch":"skeptical","sonnenbrille":"sunglasses","spielen":"play","sprachlos":"speechless","sprechblase":"speech bubble","stark":"strong","staunen":"amazed","stern":"star","sternaugen":"star eyes","stopp":"stop","tastatur":"keyboard","teufel":"devil","tipp":"tip","tot":"dead","totenkopf":"skull","traurig":"sad","tränen":"tears","tschüss":"bye","umarmung":"hug","unschuldig":"innocent","unten":"down","verboten":"forbidden","verlegen":"embarrassed","verliebt":"in love","verrückt":"crazy","verstanden":"understood","verwirrt":"confused","verzweifelt":"desperate","wachsend":"growing","warnung":"warning","warten":"wait","wecker":"alarm clock","weinen":"cry","weiß":"white","welt":"world","werkzeug":"tool","werkzeuge":"tools","werkzeugkasten":"toolbox","wichtig":"important","wiederholen":"repeat","winken":"wave","wütend":"angry","zahlung":"payment","zahnrad":"gear","zeigefinger":"index finger","zeigen":"point","zeit":"time","zu":"closed","zunge":"tongue","zwei":"two","zwinkern":"wink","zähne":"teeth","überlegen":"thinking","überrascht":"surprised"};

const g = (key: string, label: string, icon: string, list: string): EmojiGroup => ({
  key, icon, get label() { return t(label); },
  items: list.trim().split("\n").map((l) => {
    const [e, ...k] = l.trim().split(" ");
    const de = k.map((w) => w.toLowerCase());
    return { e, k: [...de, ...de.map((w) => EN_WORDS[w] ?? "")].join(" ").trim() };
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

/** Suche über Emoji sowie deutsche und englische Begriffe (alle Wörter müssen passen). */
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
