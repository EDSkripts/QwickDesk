(()=>{"use strict";(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,876561,a=>{var b=a.i(456420);let c={name:"archive",size:24,node:[["rect",{width:"20",height:"5",x:"2",y:"3",rx:"1",key:"1wp1u1"}],["path",{d:"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8",key:"1s80jp"}],["path",{d:"M10 12h4",key:"a56b0p"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],876561)},279202,a=>{var b=a.i(456420);let c={name:"check-check",size:24,node:[["path",{d:"M18 6 7 17l-5-5",key:"116fxf"}],["path",{d:"m22 10-7.5 7.5L13 16",key:"ke71qq"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],279202)},689664,a=>{var b=a.i(643957);a.s(["f",()=>b.f])},920360,a=>{var b=a.i(456420);let c={name:"face-slightly-smiling",size:24,node:[["path",{d:"M15 10V9",key:"4dkmfx"}],["path",{d:"M16.472 15a6 6 0 0 1-8.943 0",key:"rfp2pa"}],["path",{d:"M9 10V9",key:"1lazqi"}],["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}]],aliases:["smile"]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],920360)},806537,a=>{var b=a.i(456420);let c={name:"lock",size:24,node:[["rect",{width:"18",height:"11",x:"3",y:"11",rx:"2",ry:"2",key:"1w4ew1"}],["path",{d:"M7 11V7a5 5 0 0 1 10 0v4",key:"fwvmzm"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],806537)},515281,a=>{var b=a.i(456420);let c={name:"pencil",size:24,node:[["path",{d:"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",key:"1a8usu"}],["path",{d:"m15 5 4 4",key:"1mk7zo"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],515281)},566595,a=>{var b=a.i(456420);let c={name:"search",size:24,node:[["path",{d:"m21 21-4.34-4.34",key:"14j7rj"}],["circle",{cx:"11",cy:"11",r:"8",key:"4ej97u"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],566595)},582222,a=>{var b=a.i(843476),c=a.i(271645),d=a.i(522016),e=a.i(618566),f=a.i(846696),g=a.i(876561),h=a.i(456420);let i={name:"arrow-left",size:24,node:[["path",{d:"m12 19-7-7 7-7",key:"1l729n"}],["path",{d:"M19 12H5",key:"x3x0zl"}]]};i.node;let j=(0,h.f)(i);var k=a.i(689664),l=a.i(279202);let m={name:"hash",size:24,node:[["line",{x1:"4",x2:"20",y1:"9",y2:"9",key:"4lhtct"}],["line",{x1:"4",x2:"20",y1:"15",y2:"15",key:"vyu0kd"}],["line",{x1:"10",x2:"8",y1:"3",y2:"21",key:"1ggp8o"}],["line",{x1:"16",x2:"14",y1:"3",y2:"21",key:"weycgp"}]]};m.node;let n=(0,h.f)(m);var o=a.i(632781),p=a.i(806537);let q={name:"message-square-plus",size:24,node:[["path",{d:"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z",key:"18887p"}],["path",{d:"M12 8v6",key:"1ib9pf"}],["path",{d:"M9 11h6",key:"1fldmi"}]]};q.node;let r=(0,h.f)(q);var s=a.i(515281),t=a.i(566595);let u={name:"send-horizontal",size:24,node:[["path",{d:"M22 12H6",key:"1wcoib"}],["path",{d:"M3.1 5.43a1 1 0 0 1 1.28-1.35l17 7a1 1 0 0 1 0 1.84l-17 7a1 1 0 0 1-1.28-1.35l2.5-5.28a3 3 0 0 0 0-2.58z",key:"yaz3nu"}]],aliases:["send-horizonal"]};u.node;let v=(0,h.f)(u);var w=a.i(759659),x=a.i(882303),y=a.i(519455),z=a.i(624687),A=a.i(897085),B=a.i(793479),C=a.i(699375),D=a.i(257428);function E({open:a,onOpenChange:d,title:e,initial:f,team:g,me:h,pending:i,onSubmit:j}){let[k,l]=(0,c.useState)(f.private),[m,n]=(0,c.useState)(()=>new Set([...f.memberIds,h])),[o,q]=(0,c.useState)(""),r=(0,c.useMemo)(()=>{let a=o.trim().toLowerCase();return g.filter(b=>!a||b.name.toLowerCase().includes(a)||b.username.toLowerCase().includes(a))},[g,o]);return(0,b.jsxs)(A.Y,{open:a,onOpenChange:d,title:e,pending:i,onSubmit:a=>j({name:String(a.get("name")??""),description:String(a.get("description")??""),private:k,memberIds:k?[...m]:[]}),children:[(0,b.jsx)(A.i,{label:"Name",htmlFor:"ch-name",children:(0,b.jsx)(B.f,{id:"ch-name",name:"name",required:!0,maxLength:40,defaultValue:f.name,placeholder:"z. B. support-team"})}),(0,b.jsx)(A.i,{label:"Beschreibung",htmlFor:"ch-desc",children:(0,b.jsx)(B.f,{id:"ch-desc",name:"description",maxLength:200,defaultValue:f.description})}),(0,b.jsxs)("label",{className:"flex items-start gap-3 rounded-lg border p-3 text-sm",children:[(0,b.jsx)(C.f,{checked:k,onCheckedChange:l,className:"mt-0.5","aria-label":"Privater Kanal"}),(0,b.jsxs)("span",{children:[(0,b.jsxs)("span",{className:"flex items-center gap-1.5 font-medium",children:[(0,b.jsx)(p.f,{className:"size-3.5"})," Privater Kanal"]}),(0,b.jsx)("span",{className:"block text-xs text-muted-foreground",children:"Nur die ausgewählten Mitglieder sehen den Kanal und seine Nachrichten. Alle anderen sehen ihn gar nicht."})]})]}),k&&(0,b.jsxs)("div",{className:"space-y-2",children:[(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2",children:[(0,b.jsxs)("span",{className:"flex items-center gap-1.5 text-sm font-medium",children:[(0,b.jsx)(x.f,{className:"size-4"})," Mitglieder"]}),(0,b.jsxs)("span",{className:"text-xs text-muted-foreground",children:[m.size," ausgewählt"]})]}),(0,b.jsx)(B.f,{value:o,onChange:a=>q(a.target.value),placeholder:"Teammitglied suchen …","aria-label":"Teammitglied suchen",className:"h-8"}),(0,b.jsxs)("div",{className:"max-h-60 space-y-0.5 overflow-y-auto rounded-lg border p-1",children:[r.map(a=>{let c=a.id===h;return(0,b.jsxs)("label",{className:"flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-white/[0.04]",children:[(0,b.jsx)(D.f,{checked:m.has(a.id),disabled:c,onCheckedChange:b=>{let c,d;return c=a.id,d=!!b,n(a=>{let b=new Set(a);return d?b.add(c):b.delete(c),b.add(h),b})},"aria-label":`${a.name} als Mitglied`}),(0,b.jsx)("span",{className:"min-w-0 flex-1 truncate",children:a.name}),(0,b.jsx)("span",{className:"shrink-0 text-xs text-muted-foreground",children:c?"du":`@${a.username}`})]},a.id)}),!r.length&&(0,b.jsx)("p",{className:"px-2 py-3 text-center text-xs text-muted-foreground",children:"Niemand gefunden."})]})]})]})}var F=a.i(50536),G=a.i(861762),H=a.i(732953),I=a.i(421346),J=a.i(175379),K=a.i(179862),L=a.i(95187);let M=(0,L.createServerReference)("7f746032284e4a53377b4ba6c54b1f17246d40cb56",L.callServer,void 0,L.findSourceMapURL,"archiveChannel"),N=(0,L.createServerReference)("7f00d34a28675f2ee404298348c0ad816f2d511d53",L.callServer,void 0,L.findSourceMapURL,"createChannel"),O=(0,L.createServerReference)("7f6ad7961cb3e89d06e447ea1e0de84e0b68c1c945",L.callServer,void 0,L.findSourceMapURL,"deleteChat"),P=(0,L.createServerReference)("7fe5de59a6bd2ce3ad1bc3887bb3efaec69b932875",L.callServer,void 0,L.findSourceMapURL,"editChat"),Q=(0,L.createServerReference)("7f38e6de82fed74577dc12137e9a2949dfd2615df2",L.callServer,void 0,L.findSourceMapURL,"sendChat"),R=(0,L.createServerReference)("7f2f0a19de32b313015b1698ad01693d1bd750a867",L.callServer,void 0,L.findSourceMapURL,"updateChannel");function S({c:a,size:c="md"}){return(0,b.jsxs)("span",{className:(0,K.f)("relative grid shrink-0 place-items-center rounded-full border border-white/10 bg-gradient-to-br from-white/[0.14] to-white/[0.03] font-semibold text-foreground/90","md"===c?"size-12 text-sm":"size-10 text-xs"),children:[(0,J.u)(a.name)||(0,b.jsx)(n,{className:"size-4"}),a.private&&(0,b.jsx)("span",{className:"absolute -right-0.5 -bottom-0.5 grid size-4.5 place-items-center rounded-full border border-background bg-[#1b1b1e]",title:"Privater Chat",children:(0,b.jsx)(p.f,{className:"size-2.5"})})]})}function T({text:a,me:c,mine:d}){return(0,b.jsx)(b.Fragment,{children:(function(a){let b=[],c=0;for(let d of a.matchAll(/(https?:\/\/[^\s<>"]+)|(`[^`\n]+`)|((?:^|(?<=[\s(]))@[\w.-]{2,32})/g))d.index>c&&b.push({t:"text",v:a.slice(c,d.index)}),d[1]?b.push({t:"link",v:d[1]}):d[2]?b.push({t:"code",v:d[2].slice(1,-1)}):b.push({t:"mention",v:d[0]}),c=d.index+d[0].length;return c<a.length&&b.push({t:"text",v:a.slice(c)}),b})(a).map((a,e)=>{if("link"===a.t)return(0,b.jsx)("a",{href:a.v,target:"_blank",rel:"noopener noreferrer nofollow",className:(0,K.f)("break-all underline underline-offset-2",d?"":"text-sky-300"),children:a.v},e);if("code"===a.t)return(0,b.jsx)("code",{className:(0,K.f)("rounded px-1 py-px font-mono text-[0.9em]",d?"bg-black/15":"bg-white/10"),children:a.v},e);if("mention"===a.t){let f=a.v.slice(1).toLowerCase()===c.toLowerCase();return(0,b.jsx)("span",{className:(0,K.f)("rounded px-0.5 font-semibold",d?"bg-black/15":f?"mv-accent":"bg-white/10 text-foreground"),children:a.v},e)}return(0,b.jsx)("span",{children:a.v},e)})})}function U({mine:a,canEdit:c,onEdit:d,onDelete:e}){return(0,b.jsxs)("div",{className:(0,K.f)("mb-1 flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100",a?"order-none":""),children:[c&&d&&(0,b.jsx)(y.f,{size:"icon-sm",variant:"ghost",className:"size-7 rounded-full","aria-label":"Nachricht bearbeiten",onClick:d,children:(0,b.jsx)(s.f,{className:"size-3.5"})}),(0,b.jsx)(A.a,{size:"icon-sm",variant:"ghost",className:"size-7 rounded-full",title:"Nachricht löschen?",description:"Die Nachricht wird für alle entfernt.",onConfirm:e,children:(0,b.jsx)(w.f,{className:"size-3.5"})})]})}a.s(["ChatClient",0,function({me:a,canManage:h,channels:i,activeId:m,initial:n,initialUnread:q,initialLast:u,initialReadUpTo:w,showList:B,usernames:C,team:D}){let L=(0,e.useRouter)(),{run:V,pending:W}=(0,F.L)(),[X,Y]=(0,c.useState)(n),[Z,$]=(0,c.useState)(q),[_,aa]=(0,c.useState)(u),[ab,ac]=(0,c.useState)(w),[ad,ae]=(0,c.useState)(""),[af,ag]=(0,c.useState)(""),[ah,ai]=(0,c.useState)(!1),[aj,ak]=(0,c.useState)(null),[al,am]=(0,c.useState)(n.length>=80),[an,ao]=(0,c.useState)(!1),[ap,aq]=(0,c.useState)(null),ar=(0,c.useRef)(new Date().toISOString()),as=(0,c.useRef)(null),at=(0,c.useRef)(null),au=(0,c.useRef)(!0),av=i.find(a=>a.id===m),aw=(0,c.useMemo)(()=>X.find(b=>b.author?.id===a)?.author?.username??"",[X,a]),ax=(0,c.useCallback)(a=>{a.length&&Y(b=>{let c=new Map(b.map(a=>[a.id,a]));for(let b of a)c.set(b.id,b);return[...c.values()].sort((a,b)=>a.createdAt.localeCompare(b.createdAt))})},[]);async function ay(){let a=ad.trim();if(!a||ah)return;ai(!0);let b=await Q({channelId:m,body:a});if(ai(!1),!b.ok)return f.c.error(b.error);if(ae(""),au.current=!0,b.data){let a=b.data;ax([a]),aa(b=>({...b,[m]:{body:a.body.slice(0,140),author:a.author?.name??null,mine:!0,createdAt:a.createdAt,deleted:!1}}))}at.current?.focus()}(0,c.useEffect)(()=>{let a,b=!1,c=async()=>{let d="visible"===document.visibilityState;try{let a=await fetch(`/api/chat?channel=${m}&since=${encodeURIComponent(ar.current)}${d&&!B?"&read=1":""}`,{cache:"no-store"});if(a.ok){let b=await a.json();ar.current=b.now,ax(b.messages),$(b.unread),aa(b.last),ac(b.readUpTo)}}catch{}b||(a=setTimeout(c,d?3e3:15e3))};c();let d=()=>{clearTimeout(a),c()};return document.addEventListener("visibilitychange",d),()=>{b=!0,clearTimeout(a),document.removeEventListener("visibilitychange",d)}},[m,ax,B]),(0,c.useLayoutEffect)(()=>{let a=as.current;a&&au.current&&(a.scrollTop=a.scrollHeight)},[X]),(0,c.useLayoutEffect)(()=>{let a=at.current;a&&(a.style.height="0px",a.style.height=`${Math.min(a.scrollHeight,160)}px`)},[ad]);let az=/(?:^|\s)@([\w.-]*)$/.exec(ad)?.[1],aA=void 0!==az?C.filter(a=>a.toLowerCase().startsWith(az.toLowerCase())).slice(0,6):[],aB=(0,c.useMemo)(()=>{let a=af.trim().toLowerCase();return i.filter(b=>!a||b.name.toLowerCase().includes(a)||(_[b.id]?.body??"").toLowerCase().includes(a)).sort((a,b)=>(_[b.id]?.createdAt??"").localeCompare(_[a.id]?.createdAt??""))},[i,_,af]),aC=av.private?`Privat \xb7 ${av.memberCount} ${1===av.memberCount?"Mitglied":"Mitglieder"}`:av.description||"Ganzes Team";return(0,b.jsxs)("div",{className:"nx-card grid h-[calc(100dvh-7.5rem)] min-h-[480px] grid-cols-[minmax(0,1fr)] overflow-hidden p-0 lg:grid-cols-[360px_minmax(0,1fr)]",children:[(0,b.jsxs)("aside",{className:(0,K.f)("min-h-0 min-w-0 flex-col border-white/[0.07] lg:flex lg:border-r",B?"flex":"hidden"),children:[(0,b.jsxs)("div",{className:"flex items-center justify-between px-4 pt-4 pb-3",children:[(0,b.jsx)("h1",{className:"text-xl font-semibold tracking-[-0.02em]",children:"Chats"}),h&&(0,b.jsx)(y.f,{size:"icon-sm",variant:"ghost","aria-label":"Neuen Chat anlegen",title:"Neuen Chat anlegen",onClick:()=>aq("new"),children:(0,b.jsx)(r,{})})]}),(0,b.jsx)("div",{className:"px-3 pb-2",children:(0,b.jsxs)("label",{className:"flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.04] px-3.5 py-2 text-sm focus-within:border-white/20",children:[(0,b.jsx)(t.f,{className:"size-4 shrink-0 text-muted-foreground"}),(0,b.jsx)("input",{value:af,onChange:a=>ag(a.target.value),placeholder:"Chats durchsuchen","aria-label":"Chats durchsuchen",className:"min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"})]})}),(0,b.jsxs)("nav",{className:"min-h-0 flex-1 overflow-y-auto px-2 pb-2 nx-scroll","aria-label":"Chats",children:[0===aB.length&&(0,b.jsx)("p",{className:"px-3 py-8 text-center text-sm text-muted-foreground",children:"Kein Chat gefunden."}),aB.map(a=>{let c,e,f=a.id===m&&!B,g=a.id!==m||B?Z[a.id]??0:0,h=_[a.id],i=h?h.deleted?"Nachricht gelöscht":`${h.mine?"Du":h.author?.split(" ")[0]??"Jemand"}: ${h.body}`:a.description||"Noch keine Nachrichten";return(0,b.jsxs)(d.default,{href:`/chat?c=${a.id}`,"aria-current":f?"page":void 0,className:(0,K.f)("flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors",f?"bg-white/[0.08]":"hover:bg-white/[0.04]"),children:[(0,b.jsx)(S,{c:a}),(0,b.jsxs)("span",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("span",{className:"flex items-baseline justify-between gap-2",children:[(0,b.jsx)("span",{className:(0,K.f)("truncate text-[15px]",g>0?"font-semibold":"font-medium"),children:a.name}),h&&(0,b.jsx)("span",{className:(0,K.f)("shrink-0 text-[11px]",g>0?"mv-accent-text font-semibold":"text-muted-foreground"),children:(c=new Date(h.createdAt),"Heute"===(e=(0,J.W)(c))?(0,J.E)(c):"Gestern"===e?"Gestern":c.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"}))})]}),(0,b.jsxs)("span",{className:"mt-0.5 flex items-center justify-between gap-2",children:[(0,b.jsxs)("span",{className:(0,K.f)("flex min-w-0 items-center gap-1 truncate text-[13px]",g>0?"text-foreground/85":"text-muted-foreground",h?.deleted&&"italic"),children:[h?.mine&&!h.deleted&&(0,b.jsx)(l.f,{className:"size-3.5 shrink-0 opacity-70"}),(0,b.jsx)("span",{className:"truncate",children:i})]}),g>0&&(0,b.jsx)("span",{className:"mv-accent grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold",children:g>99?"99+":g})]})]})]},a.id)})]})]}),(0,b.jsxs)("section",{className:(0,K.f)("min-h-0 min-w-0 flex-col lg:flex",B?"hidden":"flex"),children:[(0,b.jsxs)("header",{className:"flex items-center gap-3 border-b border-white/[0.07] bg-white/[0.02] px-3 py-2.5 sm:px-4",children:[(0,b.jsx)(d.default,{href:"/chat?view=list",className:"-ml-1 rounded-full p-1.5 text-muted-foreground hover:bg-white/5 hover:text-foreground lg:hidden","aria-label":"Zurück zur Chatliste",children:(0,b.jsx)(j,{className:"size-5"})}),(0,b.jsx)(S,{c:av,size:"sm"}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("h2",{className:"truncate font-semibold",children:av.name}),(0,b.jsxs)("p",{className:"flex items-center gap-1 truncate text-xs text-muted-foreground",children:[av.private?(0,b.jsx)(p.f,{className:"size-3"}):(0,b.jsx)(x.f,{className:"size-3"}),aC]})]}),h&&(0,b.jsxs)("div",{className:"flex gap-1",children:[(0,b.jsx)(y.f,{size:"icon-sm",variant:"ghost","aria-label":"Chat bearbeiten",title:"Chat bearbeiten",onClick:()=>aq("edit"),children:(0,b.jsx)(s.f,{})}),(av.private||i.filter(a=>!a.private).length>1)&&(0,b.jsx)(A.a,{size:"icon-sm",variant:"ghost",title:`„${av.name}“ entfernen?`,description:"Der Chat verschwindet für alle. Nachrichten bleiben in der Datenbank erhalten.",onConfirm:()=>V(()=>M({id:av.id}),{onSuccess:()=>L.push("/chat")}),children:(0,b.jsx)(g.f,{})})]})]}),(0,b.jsxs)("div",{ref:as,className:"min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(rgba(255,255,255,0.045)_1px,transparent_1px)] [background-size:22px_22px] px-3 py-3 sm:px-6 nx-scroll",onScroll:a=>{let b=a.currentTarget;au.current=b.scrollHeight-b.scrollTop-b.clientHeight<80},children:[al&&(0,b.jsx)("div",{className:"mb-3 text-center",children:(0,b.jsxs)(y.f,{size:"sm",variant:"secondary",className:"rounded-full",onClick:async function(){let a=X[0];if(!a||an)return;ao(!0);let b=as.current,c=b?.scrollHeight??0,d=await fetch(`/api/chat?channel=${m}&before=${encodeURIComponent(a.createdAt)}`,{cache:"no-store"});if(d.ok){let a=await d.json();am(a.messages.length>=80),au.current=!1,ax(a.messages),requestAnimationFrame(()=>{b&&(b.scrollTop=b.scrollHeight-c)})}ao(!1)},disabled:an,children:[an&&(0,b.jsx)(o.f,{className:"animate-spin"})," Ältere Nachrichten laden"]})}),0===X.length&&(0,b.jsxs)("div",{className:"mx-auto mt-16 max-w-xs rounded-2xl border border-white/[0.07] bg-[#141416]/90 px-4 py-3 text-center text-sm text-muted-foreground",children:["Noch keine Nachrichten in „",av.name,"“. Schreib die erste!"]}),X.map((c,d)=>{let e=X[d-1],g=X[d+1],i=!e||(0,J.W)(e.createdAt)!==(0,J.W)(c.createdAt),j=!i&&e&&e.author?.id===c.author?.id&&Date.parse(c.createdAt)-Date.parse(e.createdAt)<3e5,m=g&&(0,J.W)(g.createdAt)===(0,J.W)(c.createdAt)&&g.author?.id===c.author?.id&&Date.parse(g.createdAt)-Date.parse(c.createdAt)<3e5,n=c.author?.id===a,o=!j,p=n&&!!ab&&c.createdAt<=ab;return(0,b.jsxs)("div",{children:[i&&(0,b.jsx)("div",{className:"sticky top-0 z-10 my-3 flex justify-center",children:(0,b.jsx)("span",{className:"rounded-lg border border-white/[0.07] bg-[#141416]/95 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow backdrop-blur",children:(0,J.W)(c.createdAt)})}),(0,b.jsxs)("div",{className:(0,K.f)("group flex items-end gap-2",n?"justify-end":"justify-start",o?"mt-2.5":"mt-0.5"),children:[!n&&(0,b.jsx)("div",{className:"w-8 shrink-0",children:!m&&(0,b.jsx)(G.f,{userId:c.author?.id,name:c.author?.name??"?",hasAvatar:c.author?.hasAvatar})}),n&&!c.deleted&&aj?.id!==c.id&&(0,b.jsx)(U,{mine:!0,canEdit:!0,onEdit:()=>ak({id:c.id,body:c.body}),onDelete:()=>V(()=>O({id:c.id}),{refresh:!1,onSuccess:()=>Y(a=>a.map(a=>a.id===c.id?{...a,deleted:!0,body:""}:a))})}),(0,b.jsxs)("div",{className:(0,K.f)("relative max-w-[min(78%,40rem)] px-3 pt-1.5 pb-1 text-[14.5px] leading-snug shadow-sm",n?"mv-accent rounded-2xl":"rounded-2xl border border-white/[0.06] bg-[#1b1b1e] text-foreground",o&&(n?"rounded-tr-md":"rounded-tl-md"),aj?.id===c.id&&"w-full max-w-[min(90%,40rem)]"),children:[!n&&o&&(0,b.jsxs)("div",{className:"mb-0.5 flex items-baseline gap-1.5 text-[12.5px] font-semibold",style:{color:c.author?.color&&"#000000"!==c.author.color?c.author.color:void 0},children:[(0,b.jsx)("span",{className:"truncate",children:c.author?.name??"Ehemaliges Mitglied"}),c.author&&(0,b.jsx)("span",{className:"truncate text-[11px] font-normal text-muted-foreground",children:c.author.role})]}),c.deleted?(0,b.jsx)("p",{className:(0,K.f)("pr-14 italic",n?"opacity-70":"text-muted-foreground"),children:"🚫 Nachricht gelöscht"}):aj?.id===c.id?(0,b.jsxs)("div",{className:"space-y-1.5 py-1",children:[(0,b.jsx)(z.f,{autoFocus:!0,value:aj.body,maxLength:4e3,rows:2,className:"bg-black/20 text-foreground",onChange:a=>ak({id:c.id,body:a.target.value}),onKeyDown:a=>{"Enter"!==a.key||a.shiftKey||(a.preventDefault(),async function(){if(!aj)return;let a=await P({id:aj.id,body:aj.body});if(!a.ok)return f.c.error(a.error);Y(a=>a.map(a=>a.id===aj.id?{...a,body:aj.body.trim(),editedAt:new Date().toISOString()}:a)),ak(null)}()),"Escape"===a.key&&ak(null)}}),(0,b.jsx)("p",{className:"text-[11px] opacity-70",children:"Enter speichern · Esc abbrechen"})]}):(0,b.jsxs)("p",{className:"break-words whitespace-pre-wrap",children:[(0,b.jsx)(T,{text:c.body,me:aw,mine:n}),(0,b.jsx)("span",{className:"inline-block w-[4.6rem]","aria-hidden":!0})]}),(0,b.jsxs)("span",{className:(0,K.f)("absolute right-2.5 bottom-1 flex items-center gap-1 text-[10.5px]",n?"opacity-75":"text-muted-foreground"),children:[c.editedAt&&!c.deleted&&(0,b.jsx)("span",{children:"bearbeitet"}),(0,J.E)(c.createdAt),n&&!c.deleted&&(p?(0,b.jsx)(l.f,{className:"size-3.5 opacity-100","aria-label":"Gelesen"}):(0,b.jsx)(k.f,{className:"size-3.5","aria-label":"Gesendet"}))]})]}),!n&&!c.deleted&&h&&aj?.id!==c.id&&(0,b.jsx)(U,{onDelete:()=>V(()=>O({id:c.id}),{refresh:!1,onSuccess:()=>Y(a=>a.map(a=>a.id===c.id?{...a,deleted:!0,body:""}:a))})})]})]},c.id)})]}),(0,b.jsxs)("div",{className:"relative border-t border-white/[0.07] bg-white/[0.02] px-3 py-2.5 sm:px-4",children:[aA.length>0&&(0,b.jsx)("div",{className:"absolute bottom-full left-4 mb-2 flex flex-wrap gap-1 rounded-xl border bg-[#141416] p-1 shadow-lg",children:aA.map(a=>(0,b.jsxs)("button",{type:"button",className:"rounded-lg px-2 py-1 text-sm hover:bg-white/10",onClick:()=>ae(b=>b.replace(/@([\w.-]*)$/,`@${a} `)),children:["@",a]},a))}),(0,b.jsxs)("div",{className:"flex items-end gap-2",children:[(0,b.jsxs)("div",{className:"flex min-w-0 flex-1 items-end gap-1 rounded-3xl border border-white/[0.08] bg-white/[0.05] py-1 pr-2 pl-1.5 focus-within:border-white/20",children:[(0,b.jsx)(H.f,{onPick:function(a){let b=at.current,c=(0,I.a)(ad,a,b?.selectionStart??ad.length,b?.selectionEnd??ad.length,4e3);ae(c.text),requestAnimationFrame(()=>{b?.focus(),b?.setSelectionRange(c.cursor,c.cursor)})},compact:!0}),(0,b.jsx)("textarea",{ref:at,value:ad,onChange:a=>ae(a.target.value),maxLength:4e3,rows:1,placeholder:"Nachricht","aria-label":`Nachricht an ${av.name}`,className:"max-h-40 min-h-9 flex-1 resize-none bg-transparent py-2 text-[14.5px] outline-none placeholder:text-muted-foreground",onKeyDown:a=>{"Enter"!==a.key||a.shiftKey||a.nativeEvent.isComposing||(a.preventDefault(),ay())}})]}),(0,b.jsx)("button",{type:"button",onClick:ay,disabled:ah||!ad.trim(),"aria-label":"Senden",title:"Senden (Enter)",className:"mv-accent mv-accent-glow grid size-11 shrink-0 place-items-center rounded-full transition-opacity disabled:opacity-40 disabled:shadow-none",children:ah?(0,b.jsx)(o.f,{className:"size-5 animate-spin"}):(0,b.jsx)(v,{className:"size-5"})})]}),(0,b.jsxs)("p",{className:"mt-1 hidden pl-2 text-[11px] text-muted-foreground sm:block",children:["Enter senden · Shift+Enter neue Zeile · @name erwähnt jemanden",h?" · @team erwähnt alle":""]})]})]}),ap&&(0,b.jsx)(E,{open:!0,onOpenChange:a=>!a&&aq(null),pending:W,team:D,me:a,title:"new"===ap?"Neuer Chat":`„${av.name}“ bearbeiten`,initial:"edit"===ap?{name:av.name,description:av.description??"",private:av.private,memberIds:av.memberIds}:{name:"",description:"",private:!1,memberIds:[]},onSubmit:a=>{"new"===ap?V(()=>N(a),{onSuccess:a=>{aq(null),a.ok&&a.data&&L.push(`/chat?c=${a.data}`)}}):V(()=>R({id:av.id,...a}),{onSuccess:()=>{aq(null),L.refresh()}})}},ap+av.id)]})}],582222)},732953,a=>{var b=a.i(843476),c=a.i(271645),d=a.i(920360),e=a.i(793479),f=a.i(337822),g=a.i(421346),h=a.i(179862);let i="nexora.recentEmojis",j=()=>{try{return JSON.parse(localStorage.getItem(i)??"[]").filter(a=>"string"==typeof a).slice(0,24)}catch{return[]}};a.s(["f",0,function({onPick:a,className:k,compact:l=!1}){let[m,n]=(0,c.useState)(!1),[o,p]=(0,c.useState)(""),[q,r]=(0,c.useState)(g.z[0].key),[s,t]=(0,c.useState)([]),u=o.trim()?(0,g.H)(o).map(a=>a.e):null,v=g.z.find(a=>a.key===q)??g.z[0],w=c=>(0,b.jsx)("div",{className:"grid grid-cols-8 gap-0.5",children:c.map(c=>(0,b.jsx)("button",{type:"button",onClick:()=>(b=>{a(b);let c=[b,...j().filter(a=>a!==b)].slice(0,24);try{localStorage.setItem(i,JSON.stringify(c))}catch{}t(c)})(c),title:c,"aria-label":`Emoji ${c} einf\xfcgen`,className:"grid size-8 place-items-center rounded-md text-lg leading-none hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none",children:c},c))});return(0,b.jsxs)(f.V,{open:m,onOpenChange:a=>{n(a),a&&(t(j()),p(""))},children:[l?(0,b.jsx)(f.J,{"aria-label":"Emoji einfügen",title:"Emoji einfügen",className:(0,h.f)("grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-white/[0.06] hover:text-foreground focus-visible:bg-white/[0.06]",k),children:(0,b.jsx)(d.f,{className:"size-5"})}):(0,b.jsxs)(f.J,{className:(0,h.f)("inline-flex items-center gap-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground",k),children:[(0,b.jsx)(d.f,{className:"size-3.5"})," Emoji"]}),(0,b.jsxs)(f.T,{align:"start",className:"w-[19rem] p-2",children:[(0,b.jsx)(e.f,{autoFocus:!0,value:o,onChange:a=>p(a.target.value),placeholder:"Suchen, z. B. danke, haken, party …","aria-label":"Emoji suchen",className:"mb-2 h-8"}),u?u.length?w(u):(0,b.jsx)("p",{className:"px-1 py-4 text-center text-xs text-muted-foreground",children:"Nichts gefunden."}):(0,b.jsxs)(b.Fragment,{children:[s.length>0&&(0,b.jsxs)("div",{className:"mb-2",children:[(0,b.jsx)("p",{className:"mb-1 px-1 text-[11px] text-muted-foreground",children:"Zuletzt benutzt"}),w(s.slice(0,8))]}),(0,b.jsx)("div",{className:"mb-1.5 flex gap-0.5 border-b pb-1.5",role:"tablist","aria-label":"Emoji-Kategorien",children:g.z.map(a=>(0,b.jsx)("button",{type:"button",role:"tab","aria-selected":q===a.key,title:a.label,"aria-label":a.label,onClick:()=>r(a.key),className:(0,h.f)("grid size-8 place-items-center rounded-md text-base",q===a.key?"bg-white/10":"opacity-60 hover:opacity-100"),children:a.icon},a.key))}),(0,b.jsx)("p",{className:"mb-1 px-1 text-[11px] text-muted-foreground",children:v.label}),(0,b.jsx)("div",{className:"max-h-56 overflow-y-auto pr-1",children:w(v.items.map(a=>a.e))})]})]})]})}])},257428,a=>{var b=a.i(843476),c=a.i(179862),d=a.i(271645),e=Object.defineProperty,f=(a,b)=>e(a,"name",{value:b,configurable:!0});function g(a,b){if("function"==typeof a)return a(b);null!=a&&(a.current=b)}function h(...a){return b=>{let c=!1,d=a.map(a=>{let d=g(a,b);return c||"function"!=typeof d||(c=!0),d});if(c)return()=>{for(let b=0;b<d.length;b++){let c=d[b];"function"==typeof c?c():g(a[b],null)}}}}function i(...a){return d.useCallback(h(...a),a)}f(g,"setRef"),f(h,"composeRefs"),f(i,"useComposedRefs");var j=a.i(30030),k=a.i(163299),l=a.i(745096),m=a.i(972414),n=globalThis?.document?d.useLayoutEffect:()=>{},o=Object.defineProperty,p=d[" useEffectEvent ".trim().toString()],q=d[" useInsertionEffect ".trim().toString()];function r(a){if("function"==typeof p)return p(a);let b=d.useRef(()=>{throw Error("Cannot call an event handler while rendering.")});return"function"==typeof q?q(()=>{b.current=a}):n(()=>{b.current=a}),d.useMemo(()=>(...a)=>b.current?.(...a),[])}o(r,"name",{value:"useEffectEvent",configurable:!0});var s=Object.defineProperty,t=(a,b)=>s(a,"name",{value:b,configurable:!0}),u=d[" useInsertionEffect ".trim().toString()]||n;function v({prop:a,defaultProp:b,onChange:c=t(()=>{},"onChange"),caller:e}){let[f,g,h]=w({defaultProp:b,onChange:c}),i=void 0!==a,j=i?a:f;if(l.f){let b=d.useRef(void 0!==a);d.useEffect(()=>{let a=b.current,c=i?"controlled":"uncontrolled";(0,m.f)(a===i,`${e} is changing from ${a?"controlled":"uncontrolled"} to ${c}. Components should not switch from controlled to uncontrolled (or vice versa). Decide between using a controlled or uncontrolled value for the lifetime of the component.`),b.current=i},[i,e])}return[j,d.useCallback(b=>{if(i){let c=x(b)?b(a):b;c!==a&&h.current?.(c)}else g(b)},[i,a,g,h])]}function w({defaultProp:a,onChange:b}){let[c,e]=d.useState(a),f=d.useRef(c),g=d.useRef(b);return u(()=>{g.current=b},[b]),d.useEffect(()=>{f.current!==c&&(g.current?.(c),f.current=c)},[c,f]),[c,e,g]}function x(a){return"function"==typeof a}t(v,"useControllableState"),t(w,"useUncontrolledState"),t(x,"isFunction");var y=Symbol("RADIX:SYNC_STATE");t(function(a,b,c,e){let{prop:f,defaultProp:g,onChange:h,caller:i}=b,j=void 0!==f,k=r(h);if(l.f){let a=d.useRef(void 0!==f);d.useEffect(()=>{let b=a.current,c=j?"controlled":"uncontrolled";(0,m.f)(b===j,`${i} is changing from ${b?"controlled":"uncontrolled"} to ${c}. Components should not switch from controlled to uncontrolled (or vice versa). Decide between using a controlled or uncontrolled value for the lifetime of the component.`),a.current=j},[j,i])}let n=[{...c,state:g}];e&&n.push(e);let[o,p]=d.useReducer((b,c)=>{if(c.type===y)return{...b,state:c.state};let d=a(b,c);return j&&!Object.is(d.state,b.state)&&k(d.state),d},...n),q=o.state,s=d.useRef(q);d.useEffect(()=>{s.current!==q&&(s.current=q,j||k(q))},[q,s,j]);let t=d.useMemo(()=>void 0!==f?{...o,state:f}:o,[o,f]);return d.useEffect(()=>{j&&!Object.is(f,o.state)&&p({type:y,state:f})},[f,o.state,j]),[t,p]},"useControllableStateReducer");var z=a.i(92330),A=a.i(635804),B=a.i(296626),C=a.i(174080),D=a.i(81842),E=Object.defineProperty,F=(a,b)=>E(a,"name",{value:b,configurable:!0}),G=d[" use ".trim().toString()];function H(a){let b=d.forwardRef((b,c)=>{let{children:e,...f}=b,g=null,h=!1,j=[];e=(0,D.R)(e),d.Children.forEach(e,a=>{if(M(a)){h=!0;let b="child"in a.props?a.props.child:a.props.children;for(;(0,D.k)(b)&&"function"==typeof G;)b=G(b._payload);g=J(a,b),j.push(g?.props?.children)}else j.push(a)}),g?g=d.cloneElement(g,void 0,j):!h&&1===d.Children.count(e)&&d.isValidElement(e)&&(g=e);let k=g?L(g):void 0,l=i(c,k);if(!g){if(e||0===e)throw Error(h?P(a):O(a));return e}let m=K(f,g.props??{});return g.type!==d.Fragment&&(m.ref=c?l:k),d.cloneElement(g,m)});return b.displayName=`${a}.Slot`,b}F(H,"createSlot");var I=Symbol.for("radix.slottable");F(function(a){let b=F(a=>"child"in a?a.children(a.child):a.children,"Slottable");return b.displayName=`${a}.Slottable`,b.__radixId=I,b},"createSlottable");var J=F((a,b)=>"child"in a.props?d.isValidElement(b)?d.cloneElement(b,void 0,a.props.children(b.props.children)):null:d.isValidElement(b)?b:null,"getSlottableElementFromSlottable");function K(a,b){let c={...b};for(let d in b){let e=a[d],f=b[d];/^on[A-Z]/.test(d)?e&&f?c[d]=(...a)=>{let b=f(...a);return e(...a),b}:e&&(c[d]=e):"style"===d?c[d]={...e,...f}:"className"===d?c[d]=[e,f].filter(Boolean).join(" "):"aria-describedby"===d&&(c[d]=N(f,e))}return{...a,...c}}function L(a){let b=Object.getOwnPropertyDescriptor(a.props,"ref")?.get,c=b&&"isReactWarning"in b&&b.isReactWarning;return c?a.ref:(c=(b=Object.getOwnPropertyDescriptor(a,"ref")?.get)&&"isReactWarning"in b&&b.isReactWarning)?a.props.ref:a.props.ref||a.ref}function M(a){return d.isValidElement(a)&&"function"==typeof a.type&&"__radixId"in a.type&&a.type.__radixId===I}function N(...a){let b=new Set;for(let c of a)if("string"==typeof c)for(let a of String(c).trim().split(/\s+/))a&&b.add(a);return b.size>0?Array.from(b).join(" "):void 0}F(K,"mergeProps"),F(L,"getElementRef"),F(M,"isSlottable"),F(N,"concatAriaDescribedby");var O=F(a=>`${a} failed to slot onto its children. Expected a single React element child or \`Slottable\`.`,"createSlotError"),P=F(a=>`${a} failed to slot onto its \`Slottable\`. Expected \`Slottable\` to receive a single React element child.`,"createSlottableError"),Q=Object.defineProperty,R=["a","button","div","form","h2","h3","img","input","label","li","nav","ol","p","select","span","svg","ul"].reduce((a,c)=>{let e=H(`Primitive.${c}`),f=d.forwardRef((a,d)=>{let{asChild:f,...g}=a;return"u">typeof window&&(window[Symbol.for("radix-ui")]=!0),(0,b.jsx)(f?e:c,{...g,ref:d})});return f.displayName=`Primitive.${c}`,{...a,[c]:f}},{});Q(function(a,b){a&&C.flushSync(()=>a.dispatchEvent(b))},"name",{value:"dispatchDiscreteCustomEvent",configurable:!0});var S=Object.defineProperty,T=(a,b)=>S(a,"name",{value:b,configurable:!0}),U="Checkbox",[V,W]=(0,j.f)(U),[X,Y]=V(U);function Z(a){let{__scopeCheckbox:c,checked:e,children:f,defaultChecked:g,disabled:h,form:i,name:j,onCheckedChange:k,required:l,value:m="on",internal_do_not_use_render:n}=a,[o,p]=v({prop:e,defaultProp:g??!1,onChange:k,caller:U}),[q,r]=d.useState(null),[s,t]=d.useState(null),[u,w]=d.useState(null),x=(0,z.f)(),y=q?!!i||!!q.closest("form"):!x,A={checked:o,disabled:h,setChecked:p,control:q,setControl:r,name:j,form:i,value:m,userClick:u,onUserClick:w,required:l,defaultChecked:!ad(g)&&g,isFormControl:y,bubbleInput:s,setBubbleInput:t};return(0,b.jsx)(X,{scope:c,...A,children:ac(n)?n(A):f})}T(Z,"CheckboxProvider");var $=d.forwardRef(T(function({__scopeCheckbox:a,onKeyDown:c,onClick:e,...f},g){let{control:h,value:j,disabled:l,checked:m,required:n,setControl:o,setChecked:p,onUserClick:q,isFormControl:r,bubbleInput:s}=Y("CheckboxTrigger",a),t=i(g,o),u=d.useRef(m);return d.useEffect(()=>{let a=h?.form;if(a){let b=T(()=>p(u.current),"reset");return a.addEventListener("reset",b),()=>a.removeEventListener("reset",b)}},[h,p]),(0,b.jsx)(R.button,{type:"button",role:"checkbox","aria-checked":ad(m)?"mixed":m,"aria-required":n,"data-state":ae(m),"data-disabled":l?"":void 0,disabled:l,value:j,...f,ref:t,onKeyDown:(0,k.f)(c,a=>{"Enter"===a.key&&a.preventDefault()}),onClick:(0,k.f)(e,a=>{let b=a.isPropagationStopped();q({requestedChecked:!!ad(m)||!m,hasConsumerStoppedPropagation:b}),p(a=>!!ad(a)||!a),s&&r&&!b&&a.stopPropagation()})})},"CheckboxTrigger")),_=d.forwardRef(T(function(a,c){let{__scopeCheckbox:d,name:e,checked:f,defaultChecked:g,required:h,disabled:i,value:j,onCheckedChange:k,form:l,...m}=a;return(0,b.jsx)(Z,{__scopeCheckbox:d,checked:f,defaultChecked:g,disabled:i,required:h,onCheckedChange:k,name:e,form:l,value:j,internal_do_not_use_render:({isFormControl:a})=>(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)($,{...m,ref:c,__scopeCheckbox:d}),a&&(0,b.jsx)(ab,{__scopeCheckbox:d})]})})},"Checkbox")),aa=d.forwardRef(T(function(a,c){let{__scopeCheckbox:d,forceMount:e,...f}=a,g=Y("CheckboxIndicator",d);return(0,b.jsx)(B.f,{present:e||ad(g.checked)||!0===g.checked,children:(0,b.jsx)(R.span,{"data-state":ae(g.checked),"data-disabled":g.disabled?"":void 0,...f,ref:c,style:{pointerEvents:"none",...a.style}})})},"CheckboxIndicator")),ab=d.forwardRef(T(function({__scopeCheckbox:a,onClick:c,...e},f){let{control:g,userClick:h,checked:j,defaultChecked:l,required:m,disabled:n,name:o,value:p,form:q,bubbleInput:r,setBubbleInput:s}=Y("CheckboxBubbleInput",a),t=i(f,s),u=(0,A.f)(g),v=d.useRef(!1),w=d.useRef(j),x=d.useRef(h),y=d.useRef(null);d.useEffect(()=>{if(!r)return;let a=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"checked").set;if(!a)return;let b=w.current!==j;w.current=j;let c=null!==h&&h!==x.current;if(x.current=h,c)y.current=b?null:h,b&&(r.indeterminate=ad(j),a.call(r,!ad(j)&&j)),r.dispatchEvent(new Event("click",{bubbles:!h.hasConsumerStoppedPropagation}));else if(b){let b=y.current;y.current=null;let c=b?.requestedChecked===j;v.current=!0,r.indeterminate=ad(j),a.call(r,!ad(j)&&j),r.dispatchEvent(new Event("click",{bubbles:!(c&&b.hasConsumerStoppedPropagation)})),v.current=!1}},[r,j,h]);let z=d.useRef(!ad(j)&&j);return(0,b.jsx)(R.input,{type:"checkbox","aria-hidden":!0,defaultChecked:l??z.current,required:m,disabled:n,name:o,value:p,form:q,...e,tabIndex:-1,ref:t,onClick:(0,k.f)(c,a=>{v.current&&a.stopPropagation()}),style:{...e.style,...u,position:"absolute",pointerEvents:"none",opacity:0,margin:0,transform:"translateX(-100%)"}})},"CheckboxBubbleInput"));function ac(a){return"function"==typeof a}function ad(a){return"indeterminate"===a}function ae(a){return ad(a)?"indeterminate":a?"checked":"unchecked"}T(ac,"isFunction"),T(ad,"isIndeterminate"),T(ae,"getState"),a.s(["Indicator",0,aa,"Root",0,_],388474);var af=a.i(388474),af=af,ag=af,ah=a.i(593698);a.s(["f",0,function({className:a,...d}){return(0,b.jsx)(af.Root,{"data-slot":"checkbox",className:(0,c.f)("peer relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input transition-colors outline-none group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-[state=checked]:border-input after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground group-has-[:focus-visible]/field-label:data-[state=checked]:border-primary dark:data-[state=checked]:bg-primary",a),...d,children:(0,b.jsx)(ag.Indicator,{"data-slot":"checkbox-indicator",className:"grid place-content-center text-current transition-none [&>svg]:size-3.5",children:(0,b.jsx)(ah.f,{})})})}],257428)},421346,a=>{let b=(a,b,c,d)=>({key:a,label:b,icon:c,items:d.trim().split("\n").map(a=>{let[b,...c]=a.trim().split(" ");return{e:b,k:c.join(" ").toLowerCase()}})}),c=[b("smileys","Smileys","😀",`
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
`)],d=c.flatMap(a=>a.items);a.s(["H",0,function(a,b=64){let c=a.toLowerCase().trim().split(/\s+/).filter(Boolean);return c.length?d.filter(a=>c.every(b=>a.k.includes(b)||a.e===b)).slice(0,b):[]},"a",0,function(a,b,c,d,e=4e3){let f=Math.max(0,Math.min(c,a.length)),g=Math.max(f,Math.min(d,a.length)),h=a.slice(0,f)+b+a.slice(g);return h.length>e?{text:a,cursor:g}:{text:h,cursor:f+b.length}},"z",0,c])}]);})()