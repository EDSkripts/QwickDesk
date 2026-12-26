(()=>{"use strict";(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,876561,a=>{var b=a.i(456420);let c={name:"archive",size:24,node:[["rect",{width:"20",height:"5",x:"2",y:"3",rx:"1",key:"1wp1u1"}],["path",{d:"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8",key:"1s80jp"}],["path",{d:"M10 12h4",key:"a56b0p"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],876561)},551757,a=>{var b=a.i(616933);a.s(["f",()=>b.f])},920360,a=>{var b=a.i(456420);let c={name:"face-slightly-smiling",size:24,node:[["path",{d:"M15 10V9",key:"4dkmfx"}],["path",{d:"M16.472 15a6 6 0 0 1-8.943 0",key:"rfp2pa"}],["path",{d:"M9 10V9",key:"1lazqi"}],["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}]],aliases:["smile"]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],920360)},806537,a=>{var b=a.i(456420);let c={name:"lock",size:24,node:[["rect",{width:"18",height:"11",x:"3",y:"11",rx:"2",ry:"2",key:"1w4ew1"}],["path",{d:"M7 11V7a5 5 0 0 1 10 0v4",key:"fwvmzm"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],806537)},64801,a=>{var b=a.i(456420);let c={name:"paperclip",size:24,node:[["path",{d:"m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551",key:"1miecu"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],64801)},515281,a=>{var b=a.i(456420);let c={name:"pencil",size:24,node:[["path",{d:"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",key:"1a8usu"}],["path",{d:"m15 5 4 4",key:"1mk7zo"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],515281)},829390,a=>{var b=a.i(456420);let c={name:"reply",size:24,node:[["path",{d:"M20 18v-2a4 4 0 0 0-4-4H4",key:"5vmcpk"}],["path",{d:"m9 17-5-5 5-5",key:"nvlc11"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],829390)},395925,a=>{var b=a.i(456420);let c={name:"rotate-ccw",size:24,node:[["path",{d:"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8",key:"1357e3"}],["path",{d:"M3 3v5h5",key:"1xhq8a"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],395925)},856938,a=>{var b=a.i(456420);let c={name:"sticky-note",size:24,node:[["path",{d:"M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z",key:"1dfntj"}],["path",{d:"M15 3v5a1 1 0 0 0 1 1h5",key:"6s6qgf"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],856938)},149319,a=>{var b=a.i(456420);let c={name:"user-minus",size:24,node:[["path",{d:"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",key:"1yyitq"}],["circle",{cx:"9",cy:"7",r:"4",key:"nufk8"}],["line",{x1:"22",x2:"16",y1:"11",y2:"11",key:"1shjgl"}]]};c.node;let d=(0,b.f)(c);a.s(["f",0,d],149319)},732953,a=>{var b=a.i(843476),c=a.i(271645),d=a.i(98175),e=a.i(920360),f=a.i(793479),g=a.i(337822),h=a.i(421346),i=a.i(179862);let j="nexora.recentEmojis",k=()=>{try{return JSON.parse(localStorage.getItem(j)??"[]").filter(a=>"string"==typeof a).slice(0,24)}catch{return[]}};a.s(["f",0,function({onPick:a,className:l,compact:m=!1}){let[n,o]=(0,c.useState)(!1),[p,q]=(0,c.useState)(""),[r,s]=(0,c.useState)(h.z[0].key),[t,u]=(0,c.useState)([]),v=p.trim()?(0,h.H)(p).map(a=>a.e):null,w=h.z.find(a=>a.key===r)??h.z[0],x=c=>(0,b.jsx)("div",{className:"grid grid-cols-8 gap-0.5",children:c.map(c=>(0,b.jsx)("button",{type:"button",onClick:()=>(b=>{a(b);let c=[b,...k().filter(a=>a!==b)].slice(0,24);try{localStorage.setItem(j,JSON.stringify(c))}catch{}u(c)})(c),title:c,"aria-label":(0,d.t)("Emoji {0} einfügen",c),className:"grid size-8 place-items-center rounded-md text-lg leading-none hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none",children:c},c))});return(0,b.jsxs)(g.V,{open:n,onOpenChange:a=>{o(a),a&&(u(k()),q(""))},children:[m?(0,b.jsx)(g.J,{"aria-label":(0,d.t)("Emoji einfügen"),title:(0,d.t)("Emoji einfügen"),className:(0,i.f)("grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-white/[0.06] hover:text-foreground focus-visible:bg-white/[0.06]",l),children:(0,b.jsx)(e.f,{className:"size-5"})}):(0,b.jsxs)(g.J,{className:(0,i.f)("inline-flex items-center gap-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground",l),children:[(0,b.jsx)(e.f,{className:"size-3.5"})," Emoji"]}),(0,b.jsxs)(g.T,{align:"start",className:"w-[19rem] p-2",children:[(0,b.jsx)(f.f,{autoFocus:!0,value:p,onChange:a=>q(a.target.value),placeholder:(0,d.t)("Suchen, z. B. danke, haken, party …"),"aria-label":(0,d.t)("Emoji suchen"),className:"mb-2 h-8"}),v?v.length?x(v):(0,b.jsx)("p",{className:"px-1 py-4 text-center text-xs text-muted-foreground",children:(0,d.t)("Nichts gefunden.")}):(0,b.jsxs)(b.Fragment,{children:[t.length>0&&(0,b.jsxs)("div",{className:"mb-2",children:[(0,b.jsx)("p",{className:"mb-1 px-1 text-[11px] text-muted-foreground",children:(0,d.t)("Zuletzt benutzt")}),x(t.slice(0,8))]}),(0,b.jsx)("div",{className:"mb-1.5 flex gap-0.5 border-b pb-1.5",role:"tablist","aria-label":(0,d.t)("Emoji-Kategorien"),children:h.z.map(a=>(0,b.jsx)("button",{type:"button",role:"tab","aria-selected":r===a.key,title:a.label,"aria-label":a.label,onClick:()=>s(a.key),className:(0,i.f)("grid size-8 place-items-center rounded-md text-base",r===a.key?"bg-white/10":"opacity-60 hover:opacity-100"),children:a.icon},a.key))}),(0,b.jsx)("p",{className:"mb-1 px-1 text-[11px] text-muted-foreground",children:w.label}),(0,b.jsx)("div",{className:"max-h-56 overflow-y-auto pr-1",children:x(w.items.map(a=>a.e))})]})]})]})}])},677572,a=>{var b=a.i(843476),c=a.i(225913),d=a.i(179862),e=a.i(271645),f=a.i(163299),g=a.i(30030),h=a.i(842727),i=a.i(296626),j=a.i(174080),k=Object.defineProperty,l=(a,b)=>k(a,"name",{value:b,configurable:!0});function m(a,b){if("function"==typeof a)return a(b);null!=a&&(a.current=b)}function n(...a){return b=>{let c=!1,d=a.map(a=>{let d=m(a,b);return c||"function"!=typeof d||(c=!0),d});if(c)return()=>{for(let b=0;b<d.length;b++){let c=d[b];"function"==typeof c?c():m(a[b],null)}}}}function o(...a){return e.useCallback(n(...a),a)}l(m,"setRef"),l(n,"composeRefs"),l(o,"useComposedRefs");var p=a.i(81842),q=Object.defineProperty,r=(a,b)=>q(a,"name",{value:b,configurable:!0}),s=e[" use ".trim().toString()];function t(a){let b=e.forwardRef((b,c)=>{let{children:d,...f}=b,g=null,h=!1,i=[];d=(0,p.R)(d),e.Children.forEach(d,a=>{if(y(a)){h=!0;let b="child"in a.props?a.props.child:a.props.children;for(;(0,p.k)(b)&&"function"==typeof s;)b=s(b._payload);g=v(a,b),i.push(g?.props?.children)}else i.push(a)}),g?g=e.cloneElement(g,void 0,i):!h&&1===e.Children.count(d)&&e.isValidElement(d)&&(g=d);let j=g?x(g):void 0,k=o(c,j);if(!g){if(d||0===d)throw Error(h?B(a):A(a));return d}let l=w(f,g.props??{});return g.type!==e.Fragment&&(l.ref=c?k:j),e.cloneElement(g,l)});return b.displayName=`${a}.Slot`,b}r(t,"createSlot");var u=Symbol.for("radix.slottable");r(function(a){let b=r(a=>"child"in a?a.children(a.child):a.children,"Slottable");return b.displayName=`${a}.Slottable`,b.__radixId=u,b},"createSlottable");var v=r((a,b)=>"child"in a.props?e.isValidElement(b)?e.cloneElement(b,void 0,a.props.children(b.props.children)):null:e.isValidElement(b)?b:null,"getSlottableElementFromSlottable");function w(a,b){let c={...b};for(let d in b){let e=a[d],f=b[d];/^on[A-Z]/.test(d)?e&&f?c[d]=(...a)=>{let b=f(...a);return e(...a),b}:e&&(c[d]=e):"style"===d?c[d]={...e,...f}:"className"===d?c[d]=[e,f].filter(Boolean).join(" "):"aria-describedby"===d&&(c[d]=z(f,e))}return{...a,...c}}function x(a){let b=Object.getOwnPropertyDescriptor(a.props,"ref")?.get,c=b&&"isReactWarning"in b&&b.isReactWarning;return c?a.ref:(c=(b=Object.getOwnPropertyDescriptor(a,"ref")?.get)&&"isReactWarning"in b&&b.isReactWarning)?a.props.ref:a.props.ref||a.ref}function y(a){return e.isValidElement(a)&&"function"==typeof a.type&&"__radixId"in a.type&&a.type.__radixId===u}function z(...a){let b=new Set;for(let c of a)if("string"==typeof c)for(let a of String(c).trim().split(/\s+/))a&&b.add(a);return b.size>0?Array.from(b).join(" "):void 0}r(w,"mergeProps"),r(x,"getElementRef"),r(y,"isSlottable"),r(z,"concatAriaDescribedby");var A=r(a=>`${a} failed to slot onto its children. Expected a single React element child or \`Slottable\`.`,"createSlotError"),B=r(a=>`${a} failed to slot onto its \`Slottable\`. Expected \`Slottable\` to receive a single React element child.`,"createSlottableError"),C=Object.defineProperty,D=["a","button","div","form","h2","h3","img","input","label","li","nav","ol","p","select","span","svg","ul"].reduce((a,c)=>{let d=t(`Primitive.${c}`),f=e.forwardRef((a,e)=>{let{asChild:f,...g}=a;return"u">typeof window&&(window[Symbol.for("radix-ui")]=!0),(0,b.jsx)(f?d:c,{...g,ref:e})});return f.displayName=`Primitive.${c}`,{...a,[c]:f}},{});C(function(a,b){a&&j.flushSync(()=>a.dispatchEvent(b))},"name",{value:"dispatchDiscreteCustomEvent",configurable:!0});var E=a.i(586318),F=a.i(745096),G=a.i(972414),H=globalThis?.document?e.useLayoutEffect:()=>{},I=Object.defineProperty,J=e[" useEffectEvent ".trim().toString()],K=e[" useInsertionEffect ".trim().toString()];function L(a){if("function"==typeof J)return J(a);let b=e.useRef(()=>{throw Error("Cannot call an event handler while rendering.")});return"function"==typeof K?K(()=>{b.current=a}):H(()=>{b.current=a}),e.useMemo(()=>(...a)=>b.current?.(...a),[])}I(L,"name",{value:"useEffectEvent",configurable:!0});var M=Object.defineProperty,N=(a,b)=>M(a,"name",{value:b,configurable:!0}),O=e[" useInsertionEffect ".trim().toString()]||H;function P({prop:a,defaultProp:b,onChange:c=N(()=>{},"onChange"),caller:d}){let[f,g,h]=Q({defaultProp:b,onChange:c}),i=void 0!==a,j=i?a:f;if(F.f){let b=e.useRef(void 0!==a);e.useEffect(()=>{let a=b.current,c=i?"controlled":"uncontrolled";(0,G.f)(a===i,`${d} is changing from ${a?"controlled":"uncontrolled"} to ${c}. Components should not switch from controlled to uncontrolled (or vice versa). Decide between using a controlled or uncontrolled value for the lifetime of the component.`),b.current=i},[i,d])}return[j,e.useCallback(b=>{if(i){let c=R(b)?b(a):b;c!==a&&h.current?.(c)}else g(b)},[i,a,g,h])]}function Q({defaultProp:a,onChange:b}){let[c,d]=e.useState(a),f=e.useRef(c),g=e.useRef(b);return O(()=>{g.current=b},[b]),e.useEffect(()=>{f.current!==c&&(g.current?.(c),f.current=c)},[c,f]),[c,d,g]}function R(a){return"function"==typeof a}N(P,"useControllableState"),N(Q,"useUncontrolledState"),N(R,"isFunction");var S=Symbol("RADIX:SYNC_STATE");N(function(a,b,c,d){let{prop:f,defaultProp:g,onChange:h,caller:i}=b,j=void 0!==f,k=L(h);if(F.f){let a=e.useRef(void 0!==f);e.useEffect(()=>{let b=a.current,c=j?"controlled":"uncontrolled";(0,G.f)(b===j,`${i} is changing from ${b?"controlled":"uncontrolled"} to ${c}. Components should not switch from controlled to uncontrolled (or vice versa). Decide between using a controlled or uncontrolled value for the lifetime of the component.`),a.current=j},[j,i])}let l=[{...c,state:g}];d&&l.push(d);let[m,n]=e.useReducer((b,c)=>{if(c.type===S)return{...b,state:c.state};let d=a(b,c);return j&&!Object.is(d.state,b.state)&&k(d.state),d},...l),o=m.state,p=e.useRef(o);e.useEffect(()=>{p.current!==o&&(p.current=o,j||k(o))},[o,p,j]);let q=e.useMemo(()=>void 0!==f?{...m,state:f}:m,[m,f]);return e.useEffect(()=>{j&&!Object.is(f,m.state)&&n({type:S,state:f})},[f,m.state,j]),[q,n]},"useControllableStateReducer");var T=a.i(610772),U=Object.defineProperty,V=(a,b)=>U(a,"name",{value:b,configurable:!0}),W="Tabs",[X,Y]=(0,g.f)(W,[h.B]),Z=(0,h.B)(),[$,_]=X(W),aa=e.forwardRef(V(function(a,c){let{__scopeTabs:d,value:e,onValueChange:f,defaultValue:g,orientation:h="horizontal",dir:i,activationMode:j="automatic",...k}=a,l=(0,E.f)(i),[m,n]=P({prop:e,onChange:f,defaultProp:g??"",caller:W});return(0,b.jsx)($,{scope:d,baseId:(0,T.f)(),value:m,onValueChange:n,orientation:h,dir:l,activationMode:j,children:(0,b.jsx)(D.div,{dir:l,"data-orientation":h,...k,ref:c})})},"Tabs")),ab=e.forwardRef(V(function(a,c){let{__scopeTabs:d,loop:e=!0,...f}=a,g=_("TabsList",d),i=Z(d);return(0,b.jsx)(h.F,{asChild:!0,...i,orientation:g.orientation,dir:g.dir,loop:e,children:(0,b.jsx)(D.div,{role:"tablist","aria-orientation":g.orientation,...f,ref:c})})},"TabsList")),ac=e.forwardRef(V(function(a,c){let{__scopeTabs:d,value:e,disabled:g=!1,...i}=a,j=_("TabsTrigger",d),k=Z(d),l=ae(j.baseId,e),m=af(j.baseId,e),n=e===j.value;return(0,b.jsx)(h.M,{asChild:!0,...k,focusable:!g,active:n,children:(0,b.jsx)(D.button,{type:"button",role:"tab","aria-selected":n,"aria-controls":m,"data-state":n?"active":"inactive","data-disabled":g?"":void 0,disabled:g,id:l,...i,ref:c,onMouseDown:(0,f.f)(a.onMouseDown,a=>{g||0!==a.button||!1!==a.ctrlKey?a.preventDefault():(a.currentTarget.focus(),j.onValueChange(e))}),onKeyDown:(0,f.f)(a.onKeyDown,a=>{!g&&a.target===a.currentTarget&&[" ","Enter"].includes(a.key)&&j.onValueChange(e)}),onFocus:(0,f.f)(a.onFocus,()=>{let a="manual"!==j.activationMode;n||g||!a||j.onValueChange(e)})})})},"TabsTrigger")),ad=e.forwardRef(V(function(a,c){let{__scopeTabs:d,value:f,forceMount:g,children:h,...j}=a,k=_("TabsContent",d),l=ae(k.baseId,f),m=af(k.baseId,f),n=f===k.value,o=e.useRef(n);return e.useEffect(()=>{let a=requestAnimationFrame(()=>o.current=!1);return()=>cancelAnimationFrame(a)},[]),(0,b.jsx)(i.f,{present:g||n,children:({present:d})=>(0,b.jsx)(D.div,{"data-state":n?"active":"inactive","data-orientation":k.orientation,role:"tabpanel","aria-labelledby":l,hidden:!d,id:m,tabIndex:0,...j,ref:c,style:{...a.style,animationDuration:o.current?"0s":void 0},children:d&&h})})},"TabsContent"));function ae(a,b){return`${a}-trigger-${b}`}function af(a,b){return`${a}-content-${b}`}V(ae,"makeTriggerId"),V(af,"makeContentId"),a.s(["Content",0,ad,"List",0,ab,"Root",0,aa,"Trigger",0,ac],926209);var ag=a.i(926209),ag=ag,ah=ag,ai=ag,aj=ag;let ak=(0,c.f)("group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-[3px] text-muted-foreground group-data-horizontal/tabs:h-8 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none",{variants:{variant:{default:"bg-muted",line:"gap-1 bg-transparent"}},defaultVariants:{variant:"default"}});a.s(["S",0,function({className:a,...c}){return(0,b.jsx)(aj.Content,{"data-slot":"tabs-content",className:(0,d.f)("flex-1 text-sm outline-none",a),...c})},"U",0,function({className:a,variant:c="default",...e}){return(0,b.jsx)(ah.List,{"data-slot":"tabs-list","data-variant":c,className:(0,d.f)(ak({variant:c}),a),...e})},"i",0,function({className:a,orientation:c="horizontal",...e}){return(0,b.jsx)(ag.Root,{"data-slot":"tabs","data-orientation":c,className:(0,d.f)("group/tabs flex gap-2 data-horizontal:flex-col",a),...e})},"k",0,function({className:a,...c}){return(0,b.jsx)(ai.Trigger,{"data-slot":"tabs-trigger",className:(0,d.f)("relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 dark:text-muted-foreground dark:hover:text-foreground group-data-[variant=default]/tabs-list:data-active:shadow-sm group-data-[variant=line]/tabs-list:data-active:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4","group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent dark:group-data-[variant=line]/tabs-list:data-active:border-transparent dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent","data-active:bg-background data-active:text-foreground dark:data-active:border-input dark:data-active:bg-input/30 dark:data-active:text-foreground","after:absolute after:bg-foreground after:opacity-0 after:transition-opacity group-data-horizontal/tabs:after:inset-x-0 group-data-horizontal/tabs:after:bottom-[-5px] group-data-horizontal/tabs:after:h-0.5 group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-1 group-data-vertical/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:data-active:after:opacity-100",a),...c})}],677572)},421346,a=>{var b=a.i(98175);let c={achtung:"attention",aktualisieren:"refresh update",angst:"fear scared",anhang:"attachment",ankündigung:"announcement",applaus:"applause",augen:"eyes",augenbraue:"eyebrow",augenrollen:"eyeroll",ausdruckslos:"expressionless",ausrufe:"exclamation",ausrufezeichen:"exclamation mark",auto:"car",begeistert:"excited",benachrichtigung:"notification",benommen:"dizzy",besorgt:"worried",beten:"pray",bier:"beer",bildschirm:"screen monitor",bitte:"please",blau:"blue",boden:"floor rofl",braun:"brown",brille:"glasses",böse:"angry evil",büroklammer:"paperclip",danke:"thanks thank you",datum:"date",daumen:"thumb",denken:"think",dokument:"document",doppelt:"double",drücken:"hug press",einigung:"agreement",einkaufswagen:"cart shopping",einstellungen:"settings",engel:"angel",entsperrt:"unlocked",enttäuscht:"disappointed",erde:"earth",erledigt:"done",erleichtert:"relieved",erröten:"blush",erschöpft:"exhausted",erstaunt:"astonished",erster:"first",explodiert:"exploding",fahrzeug:"vehicle",falsch:"wrong",fehler:"error bug",feiern:"celebrate",fertig:"done finished",feuer:"fire",feuerwehr:"fire truck",fieber:"fever",flehen:"pleading",fluchen:"swearing",foto:"photo",frage:"question",fragezeichen:"question mark",freude:"joy",freundlich:"friendly",frieren:"freezing",froh:"glad",funkeln:"sparkle",funkelnd:"sparkling",gebrochenes:"broken",gedanke:"thought",gehirn:"brain",geist:"ghost",gelb:"yellow",geld:"money",genervt:"annoyed",geschenk:"gift present",gesperrt:"locked",glocke:"bell",glänzend:"shiny",glück:"luck",glücklich:"happy",glückwunsch:"congratulations",glühbirne:"light bulb",grimasse:"grimace",grinsen:"grin",grün:"green",gut:"good",gähnen:"yawn",haken:"check mark",hallo:"hello",handschlag:"handshake",haufen:"poop pile",haus:"house home",heiß:"hot",herz:"heart",herzaugen:"heart eyes",herzen:"hearts",heulen:"crying",hilfe:"help",hoch:"up",hundert:"hundred",hände:"hands",idee:"idea",ja:"yes",kacke:"poop",kaffee:"coffee",kalender:"calendar",kalt:"cold",kamera:"camera",karte:"card map",kichern:"giggle",klatschen:"clap",konfetti:"confetti",kopf:"head",kopfhörer:"headphones",krank:"sick",krankenwagen:"ambulance",kreis:"circle",kreisend:"revolving",kreuz:"cross",kuss:"kiss",lachen:"laugh",laden:"loading store",lautsprecher:"speaker",lecker:"yummy",leise:"quiet",liebe:"love",lieferung:"delivery",lila:"purple",links:"left",lizenz:"license",lustig:"funny",lächeln:"smile",maske:"mask",maus:"mouse",megafon:"megaphone",mund:"mouth",musik:"music",muskel:"muscle",müde:"tired",nachdenken:"thinking",nachdenklich:"thoughtful",nein:"no",neu:"new",notiz:"note",oben:"up",offen:"open",offene:"open",ordner:"folder",paket:"package",perfekt:"perfect",pfeil:"arrow",pokal:"trophy",polizei:"police",prüfen:"check",rechts:"right",reparatur:"repair",roboter:"robot",rot:"red",ruf:"call",runter:"down",sack:"bag",sanduhr:"hourglass",schauen:"look",schelmisch:"smirk",schild:"shield",schlafen:"sleep",schlagend:"beating",schlecht:"bad",schloss:"lock",schlüssel:"key",schnauben:"huff",schock:"shock",schraubenschlüssel:"wrench",schreiben:"write",schreien:"scream",schutz:"protection",schwarz:"black",schweigen:"silence",schweiß:"sweat",schwindelig:"dizzy",schwitzen:"sweat",sieg:"victory",sieger:"winner",skeptisch:"skeptical",sonnenbrille:"sunglasses",spielen:"play",sprachlos:"speechless",sprechblase:"speech bubble",stark:"strong",staunen:"amazed",stern:"star",sternaugen:"star eyes",stopp:"stop",tastatur:"keyboard",teufel:"devil",tipp:"tip",tot:"dead",totenkopf:"skull",traurig:"sad",tränen:"tears",tschüss:"bye",umarmung:"hug",unschuldig:"innocent",unten:"down",verboten:"forbidden",verlegen:"embarrassed",verliebt:"in love",verrückt:"crazy",verstanden:"understood",verwirrt:"confused",verzweifelt:"desperate",wachsend:"growing",warnung:"warning",warten:"wait",wecker:"alarm clock",weinen:"cry",weiß:"white",welt:"world",werkzeug:"tool",werkzeuge:"tools",werkzeugkasten:"toolbox",wichtig:"important",wiederholen:"repeat",winken:"wave",wütend:"angry",zahlung:"payment",zahnrad:"gear",zeigefinger:"index finger",zeigen:"point",zeit:"time",zu:"closed",zunge:"tongue",zwei:"two",zwinkern:"wink",zähne:"teeth",überlegen:"thinking",überrascht:"surprised"},d=(a,d,e,f)=>({key:a,icon:e,get label(){return(0,b.t)(d)},items:f.trim().split("\n").map(a=>{let[b,...d]=a.trim().split(" "),e=d.map(a=>a.toLowerCase());return{e:b,k:[...e,...e.map(a=>c[a]??"")].join(" ").trim()}})}),e=[d("smileys","Smileys","😀",`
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
`),d("gestures","Gesten","👍",`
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
`),d("hearts","Herzen","❤️",`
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
`),d("objects","Dinge","🎉",`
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
`),d("symbols","Symbole","✅",`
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
`)],f=e.flatMap(a=>a.items);a.s(["H",0,function(a,b=64){let c=a.toLowerCase().trim().split(/\s+/).filter(Boolean);return c.length?f.filter(a=>c.every(b=>a.k.includes(b)||a.e===b)).slice(0,b):[]},"a",0,function(a,b,c,d,e=4e3){let f=Math.max(0,Math.min(c,a.length)),g=Math.max(f,Math.min(d,a.length)),h=a.slice(0,f)+b+a.slice(g);return h.length>e?{text:a,cursor:g}:{text:h,cursor:f+b.length}},"z",0,e])},929580,a=>{var b=a.i(98175);let c=[{key:"user",get label(){return(0,b.t)("Name des Ticket-Erstellers")}},{key:"ticket",get label(){return(0,b.t)("Ticketnummer, z. B. #0012")}},{key:"kategorie",get label(){return(0,b.t)("Kategorie des Tickets")}},{key:"bearbeiter",get label(){return(0,b.t)("Dein Benutzername")}},{key:"tebex",get label(){return(0,b.t)("Hinterlegte Tebex-ID (leer, wenn keine)")}}];a.s(["I",0,c,"_",0,function(a,b){let c=a.replace(/\s+$/,"");return c?`${c}

${b}`:b},"q",0,function(a,b){return a.replace(/\{(\w+)\}/g,(a,c)=>{let d=c.toLowerCase();return d in b?b[d]??"":a})}])}]);})()