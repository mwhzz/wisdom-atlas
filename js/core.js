// What every page needs: saving, undo, pictures, dialogs, menus, theme, settings and backups.
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
const uniq=l=>[...new Set(l.filter(Boolean))],fold=s=>s.toLowerCase().normalize("NFC"),words=q=>fold(q).split(/\s+/).filter(Boolean);
const plural=(n,w)=>`${n} ${w}${n===1?"":"s"}`;
const safeUrl=u=>/^https?:\/\//i.test(u||"")?u:"",host=u=>u.replace(/^https?:\/\/(www\.)?/i,""),URL_RE=/https?:\/\/[^\s<>"“”]+/gi;
const ytId=u=>/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})/.exec(u||"")?.[1];
const isoToday=()=>new Date().toLocaleDateString("en-CA");
let lastId=0;const uid=()=>lastId=Math.max(lastId+1,Date.now());
const loadScript=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no()};document.head.append(s)});
// "2026-12-24" as a readable date. The year is left out when it is this year.
function when(s,how){
 const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||"");if(!m)return"";const d=new Date(Date.UTC(m[1],m[2]-1,m[3]));
 return d.toLocaleDateString(LOC(),{timeZone:"UTC",month:how==="long"?"long":"short",day:"numeric",...(d.getUTCFullYear()!==new Date().getFullYear()?{year:"numeric"}:{})});
}
const grow=t=>{t.style.height="auto";t.style.height=t.scrollHeight+"px"};
const curve=(x1,y1,x2,y2)=>{const m=Math.max(46,Math.abs(x2-x1)/2);return`M${x1} ${y1}C${x1+m} ${y1} ${x2-m} ${y2} ${x2} ${y2}`};

// Storage. Without a server everything lives in this browser. Pictures and files are separate records, so undo steps stay small.
let dbp;const openDB=()=>dbp??=new Promise((ok,no)=>{const r=indexedDB.open("wisdomAtlas",1);r.onupgradeneeded=()=>{r.result.createObjectStore("kv");r.result.createObjectStore("media")};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function idb(store,mode,fn){const d=await openDB();return new Promise((ok,no)=>{const t=d.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error);if(mode==="readwrite")t.commit?.()})}
const kvSet=(k,v)=>idb("kv","readwrite",o=>v==null?o.delete(k):o.put(v,k)),kvGet=k=>idb("kv","readonly",o=>o.get(k));
let mediaAt=-1e9;const mediaSet=(id,b)=>{mediaAt=performance.now();return idb("media","readwrite",o=>o.put(b,id))},mediaGet=async id=>await idb("media","readonly",o=>o.get(id))||null;

let db={research:null},past=[],future=[],dirty=false,timer=0,saving=Promise.resolve(),lastSaved="",warned=false;
const channel="BroadcastChannel"in window?new BroadcastChannel("wisdomAtlas"):null;
const failed=()=>{if(!warned)toast("This browser is not saving your changes. Download a backup now.",["Backup",backup]);warned=true};
// Saves run one after another, so an older one can never land on top of a newer one.
function flush(){
 if(!dirty)return saving;dirty=false;clearTimeout(timer);const s=JSON.stringify(db.research);
 return saving=saving.then(async()=>{try{if(s!==lastSaved){await kvSet("research",s);lastSaved=s}warned=false;channel?.postMessage("saved")}catch(e){dirty=true;failed()}});
}
function save(){dirty=true;clearTimeout(timer);timer=setTimeout(flush,200)}
addEventListener("pagehide",flush);document.addEventListener("visibilitychange",()=>{if(document.hidden)flush()});
if(channel)channel.onmessage=async()=>{if(net||dirty||dlg.open||document.activeElement?.matches("textarea,input"))return;try{const s=await kvGet("research");if(!s||dirty||s===lastSaved)return;lastSaved=s;db.research=cleanResearch(JSON.parse(s));past=[];future=[];render()}catch(e){}};
function change(fn){past.push(JSON.stringify(db));if(past.length>40)past.shift();future=[];fn();save();render()}
function step(from,to){if(!from.length)return;to.push(JSON.stringify(db));db=JSON.parse(from.pop());save();render()}
const undo=()=>step(past,future),redo=()=>step(future,past);
async function load(){
 let s;try{s=await kvGet("research")}catch(e){failed()}
 if(s)try{lastSaved=s;db.research=cleanResearch(JSON.parse(s))}catch(e){console.warn("Could not load the saved work",e)}
 db.research??=emptyResearch();return!!s;
}
// Files nothing points to any more are removed a day later. Undo can still bring back what is newer.
async function sweep(){
 if(net)return;const old=Date.now()-864e5;
 try{const all=(await idb("media","readonly",o=>o.getAllKeys())).filter(i=>i<old);if(!all.length)return;if(dirty||dlg.open||performance.now()-mediaAt<6e4)return void setTimeout(sweep,3e4);
  const text=[await kvGet("research")||"",JSON.stringify(db),...past,...future].join(),gone=all.filter(i=>!text.includes(i));if(gone.length)await idb("media","readwrite",o=>{gone.forEach(i=>o.delete(i))})}catch(e){}
}

// Pictures. A reference is {id,w,h}; the picture itself is a Blob.
const urls=new Map();
function putMedia(blob,w=1,h=1,id=uid()){if(!urls.has(id))urls.set(id,URL.createObjectURL(blob));mediaSet(id,blob).catch(failed);return{id,w,h}}
async function mediaUrl(id){if(id>=FROM_SERVER)return"api/files/"+id;if(!urls.has(id)){const b=await mediaGet(id).catch(()=>null);if(!b)return"";if(!urls.has(id))urls.set(id,URL.createObjectURL(b))}return urls.get(id)}
function dataBlob(s){const[h,b]=s.split(","),t=atob(b),a=new Uint8Array(t.length);for(let i=0;i<t.length;i++)a[i]=t.charCodeAt(i);return new Blob([a],{type:h.slice(5,h.indexOf(";"))})}
const img=(m,alt="")=>`<img data-m="${m.id}" alt="${esc(alt)}" draggable="false"${urls.has(m.id)?` src="${urls.get(m.id)}"`:""}>`;
const hydrate=root=>root.querySelectorAll("img[data-m]:not([src])").forEach(async i=>{const u=await mediaUrl(+i.dataset.m);if(u)i.src=u});
async function shrink(file,max){
 const b=await createImageBitmap(file),k=Math.min(1,max/Math.max(b.width,b.height)),c=document.createElement("canvas");
 c.width=Math.max(1,Math.round(b.width*k));c.height=Math.max(1,Math.round(b.height*k));const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(b,0,0,c.width,c.height);
 return putMedia(await new Promise(r=>c.toBlob(r,"image/jpeg",.84)),c.width,c.height);
}
async function shrinkAll(files,max){const out=[];for(const f of files)try{out.push(await shrink(f,max))}catch(e){toast(`Could not read ${f.name||"that image"}`)}return out}

// Dialogs
const dlg=$("dlg");
function openDialog(html,submit,cls=""){
 dlg.className=cls;dlg.innerHTML=`<form method="dialog" novalidate>${html}</form>`;hydrate(dlg);
 dlg.querySelector("form").onsubmit=e=>{e.preventDefault();if(submit(Object.fromEntries(new FormData(e.target)))!==false)dlg.close()};if(!dlg.open)dlg.showModal();
}
dlg.addEventListener("input",()=>{const e=dlg.querySelector(".err");if(e)e.hidden=true});
dlg.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();dlg.querySelector("footer .solid")?.click()}});
dlg.addEventListener("click",e=>{if(e.target.closest("[data-close]"))dlg.close()});
const FOOT=(ok,extra="")=>`<footer><button type="button" class="soft" data-close>Cancel</button><button class="solid">${ok}</button>${extra}</footer>`;
const dlist=(id,l)=>`<datalist id="${id}">${l.map(x=>`<option value="${esc(x)}">`).join("")}</datalist>`;
function ask({title,label,ok,value="",list=[]},fn){openDialog(`<h2>${title}</h2><label>${label}<input name="v" value="${esc(value)}" list="dl" autocomplete="off" autofocus></label>${dlist("dl",list)}${FOOT(ok)}`,d=>{if(!d.v.trim())return false;setTimeout(()=>fn(d.v.trim()))})}
const sure=(title,text,ok,fn)=>openDialog(`<h2>${title}</h2><p>${text}</p>${FOOT(ok)}`,()=>{setTimeout(fn)});
let pickFn=null;function pickImages(fn){pickFn=fn;$("imageFile").click()}
$("imageFile").onchange=e=>{const f=[...e.target.files];e.target.value="";pickFn?.(f)};

// Menu and toast
let menuFns=[];
function showMenu(x,y,items){
 const m=$("menu");menuFns=items.map(i=>i&&i[1]);m.innerHTML=items.map((i,n)=>i?`<button role="menuitem" class="${i[2]||""}" data-m="${n}">${esc(i[0])}</button>`:"<hr>").join("");
 m.hidden=false;m.style.left=Math.max(8,Math.min(x,innerWidth-m.offsetWidth-8))+"px";m.style.top=Math.max(8,Math.min(y,innerHeight-m.offsetHeight-8))+"px";m.querySelector("button").focus({preventScroll:true});
}
const under=(el,items)=>{const r=el.getBoundingClientRect();showMenu(r.left,r.bottom+6,items)},hideMenu=()=>{$("menu").hidden=true};
$("menu").onclick=e=>{const b=e.target.closest("[data-m]");if(b){hideMenu();menuFns[b.dataset.m]()}};
$("menu").onkeydown=e=>{const d={ArrowDown:1,ArrowUp:-1}[e.key];if(!d)return;e.preventDefault();const b=[...$("menu").querySelectorAll("button")];b[(b.indexOf(document.activeElement)+d+b.length)%b.length].focus()};
function toast(msg,act){
 const t=$("toast");t.innerHTML=`<span>${esc(msg)}</span>${act?`<button>${esc(act[0])}</button>`:""}`;t.hidden=false;t.style.animation="none";t.offsetWidth;t.style.animation="";
 if(act)t.querySelector("button").onclick=()=>{t.hidden=true;act[1]()};clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,act?6000:2800);
}

// Light and dark
const isDark=()=>document.documentElement.dataset.theme==="dark";
function paintTheme(t){document.documentElement.dataset.theme=t;const b=$("themeBtn"),l=isDark()?"Switch to light mode":"Switch to dark mode";b.innerHTML=icon(isDark()?"sun":"moon");b.title=l+" (D)";b.setAttribute("aria-label",l);document.querySelector('meta[name="theme-color"]').content=isDark()?"#09090b":"#e4e4e3"}
function setTheme(t){paintTheme(t);try{localStorage.setItem("wisdomAtlasTheme",t)}catch(e){}}
// The new theme spreads out from the button where the browser supports it.
function toggleTheme(){
 const t=isDark()?"light":"dark";if(!document.startViewTransition||matchMedia("(prefers-reduced-motion:reduce)").matches)return setTheme(t);
 const r=$("themeBtn").getBoundingClientRect(),s=document.documentElement.style;s.setProperty("--tx",r.left+r.width/2+"px");s.setProperty("--ty",r.top+r.height/2+"px");document.startViewTransition(()=>setTheme(t));
}
matchMedia("(prefers-color-scheme:dark)").addEventListener("change",e=>{let s;try{s=localStorage.getItem("wisdomAtlasTheme")}catch(x){}if(!s)paintTheme(e.matches?"dark":"light")});

// A backup is one line of JSON that lists its parts, then the parts themselves. Backups made in Canvas Atlas open here too.
const MAGIC="WISDOMATLAS1\n",OLD_MAGIC="CANVASATLAS2\n";
async function backup(){
 toast("Making the backup…");await flush();const parts=[{id:"data",blob:new Blob([JSON.stringify(db)],{type:"application/json"})}],seen=new Set;let gone=0;
 for(const m of fileRefs(db.research)){if(seen.has(m.id)||m.id>=FROM_SERVER)continue;seen.add(m.id);const b=await mediaGet(m.id).catch(()=>null);b?parts.push({id:m.id,blob:b}):gone++}
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([MAGIC,JSON.stringify({parts:parts.map(p=>({id:p.id,type:p.blob.type,size:p.blob.size}))}),"\n",...parts.map(p=>p.blob)],{type:"application/octet-stream"}));
 a.download=`wisdom-atlas-${isoToday()}.atlas`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);toast(gone?`Backup downloaded. ${plural(gone,"file")} could not be read and ${gone===1?"is":"are"} not in it.`:"Backup downloaded with every file");
}
async function readBackup(file){
 const m=await file.slice(0,MAGIC.length).text();if(m!==MAGIC&&m!==OLD_MAGIC)throw new Error("not");
 let head="",end=-1,at=MAGIC.length;while(end<0){const t=await file.slice(at+head.length,at+head.length+262144).text();if(!t)throw new Error("not");head+=t;end=head.indexOf("\n")}
 const h=JSON.parse(head.slice(0,end));at+=new TextEncoder().encode(head.slice(0,end)).length+1;if(h.key)throw new Error("locked");if(h.parts.reduce((a,p)=>a+p.size,at)>file.size)throw new Error("cut");
 const parts=h.parts.map(p=>({id:p.id,blob:file.slice(at,at+=p.size,p.type)})),d=JSON.parse(await parts.find(p=>p.id==="data").blob.text());return{research:cleanResearch(d.research),files:parts.filter(p=>+p.id)};
}
$("restoreFile").onchange=async e=>{
 const f=e.target.files[0];e.target.value="";if(!f)return;
 try{const b=await readBackup(f),r=b.research;if(!r.topics.length)return toast("There is no research in this backup");
  sure("Open this backup?",`It has ${plural(r.works.length,"work")} and ${plural(r.calls.length,"topic")} for students. It takes the place of what is here now.`,"Open backup",async()=>{const use=new Set(fileRefs(r).map(x=>x.id));for(const p of b.files)if(use.has(+p.id))await mediaSet(+p.id,p.blob);change(()=>{db.research=r});Object.assign(rs,{topic:0,mode:"browse",tab:"",role:"admin"});render();toast("Backup opened",["Undo",undo])})}
 catch(x){toast({cut:"This backup is not complete. The file was cut short.",locked:"This backup has a password. Open it in Canvas Atlas, remove the lock, and make a new one."}[x?.message]||"This file is not a Wisdom Atlas backup")}
};

function settings(){
 const row=(name,d,b)=>`<div class="srow"><div><b>${name}</b>${d?`<small>${d}</small>`:""}</div>${b}</div>`,btn=(k,t)=>`<button type="button" class="soft" data-do="${k}">${t}</button>`;
 openDialog(`<h2>Settings</h2>${row("Language","",langPick())}${row("Colours","",`<div class="seg" role="group" aria-label="Colours"><button type="button" data-tone="light">${icon("sun")}Light</button><button type="button" data-tone="dark">${icon("moon")}Dark</button></div>`)}
 ${net?"":row("Backup file","One file with everything in it",`<span>${btn("open","Open")}${btn("backup","Download")}</span>`)+(R().example?row("This is an example","Its people, topics and rewards are made up.",btn("empty","Start with an empty one")):"")}<footer><button class="solid">Done</button></footer>`,()=>{},"set-dlg");
 const show=()=>dlg.querySelectorAll("[data-tone]").forEach(b=>{const on=(b.dataset.tone==="dark")===isDark();b.classList.toggle("on",on);b.setAttribute("aria-pressed",on)});show();
 dlg.querySelector("form").addEventListener("click",e=>{const d=e.target.closest("[data-tone],[data-do]")?.dataset;if(!d)return;if(d.tone){setTheme(d.tone);return show()}if(d.do==="backup")return backup();dlg.close();if(d.do==="open")return $("restoreFile").click();
  change(()=>{db.research=emptyResearch()});Object.assign(rs,{topic:0,mode:"browse",tab:"",role:"admin"});render();toast("The example is gone",["Undo",()=>{undo();rs.role="visitor";render()}])});
}

// Start-up and actions
function drawBars(){$("setBtn").innerHTML=icon("gear")}
function render(){drawBars();drawResearch()}
const ACT={theme:toggleTheme,settings,undo,redo};
document.addEventListener("click",e=>{
 const b=e.target.closest("[data-act]");if(!b){if(!e.target.closest("#menu"))hideMenu();return}
 const wasOpen=!$("menu").hidden&&hideMenu.by===b;hideMenu();if(wasOpen){hideMenu.by=null;return}hideMenu.by=b;ACT[b.dataset.act](b);
});
addEventListener("paste",e=>{
 if(dlg.open)return;if(e.clipboardData.files.length){e.preventDefault();return void takeIn([...e.clipboardData.files],"")}
 if(e.target.closest?.("input,textarea,select"))return;const t=e.clipboardData.getData("text/plain");if(t.trim()){e.preventDefault();takeIn([],t)}
});
addEventListener("dragover",e=>e.preventDefault());
addEventListener("drop",e=>{const f=[...e.dataTransfer.files];if(f.length){e.preventDefault();if(!dlg.open)takeIn(f,"")}});
addEventListener("keydown",e=>{
 if(e.key==="Escape")hideMenu();if((e.ctrlKey||e.metaKey)&&e.code==="KeyK"&&!dlg.open){e.preventDefault();$("rq")?.focus();return}
 if(dlg.open||e.target.matches("input,textarea,select"))return;if(e.key==="/"){e.preventDefault();$("rq")?.focus();return}
 if((e.key==="Enter"||e.key===" ")&&e.target.matches("article[data-act]")){e.preventDefault();ACT[e.target.dataset.act](e.target);return}
 if(e.ctrlKey||e.metaKey){if(net)return;if(e.code==="KeyZ"){e.preventDefault();e.shiftKey?redo():undo()}else if(e.code==="KeyY"){e.preventDefault();redo()}return}
 if(!e.altKey&&e.code==="KeyD"&&!e.repeat)toggleTheme();
});
paintTheme(document.documentElement.dataset.theme);
// The first time, and with no server, the example university opens so there is something to look at.
const ready=new Promise(r=>addEventListener("DOMContentLoaded",r)).then(load).then(async had=>{
 await netStart();if(!net){if(!had){db.research=sampleResearch();save()}let r;try{r=localStorage.getItem("wisdomAtlasRole")}catch(e){}rs.role=["visitor","student","teacher","admin"].includes(r)?r:db.research.example?"visitor":"admin"}
 render();document.body.classList.add("ready");document.fonts?.ready.then(()=>document.querySelectorAll("textarea").forEach(grow));setTimeout(sweep,8e3);
});
// After the first visit over HTTPS, the app opens without internet. The university server does not need this.
if("serviceWorker"in navigator&&/^https?:/.test(location.protocol)&&!document.querySelector('meta[name="atlas-server"]'))addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
