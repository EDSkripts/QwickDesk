(()=>{"use strict";module.exports=[979762,a=>{var b=a.i(164831);let c={name:"archive",size:24,node:[["rect",{width:"20",height:"5",x:"2",y:"3",rx:"1",key:"1wp1u1"}],["path",{d:"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8",key:"1s80jp"}],["path",{d:"M10 12h4",key:"a56b0p"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],979762)},925917,a=>{var b=a.i(164831);let c={name:"face-slightly-smiling",size:24,node:[["path",{d:"M15 10V9",key:"4dkmfx"}],["path",{d:"M16.472 15a6 6 0 0 1-8.943 0",key:"rfp2pa"}],["path",{d:"M9 10V9",key:"1lazqi"}],["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}]],aliases:["smile"]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],925917)},223297,a=>{var b=a.i(187924),c=a.i(572131),d=a.i(925917),e=a.i(866718),f=a.i(599209),g=a.i(90564),h=a.i(13983);let i="nexora.recentEmojis",j=()=>{try{return JSON.parse(localStorage.getItem(i)??"[]").filter(a=>"string"==typeof a).slice(0,24)}catch{return[]}};a.s(["f",0,function({onPick:a,className:k,compact:l=!1}){let[m,n]=(0,c.useState)(!1),[o,p]=(0,c.useState)(""),[q,r]=(0,c.useState)(g.z[0].key),[s,t]=(0,c.useState)([]),u=o.trim()?(0,g.H)(o).map(a=>a.e):null,v=g.z.find(a=>a.key===q)??g.z[0],w=c=>(0,b.jsx)("div",{className:"grid grid-cols-8 gap-0.5",children:c.map(c=>(0,b.jsx)("button",{type:"button",onClick:()=>(b=>{a(b);let c=[b,...j().filter(a=>a!==b)].slice(0,24);try{localStorage.setItem(i,JSON.stringify(c))}catch{}t(c)})(c),title:c,"aria-label":`Emoji ${c} einf\xfcgen`,className:"grid size-8 place-items-center rounded-md text-lg leading-none hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none",children:c},c))});return(0,b.jsxs)(f.V,{open:m,onOpenChange:a=>{n(a),a&&(t(j()),p(""))},children:[l?(0,b.jsx)(f.J,{"aria-label":"Emoji einfügen",title:"Emoji einfügen",className:(0,h.f)("grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-white/[0.06] hover:text-foreground focus-visible:bg-white/[0.06]",k),children:(0,b.jsx)(d.f,{className:"size-5"})}):(0,b.jsxs)(f.J,{className:(0,h.f)("inline-flex items-center gap-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground",k),children:[(0,b.jsx)(d.f,{className:"size-3.5"})," Emoji"]}),(0,b.jsxs)(f.T,{align:"start",className:"w-[19rem] p-2",children:[(0,b.jsx)(e.f,{autoFocus:!0,value:o,onChange:a=>p(a.target.value),placeholder:"Suchen, z. B. danke, haken, party …","aria-label":"Emoji suchen",className:"mb-2 h-8"}),u?u.length?w(u):(0,b.jsx)("p",{className:"px-1 py-4 text-center text-xs text-muted-foreground",children:"Nichts gefunden."}):(0,b.jsxs)(b.Fragment,{children:[s.length>0&&(0,b.jsxs)("div",{className:"mb-2",children:[(0,b.jsx)("p",{className:"mb-1 px-1 text-[11px] text-muted-foreground",children:"Zuletzt benutzt"}),w(s.slice(0,8))]}),(0,b.jsx)("div",{className:"mb-1.5 flex gap-0.5 border-b pb-1.5",role:"tablist","aria-label":"Emoji-Kategorien",children:g.z.map(a=>(0,b.jsx)("button",{type:"button",role:"tab","aria-selected":q===a.key,title:a.label,"aria-label":a.label,onClick:()=>r(a.key),className:(0,h.f)("grid size-8 place-items-center rounded-md text-base",q===a.key?"bg-white/10":"opacity-60 hover:opacity-100"),children:a.icon},a.key))}),(0,b.jsx)("p",{className:"mb-1 px-1 text-[11px] text-muted-foreground",children:v.label}),(0,b.jsx)("div",{className:"max-h-56 overflow-y-auto pr-1",children:w(v.items.map(a=>a.e))})]})]})]})}])},90564,a=>{let b=(a,b,c,d)=>({key:a,label:b,icon:c,items:d.trim().split("\n").map(a=>{let[b,...c]=a.trim().split(" ");return{e:b,k:c.join(" ").toLowerCase()}})}),c=[b("smileys","Smileys","😀",`
😀 grinsen lachen freude
😃 lachen freude gl\xfccklich
😄 lachen gl\xfccklich
😁 grinsen z\xe4hne
😆 lachen lustig
😅 schwitzen erleichtert puh
😂 tr\xe4nen lachen lustig
🤣 lachen boden lustig
🙂 l\xe4cheln freundlich
😉 zwinkern
😊 l\xe4cheln err\xf6ten froh
😇 engel unschuldig
🥰 verliebt herzen
😍 herzaugen verliebt
🤩 sternaugen begeistert wow
😘 kuss
😋 lecker
😛 zunge
😜 zwinkern zunge verr\xfcckt
🤪 verr\xfcckt
🤗 umarmung danke
🤭 kichern hoppla
🤫 psst leise
🤔 nachdenken \xfcberlegen hmm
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
😪 m\xfcde
😴 schlafen m\xfcde
😷 krank maske
🤒 krank fieber
🥵 hei\xdf schwitzen
🥶 kalt frieren
🥴 benommen
😵 schwindelig
🤯 kopf explodiert schock
🤠 cowboy
🥳 party feiern
😎 cool sonnenbrille
🤓 nerd brille
🧐 monokel pr\xfcfen
😕 verwirrt
😟 besorgt
🙁 traurig
😮 \xfcberrascht staunen
😲 erstaunt
😳 err\xf6ten verlegen
🥺 bitte flehen
😢 weinen traurig
😭 heulen weinen
😱 schreien schock angst
😖 verzweifelt
😞 entt\xe4uscht
😓 schwei\xdf
😩 ersch\xf6pft
😫 m\xfcde fertig
🥱 g\xe4hnen m\xfcde
😤 schnauben w\xfctend
😡 w\xfctend rot
😠 b\xf6se w\xfctend
🤬 fluchen w\xfctend
😈 teufel grinsen
💀 totenkopf tot
💩 haufen kacke
🤡 clown
👻 geist
👽 alien
🤖 roboter bot
`),b("gestures","Gesten","👍",`
👍 daumen hoch gut ok ja
👎 daumen runter schlecht nein
👌 ok perfekt
✌️ peace sieg
🤞 daumen dr\xfccken gl\xfcck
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
👋 winken hallo tsch\xfcss
👏 klatschen applaus
🙌 h\xe4nde hoch feiern
👐 offene h\xe4nde
🤲 h\xe4nde
🤝 handschlag deal einigung
🙏 bitte danke beten
✍️ schreiben
💪 stark muskel
🫡 salut verstanden
🫶 herz h\xe4nde
👀 augen schauen
🧠 gehirn denken
`),b("hearts","Herzen","❤️",`
❤️ herz rot liebe
🧡 herz orange
💛 herz gelb
💚 herz gr\xfcn
💙 herz blau
💜 herz lila
🖤 herz schwarz
🤍 herz wei\xdf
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
`),b("objects","Dinge","🎉",`
🎉 party konfetti feiern gl\xfcckwunsch
🎊 konfetti
🎁 geschenk
🏆 pokal sieger
🥇 gold erster
⭐ stern
🌟 stern gl\xe4nzend
✨ funkeln neu
🔥 feuer hei\xdf stark
💯 hundert perfekt
💡 idee gl\xfchbirne tipp
🔧 werkzeug schraubenschl\xfcssel fix
🛠️ werkzeuge reparatur
⚙️ zahnrad einstellungen
🔨 hammer
🧰 werkzeugkasten
🔒 schloss gesperrt
🔓 entsperrt offen
🔑 schl\xfcssel lizenz
🛡️ schild schutz
📌 pin wichtig
📎 b\xfcroklammer anhang
📝 notiz schreiben
📄 dokument
📁 ordner
📦 paket lieferung
📢 lautsprecher ank\xfcndigung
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
🎧 kopfh\xf6rer musik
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
`),b("symbols","Symbole","✅",`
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
❕ ausrufezeichen wei\xdf
❔ frage wei\xdf
‼️ doppelt ausrufezeichen
⁉️ ausrufe frage
ℹ️ info information
🆕 neu
🆗 ok
🆘 hilfe sos
🔴 rot kreis
🟠 orange kreis
🟡 gelb kreis
🟢 gr\xfcn kreis
🔵 blau kreis
🟣 lila kreis
⚫ schwarz kreis
⚪ wei\xdf kreis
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
`)],d=c.flatMap(a=>a.items);a.s(["H",0,function(a,b=64){let c=a.toLowerCase().trim().split(/\s+/).filter(Boolean);return c.length?d.filter(a=>c.every(b=>a.k.includes(b)||a.e===b)).slice(0,b):[]},"a",0,function(a,b,c,d,e=4e3){let f=Math.max(0,Math.min(c,a.length)),g=Math.max(f,Math.min(d,a.length)),h=a.slice(0,f)+b+a.slice(g);return h.length>e?{text:a,cursor:g}:{text:h,cursor:f+b.length}},"z",0,c])}];})()

//# sourceMappingURL=_0nzkrj1wdn4z1._.js.map