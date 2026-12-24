// The library: topics inside topics, and the work students hand in under them.
// Anyone can publish. "Verified" only comes from a teacher and is lost when the work changes.
const BLOCKS={text:["Text","note"],file:["PDF or file","post"],video:["Video","play"],image:["Photos","board"],table:["Table","table"],steps:["Steps","steps"],object:["Built project","cube"],links:["Sources","links"]};
// Starting layouts. They are suggestions: every work can add, remove and rename sections.
const LAYOUTS={
 engineering:["Engineering",[["text","What it does"],["object","The built project"],["table","Parts and specifications"],["steps","How it was built"],["video","Working video"],["text","What went wrong"],["links","Sources"]]],
 medicine:["Medicine",[["text","Question"],["text","Who and what was studied"],["text","Method"],["table","Findings"],["text","Limits"],["links","Sources"]]],
 microbiology:["Microbiology",[["text","Aim"],["table","Samples and media"],["steps","Procedure"],["image","Observations"],["text","Result"],["links","Sources"]]],
 computing:["Computing",[["text","The problem"],["text","How it works"],["table","Tests and results"],["video","Demo"],["links","Code and sources"]]],
 science:["Science",[["text","Question"],["steps","Method"],["table","Results"],["text","What it means"],["links","Sources"]]],
 business:["Business",[["text","Summary"],["text","Question"],["table","Data"],["text","What it means"],["links","Sources"]]],
 arts:["Arts, law and society",[["text","Summary"],["text","Argument"],["image","Pictures"],["links","Sources"]]],
 general:["General",[["text","Summary"],["file","Paper"],["links","Sources"]]]
};
const emptyResearch=()=>({topics:[],works:[],calls:[],starts:[],people:[],org:"",me:null,draft:null});
let rs={topic:0,work:0,mode:"browse",tab:"",view:"page",q:"",f:{root:"",kind:"",status:"",lang:"",batch:""},shut:{},role:"admin",mv:{x:40,y:40,z:1},deep:true};
const noF=()=>({root:"",kind:"",status:"",lang:"",batch:""});
const R=()=>net?net.data:db.research,topicOf=id=>R().topics.find(t=>t.id===id),workOf=id=>R().works.find(w=>w.id===id);
const kids=id=>R().topics.filter(t=>t.parent===id||t.also.includes(id));
function under1(id,seen=new Set()){if(seen.has(id))return seen;seen.add(id);kids(id).forEach(t=>under1(t.id,seen));return seen}
function pathOf(id){const p=[];let t=topicOf(id);while(t&&!p.includes(t)){p.unshift(t);t=topicOf(t.parent)}return p}
const rootOf=id=>pathOf(id)[0],worksIn=(id,deep)=>{const s=deep?under1(id):new Set([id]);return R().works.filter(w=>s.has(w.topic))};
const layoutFor=id=>{const r=rootOf(id);return r?.layout||(LAYOUTS[r?.tpl]||LAYOUTS.general)[1]};
const SCRIPTS=[["Bangla",/[\u0980-\u09ff]/g],["Hindi",/[\u0900-\u097f]/g],["Arabic",/[\u0600-\u06ff]/g],["English",/[a-z]/gi]];
const guessLang=t=>{const s=SCRIPTS.map(([n,r])=>[n,(t.match(r)||[]).length]).sort((a,b)=>b[1]-a[1])[0];return s[1]?s[0]:""};
const filled=b=>!!(b.text?.trim()||b.items?.length||b.file||b.url||b.where||b.ask||b.rows?.slice(1).some(r=>r.some(c=>c.trim())));
const workText=w=>[w.title,...w.blocks.flatMap(b=>[b.h,b.text,b.url,b.file?.name,b.where,b.ask,...(b.rows||[]).flat()])].filter(Boolean).join(" ");
const fileRefs=r=>[...(r?.starts||[]).flatMap(s=>(s.costs||[]).flatMap(c=>c.file?[c.file]:[])),...(r?.works||[]),...(r?.draft?[r.draft]:[])].flatMap(w=>w.blocks.flatMap(b=>[...(b.items||[]),...(b.file?[b.file]:[])]));
function cleanResearch(d){
 const o=emptyResearch();if(!d)return o;const s=v=>String(v??""),a=v=>Array.isArray(v)?v:[];
 const file=f=>f&&+f.id?{id:+f.id,name:s(f.name),type:s(f.type),size:+f.size||0}:null,ref=m=>m&&+m.id?{id:+m.id,w:+m.w||1,h:+m.h||1}:null;
 const work=w=>({id:+w.id||uid(),topic:+w.topic,title:s(w.title),by:s(w.by),batch:s(w.batch),lang:s(w.lang),status:w.status==="verified"?"verified":"published",teacher:s(w.teacher),when:s(w.when),note:s(w.note),made:s(w.made),from:+w.from||0,
  blocks:a(w.blocks).filter(b=>BLOCKS[b.kind]).map(b=>({kind:b.kind,h:s(b.h),text:s(b.text),url:safeUrl(b.url),where:s(b.where),state:s(b.state),ask:s(b.ask),file:file(b.file),items:a(b.items).map(ref).filter(Boolean),rows:a(b.rows).map(r=>a(r).map(s))}))});
 o.topics=a(d.topics).map(t=>({id:+t.id||uid(),name:s(t.name),parent:+t.parent||0,also:a(t.also).map(Number),about:s(t.about),tpl:LAYOUTS[t.tpl]?t.tpl:"general",layout:Array.isArray(t.layout)?t.layout.filter(x=>BLOCKS[x?.[0]]).map(x=>[x[0],s(x[1])]):null,gaps:a(t.gaps).map(g=>({id:+g.id||uid(),text:s(g.text)}))}));
 const ids=new Set(o.topics.map(t=>t.id));o.topics.forEach(t=>{if(t.parent&&!ids.has(t.parent))t.parent=0;t.also=t.also.filter(x=>ids.has(x)&&x!==t.id)});
 o.works=a(d.works).map(work).filter(w=>ids.has(w.topic));if(d.draft&&ids.has(+d.draft.topic))o.draft={...work(d.draft),start:+d.draft.start||0,rev:+d.draft.rev||0};
 const day=v=>/^\d{4}-\d\d-\d\d$/.test(v)?v:"";o.calls=a(d.calls).filter(c=>ids.has(+c.topic)).map(c=>({id:+c.id||uid(),topic:+c.topic,title:s(c.title),about:s(c.about),kind:WORK_KIND[c.kind]?c.kind:"paper",reward:s(c.reward),amount:Math.max(0,+c.amount||0),back:!!c.back,cap:Math.max(0,+c.cap||0),due:day(c.due),seats:Math.max(0,+c.seats||0),open:c.open!==false,own:!!c.own,gift:!!c.gift,gave:!!c.gave,from:s(c.from),needs:s(c.needs),checks:s(c.checks),help:s(c.help),ok:c.ok!==false,say:s(c.say),teacher:s(c.teacher),mine:!!c.mine,at:day(c.at)}));
 const cs1=new Set(o.calls.map(c=>c.id));o.starts=a(d.starts).filter(x=>cs1.has(+x.call)).map(x=>({id:+x.id||uid(),call:+x.call,names:a(x.names).map(s),people:[],mine:!!x.mine,work:+x.work||0,at:day(x.at),given:!!x.given,paid:+x.paid||0,costs:a(x.costs).map(y=>({t:s(y.t),n:Math.max(0,+y.n||0),file:file(y.file)}))}));o.org=s(d.org);o.career=!!d.career;o.example=!!d.example;if(d.me)o.me={name:s(d.me.name),dept:+d.me.dept||0};return o;
}

// Files keep their original bytes. Only PDFs and videos open here; anything else is a download.
const isPdf=f=>f.type==="application/pdf"||/\.pdf$/i.test(f.name),fsize=n=>n>1048576?(n/1048576).toFixed(1)+" MB":Math.max(1,Math.round(n/1024))+" KB";
async function putFile(f,step1){
 if(net)return netFile(f,step1);
 if(f.size>5e8){toast(`${f.name} is over 500 MB. Upload it elsewhere and add the link.`);return null}
 const id=uid();try{await mediaSet(id,f);return{id,name:f.name,type:f.type,size:f.size}}catch(e){toast(`There is not enough space in this browser for ${f.name}`);return null}
}
const photos=async f=>{const l=await shrinkAll(f,1600);return net?netPics(l):l};
async function fileUrl(f){if(f.id>=FROM_SERVER)return"api/files/"+f.id;const b=await mediaGet(f.id).catch(()=>null);return b?URL.createObjectURL(new Blob([b],{type:isPdf(f)?"application/pdf":/^video\//.test(f.type)?f.type:"application/octet-stream"})):""}
let live=[];
function openFiles(root){
 live.forEach(URL.revokeObjectURL);live=[];
 root.querySelectorAll("[data-file]").forEach(async e=>{const f=JSON.parse(e.dataset.file),u=await fileUrl(f);if(!e.isConnected)return;if(!u){e.outerHTML=`<p class="lost">${esc(f.name)} is not stored on this device.</p>`;return}live.push(u);if(e.tagName==="A")e.href=u;else e.src=u});
}

const badge=w=>w.status==="verified"?`<span class="badge ok">${icon("check")}Verified</span>`:`<span class="badge">Not verified</span>`;
const kindsOf=w=>uniq(w.blocks.filter(filled).map(b=>b.kind)).filter(k=>/file|video|object|image|table/.test(k));
const crumbs=(id,last)=>`<nav class="crumbs" aria-label="Path">${scope1()?"":'<button data-act="rTopic" data-id="0">Library</button><i>/</i>'}${pathOf(id).slice(0,last?undefined:-1).map((t,i)=>`${i?"<i>/</i>":""}<button data-act="rTopic" data-id="${t.id}">${esc(t.name)}</button>`).join("")}</nav>`;
const workCard=(w,showPath)=>`<article class="wcard ${w.status}" data-act="rWork" data-id="${w.id}" tabindex="0" role="link" aria-label="${esc(w.title)}"><div class="wtop">${badge(w)}${w.note?'<span class="badge warn">Changes asked</span>':""}<span class="ks">${kindsOf(w).map(k=>`<span title="${BLOCKS[k][0]}">${icon(BLOCKS[k][1])}</span>`).join("")}</span></div>
 <h3 dir="auto">${esc(w.title)}</h3><p dir="auto">${esc((w.blocks.find(b=>b.text)?.text||"").slice(0,170))}</p><footer>${showPath?`<span dir="auto">${pathOf(w.topic).map(t=>esc(t.name)).join(" / ")}</span>`:""}<span>${[w.by,w.batch,w.lang].filter(Boolean).map(esc).join(" · ")}</span></footer></article>`;
const orderWorks=l=>[...l].sort((a,b)=>(b.status==="verified")-(a.status==="verified")||b.id-a.id);

function treeHTML(id=0,depth=0,seen=[]){
 return(id?kids(id):roots()).filter(t=>!seen.includes(t.id)).map(t=>{const c=kids(t.id).length,shut=rs.shut[t.id]??(depth>0&&!pathOf(rs.topic).includes(t)),n=worksIn(t.id,true).length;
  return`<li><div class="${t.id===rs.topic?"on":""}" style="--d:${depth}">${c?`<button class="tw" data-act="rFold" data-id="${t.id}" data-shut="${shut?1:""}" aria-expanded="${!shut}" aria-label="${shut?"Open":"Close"} ${esc(t.name)}">${icon("down")}</button>`:'<span class="tw"></span>'}<button data-act="rTopic" data-id="${t.id}"><span dir="auto">${esc(t.name)}</span>${n?`<small>${n}</small>`:""}</button></div>${c&&!shut?`<ul>${treeHTML(t.id,depth+1,[...seen,t.id])}</ul>`:""}</li>`}).join("");
}
function searchHTML(){
 const w=words(rs.q),f=rs.f,near=inScope(),all1=orderWorks(R().works.filter(x=>{const h=fold([workText(x),x.by,x.batch,x.lang,...pathOf(x.topic).map(t=>t.name)].join(" "));return w.every(y=>h.includes(y))&&(!f.root||rootOf(x.topic)?.id===+f.root)&&(!f.kind||kindsOf(x).includes(f.kind))&&(!f.status||x.status===f.status)&&(!f.lang||x.lang===f.lang)&&(!f.batch||x.batch===f.batch)&&(!f.mine||x.mine)&&(!f.check||x.status!=="verified"&&!x.note&&!x.mine)})),l=f.mine?all1:all1.filter(x=>near(x.topic)),far=all1.length-l.length;
 const ts=w.length?R().topics.filter(t=>near(t.id)&&w.every(y=>fold(t.name+" "+t.about).includes(y))).slice(0,12):[];
 const nv=l.filter(x=>x.status==="verified").length;return`<p class="count">${f.mine?"Your work: ":f.check?"Waiting for a teacher: ":""}${plural(l.length,"work")}${f.mine||f.check?"":" found"}${nv&&nv<l.length?`, ${nv} verified shown first`:""}</p>${ts.length?`<div class="subs">${ts.map(subCard).join("")}</div>`:""}<div class="wgrid">${l.slice(0,120).map(x=>workCard(x,true)).join("")}</div>${far?`<button class="soft allt" data-act="uAll" data-v="1">${far} more in other departments</button>`:""}${l.length||ts.length||far?"":'<div class="zero"><h2>Nothing matches yet.</h2><p>Try fewer words, or remove a filter.</p><div><button class="soft" data-act="rClear">Clear search and filters</button></div></div>'}`;
}
const subCard=t=>{const l=worksIn(t.id,true),v=l.filter(w=>w.status==="verified").length,c=kids(t.id).length;return`<button class="sub" data-act="rTopic" data-id="${t.id}"><b dir="auto">${esc(t.name)}</b><small>${[c?plural(c,"topic"):"",l.length?plural(l.length,"work"):c?"no work yet":"No work yet",v?v+" verified":""].filter(Boolean).join(", ")}</small></button>`};
function topicPage(t){
 const deep=rs.deep&&kids(t.id).length,l=orderWorks(worksIn(t.id,deep)),sub=kids(t.id),also=t.also.map(topicOf).filter(Boolean);
 return`${crumbs(t.id)}<header class="th1"><h1 dir="auto">${esc(t.name)}</h1><div class="hold">${signed()?`<button class="solid" data-act="rNew" data-id="${t.id}">Add work</button>`:""}${staff()?`<button class="soft" data-act="rSub" data-id="${t.id}">Add topic inside</button><button class="ghost sq" data-act="rMenu" data-id="${t.id}" aria-label="Topic options" aria-haspopup="menu">${icon("more")}</button>`:""}</div></header>
 ${t.about?`<p class="lead" dir="auto">${esc(t.about)}</p>`:""}${also.length?`<p class="mute">Also part of ${also.map(a=>`<button class="lnk" data-act="rTopic" data-id="${a.id}">${pathOf(a.id).map(x=>esc(x.name)).join(" / ")}</button>`).join(", ")}</p>`:""}
 ${sub.length?`<section><h2>Topics inside</h2><div class="subs">${sub.map(subCard).join("")}</div></section>`:""}
 <section><div class="sh"><h2>Work</h2>${sub.length?`<label class="chk"><input type="checkbox" id="rDeep"${rs.deep?" checked":""}>Include topics inside</label>`:""}</div>${l.length?`<div class="wgrid">${l.map(w=>workCard(w,w.topic!==t.id)).join("")}</div>`:`<div class="dropz"><b>No work here yet.</b>${signed()?`<span>Drop a PDF, video or photo on this page, or write it here.</span><button class="solid" data-act="rNew" data-id="${t.id}">Add work</button>`:""}</div>`}</section>
 <section><div class="sh"><h2>Still open</h2>${signed()?`<button class="soft" data-act="rGap" data-id="${t.id}">Add a question</button>`:""}</div>${t.gaps.length?`<div class="gaps">${t.gaps.map(g=>`<div><span dir="auto">${esc(g.text)}</span>${signed()?`<button class="soft" data-act="rGapWork" data-id="${t.id}" data-g="${g.id}">Work on this</button>`:""}${staff()?`<button class="ghost" data-act="uGapCall" data-id="${t.id}" data-g="${g.id}">Offer to students</button>`:""}${staff()||g.mine?`<button class="ghost sq" data-act="rGapDrop" data-id="${t.id}" data-g="${g.id}" aria-label="Remove question">${icon("close")}</button>`:""}</div>`).join("")}</div>`:'<p class="mute">Questions nobody has answered go here, so the next batch knows where to start.</p>'}</section>`;
}
const lines1=t=>t.split("\n").map(x=>x.trim()).filter(Boolean);
const fileTag=f=>esc(JSON.stringify(f));
const ytBox=u=>`<button class="ytb" data-act="rPlay" data-u="${esc(u)}" aria-label="Play video"><img src="https://i.ytimg.com/vi/${ytId(u)}/hqdefault.jpg" alt="" referrerpolicy="no-referrer"><i>${icon("play")}</i></button>`;
const SHOW={
 text:b=>`<div class="prose" dir="auto">${esc(b.text)}</div>`,
 steps:b=>`<ol class="stp">${lines1(b.text).map(x=>`<li dir="auto">${esc(x)}</li>`).join("")}</ol>`,
 links:b=>`<ul class="src">${lines1(b.text).map(x=>{const u=x.match(URL_RE)?.[0];return`<li dir="auto">${u?`${esc(x.replace(u,"").trim())} <a href="${esc(u)}" target="_blank" rel="noopener">${esc(host(u))}</a>`:esc(x)}</li>`}).join("")}</ul>`,
 image:b=>`<div class="phs">${b.items.map(m=>`<div style="flex:${m.w/m.h}">${img(m)}</div>`).join("")}</div>`,
 table:b=>`<div class="tw1"><table><thead><tr>${b.rows[0].map(c=>`<th dir="auto">${esc(c)}</th>`).join("")}</tr></thead><tbody>${b.rows.slice(1).filter(r=>r.some(c=>c.trim())).map(r=>`<tr>${r.map(c=>`<td dir="auto">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`,
 video:b=>b.file?`<video controls preload="metadata" data-file="${fileTag(b.file)}"></video>`:ytId(b.url)?ytBox(b.url):`<a class="soft" href="${esc(b.url)}" target="_blank" rel="noopener">Watch on ${esc(host(b.url).split("/")[0])}${icon("out")}</a>`,
 file:b=>b.file?`<div class="fl">${icon("post")}<span><b>${esc(b.file.name)}</b><small>${fsize(b.file.size)}</small></span><a class="soft" data-file="${fileTag(b.file)}" download="${esc(b.file.name)}">Download</a></div>${isPdf(b.file)?`<iframe class="pdf" title="${esc(b.file.name)}" data-file="${fileTag(b.file)}"></iframe>`:""}`:`<a class="soft" href="${esc(b.url)}" target="_blank" rel="noopener">Open ${esc(host(b.url).split("/")[0])}${icon("out")}</a>`,
 object:b=>`<dl class="obj">${[["Kept at",b.where],["Condition",b.state],["Ask",b.ask]].filter(x=>x[1]).map(([k,v])=>`<div><dt>${k}</dt><dd dir="auto">${esc(v)}</dd></div>`).join("")}</dl>${b.text?`<div class="prose" dir="auto">${esc(b.text)}</div>`:""}${b.items.length?SHOW.image(b):""}`
};
function workPage(w){
 const t=asTeacher(w);
 return`<div class="read">${crumbs(w.topic,true)}<header class="th1"><h1 dir="auto">${esc(w.title)}</h1><div class="hold"><button class="soft" data-act="rCite" data-id="${w.id}">Cite</button>${canEdit(w)?`<button class="soft" data-act="rEdit" data-id="${w.id}">Edit</button>`:""}<button class="ghost sq" data-act="rWorkMenu" data-id="${w.id}" aria-label="Work options" aria-haspopup="menu">${icon("more")}</button></div></header>
 <p class="mute">${[w.by,w.batch,w.lang,when(w.made,"long")].filter(Boolean).map(esc).join(" · ")}</p>
 <div class="stat ${w.status}">${w.status==="verified"?`${icon("check")}<span><b>Verified by ${esc(w.teacher)}</b><small>${when(w.when,"long")}</small></span>`:`<span><b>Published, not verified</b><small>${t&&w.mine?"Another teacher has to verify your own work.":"A teacher has not checked this yet."}</small></span>`}${t?(w.status==="verified"?`<button class="soft" data-act="rUnverify" data-id="${w.id}">Remove verification</button>`:`<button class="soft" data-act="rAsk" data-id="${w.id}">Ask for changes</button>${w.mine?"":`<button class="solid" data-act="rVerify" data-id="${w.id}">Verify</button>`}`):""}</div>
 ${costBox(w)}${w.note?`<div class="stat warn"><span><b>Changes asked by ${esc(w.teacher||"a teacher")}</b><small dir="auto">${esc(w.note)}</small></span></div>`:""}
 ${w.blocks.filter(filled).map(b=>`<section><h2 dir="auto">${esc(b.h||BLOCKS[b.kind][0])}</h2>${SHOW[b.kind](b)}</section>`).join("")}</div>`;
}

// A source line for a paper, and the same thing for reference managers.
function citeForms(w){
 const who=w.by.trim()||"Unknown author",year=(String(w.made).match(/\d{4}/)||["n.d."])[0],dept=rootOf(w.topic)?.name||"",where1=[dept,"Wisdom Atlas"].filter(Boolean).join(", "),state=w.status==="verified"?`Verified by ${w.teacher}`:"Not verified by a teacher",tex=s=>String(s).replace(/[\\{}]/g,"").replace(/[&%$#_]/g,"\\$&");
 const key=((who.match(/[a-z]+/gi)||["work"])[0]+(year==="n.d."?"":year)).toLowerCase()+String(w.id).slice(-3);
 return[["In a paper",`${who} (${year}). ${w.title}. ${where1}. ${state}.`],["BibTeX",`@misc{${key},\n  author = {${tex(who).replace(/\s*(,|;| and )\s*/g," and ")}},\n  title = {${tex(w.title)}},\n  year = {${year}},\n  howpublished = {${tex(where1)}},\n  note = {${tex(state)}}\n}`]];
}
function citeWork(w){
 const l=citeForms(w);openDialog(`<h2>Cite this work</h2>${l.map(([n,t],i)=>`<div class="cite"><div><b>${n}</b><button type="button" class="soft" data-c="${i}">Copy</button></div><pre dir="auto">${esc(t)}</pre></div>`).join("")}<footer><button type="button" class="soft" data-close>Close</button></footer>`,()=>{});
 dlg.querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>copy(l[b.dataset.c][1]));
}

// Writing
const newBlock=(kind,h="")=>({kind,h,text:"",url:"",where:"",state:"",ask:"",file:null,items:[],rows:kind==="table"?[["Item","Value"],["",""],["",""]]:[]});
const HINT={text:"Write in any language",steps:"One step on each line",links:"One source on each line"};
function blockEdit(b,i,n){
 const inp=(f,l,p="")=>`<label>${l}<input data-f="${f}" value="${esc(b[f])}" placeholder="${p}" dir="auto"></label>`;
 const pics1=()=>`<div class="imgs">${b.items.map((m,k)=>`<figure>${img(m)}<button type="button" data-x="unpic" data-k="${k}" aria-label="Remove photo">${icon("close")}</button></figure>`).join("")}<button type="button" class="line-btn" data-x="pic">${icon("plus")}Add photos</button></div>`;
 const up=(l)=>b.file?`<div class="fl">${icon(BLOCKS[b.kind][1])}<span><b>${esc(b.file.name)}</b><small>${fsize(b.file.size)}</small></span><button type="button" class="ghost sq" data-x="unfile" aria-label="Remove file">${icon("close")}</button></div>`:`<div class="two"><button type="button" class="line-btn" data-x="file">${icon("plus")}${l}</button><input data-f="url" type="url" value="${esc(b.url)}" placeholder="or paste a link" aria-label="Link"></div>`;
 const body={text:()=>`<textarea data-f="text" rows="4" dir="auto" placeholder="${HINT.text}">${esc(b.text)}</textarea>`,steps:()=>`<textarea data-f="text" rows="4" dir="auto" placeholder="${HINT.steps}">${esc(b.text)}</textarea>`,links:()=>`<textarea data-f="text" rows="3" dir="auto" placeholder="${HINT.links}">${esc(b.text)}</textarea>`,
  image:pics1,video:()=>up("Choose a video"),file:()=>up("Choose a PDF or file"),
  object:()=>`<div class="three">${inp("where","Where it is kept","Robotics lab, shelf 3")}${inp("state","Condition","Works")}${inp("ask","Who to ask","Name or room")}</div><textarea data-f="text" rows="2" dir="auto" placeholder="What it can do">${esc(b.text)}</textarea>${pics1()}`,
  table:()=>`<div class="tw1"><table class="te">${b.rows.map((r,y)=>`<tr>${r.map((c,x)=>`<td><input data-r="${y}" data-c="${x}" value="${esc(c)}" dir="auto" aria-label="Row ${y+1}, column ${x+1}"></td>`).join("")}</tr>`).join("")}</table></div><div class="hold"><button type="button" class="soft" data-x="row">Add row</button><button type="button" class="soft" data-x="col">Add column</button><small>You can paste cells from Excel or Sheets.</small></div>`}[b.kind]();
 return`<section class="be" data-i="${i}"><div class="bh">${icon(BLOCKS[b.kind][1])}<input data-f="h" value="${esc(b.h)}" placeholder="${BLOCKS[b.kind][0]}" aria-label="Section heading" dir="auto"><button type="button" class="ghost sq" data-x="up" aria-label="Move up"${i?"":" disabled"}>${icon("up")}</button><button type="button" class="ghost sq" data-x="down" aria-label="Move down"${i<n-1?"":" disabled"}>${icon("down")}</button><button type="button" class="ghost sq" data-x="cut" aria-label="Remove section">${icon("close")}</button></div>${body}</section>`;
}
function editPage(){
 const d=R().draft,r=rootOf(d.topic),n=d.blocks.length,s=startOf(d.start)||R().starts.find(s=>s.mine&&s.work&&s.work===d.from),c=s&&callOf(s.call);
 return`<div class="read edit">${c?`<p class="forc">${icon(WORK_KIND[c.kind][1])}<span>${WORK_KIND[c.kind][0]}</span>${c.due&&!s.work?`<i>·</i><span>${dueSay(c.due)}</span>`:""}</p>`:crumbs(d.topic,true)}<header class="th1"><input class="ti" data-d="title" value="${esc(d.title)}" placeholder="Title" aria-label="Title" dir="auto"></header><p class="err" hidden></p>
 <div class="three"><label>Written by<input data-d="by" value="${esc(d.by)}" placeholder="Names of everyone" dir="auto"></label><label>Batch or year<input data-d="batch" value="${esc(d.batch)}" list="rb"></label><label>Language<input data-d="lang" value="${esc(d.lang)}" placeholder="Found from the text" list="rl"></label></div>${dlist("rb",uniq(R().works.map(w=>w.batch)))}${dlist("rl",uniq(["Bangla","English","Hindi","Arabic",...R().works.map(w=>w.lang)]))}
 ${r?.tpl==="medicine"?'<p class="safe">Leave out names, faces, phone numbers and hospital numbers of patients.</p>':""}
 <div id="blocks">${d.blocks.map((b,i)=>blockEdit(b,i,n)).join("")}</div>
 <div class="addb"><small>Add a section</small>${Object.entries(BLOCKS).map(([k,[l,ic]])=>`<button type="button" class="soft" data-x="add" data-k="${k}">${icon(ic)}${l}</button>`).join("")}</div>
 <footer class="pub"><button class="solid" data-act="rPublish">${c&&(d.start||workOf(d.from)?.note)?"Hand in":d.from?"Save changes":"Publish"}</button><button class="soft" data-act="rLeave">Finish later</button><button class="ghost" data-act="rDiscard">Discard</button><span></span>${staff()?`<button class="ghost" data-act="rLayout">Use these sections for all of ${esc(r?.name)}</button>`:""}</footer><p class="mute">Empty sections are left out. ${d.from&&workOf(d.from)?.status==="verified"?"This work is verified. Saving a change means a teacher has to verify it again.":c?"A teacher reads it and tells you what to change, or verifies it.":"Your work is public right away, and marked as not verified until a teacher checks it."}</p></div>`;
}

// Map
function mapNodes(){
 const out=[],edges=[];let row=0;
 const walk=(t,d,seen)=>{const c=(mapShut(t.id,d)?[]:kids(t.id)).filter(k=>!seen.includes(k.id)),me={t,d,y:0,n:kids(t.id).length};out.push(me);
  if(!c.length)me.y=row++;else{const ch=c.map(k=>walk(k,d+1,[...seen,t.id]));me.y=(ch[0].y+ch.at(-1).y)/2;ch.forEach(k=>edges.push([me,k]))}return me};
 (rs.topic?[topicOf(rs.topic)]:roots()).forEach(t=>{walk(t,0,[]);row+=.35});return{out,edges,rows:row};
}
// The full map starts with two levels open so names stay readable.
const mapShut=(id,d)=>rs.shut["m"+id]??(!rs.topic&&d>0);
const MW=212,MX=292,MY=86;
function mapHTML1(){
 const{out,edges}=mapNodes(),st=t=>{const l=worksIn(t.id);return l.some(w=>w.status==="verified")?"v":l.length?"p":"e"};
 return`${rs.topic?crumbs(rs.topic,true):""}<div id="rmap" tabindex="0" aria-label="Topic map"><div id="rspace"><svg>${edges.map(([a,b])=>`<path d="${curve(a.d*MX+MW,a.y*MY+33,b.d*MX,b.y*MY+33)}" class="${st(b.t)}"/>`).join("")}</svg>
 ${out.map(o=>{const l=worksIn(o.t.id),inn=worksIn(o.t.id,true).length,v=l.filter(w=>w.status==="verified").length;return`<div class="mn ${st(o.t)}" style="left:${o.d*MX}px;top:${o.y*MY}px"><button data-act="rOpen" data-id="${o.t.id}"><b dir="auto">${esc(o.t.name)}</b><small>${v?v+" verified":l.length?"Not verified":inn?plural(inn,"work")+" inside":"No work yet"}${l.length>v&&v?`, ${l.length-v} not`:""}</small></button>${staff()?`<button class="pl" data-act="rSub" data-id="${o.t.id}" aria-label="Add a topic inside ${esc(o.t.name)}">${icon("plus")}</button>`:""}${o.n?`<button class="fo" data-act="rMapFold" data-id="${o.t.id}" data-shut="${mapShut(o.t.id,o.d)?1:""}" aria-label="${mapShut(o.t.id,o.d)?"Show":"Hide"} topics inside ${esc(o.t.name)}">${mapShut(o.t.id,o.d)?o.n:"−"}</button>`:""}</div>`}).join("")}</div>
 <div class="mz pill"><button class="ghost sq" data-act="rZoom" data-v="0.8" aria-label="Zoom out">−</button><button class="ghost" data-act="rFit">Fit</button><button class="ghost sq" data-act="rZoom" data-v="1.25" aria-label="Zoom in">${icon("plus")}</button></div><div class="mk pill"><span class="kv"><i></i>Verified</span><span class="kp"><i></i>Not verified</span><span class="ke"><i></i>No work yet</span></div></div>`;
}
const mapMove=()=>{const s=$("rspace");if(s)s.style.transform=`translate(${rs.mv.x}px,${rs.mv.y}px) scale(${rs.mv.z})`};
function mapFit(){const m=$("rmap");if(!m)return;const{out}=mapNodes(),w=(Math.max(...out.map(o=>o.d))*MX+MW+20),h=Math.max(...out.map(o=>o.y))*MY+66,z=Math.max(.85,Math.min(1.1,(m.clientWidth-60)/w,(m.clientHeight-120)/h));rs.mv={z,x:Math.max(24,(m.clientWidth-w*z)/2),y:Math.max(24,(m.clientHeight-50-h*z)/2)};mapMove()}
function mapZoom(k,cx,cy){const m=$("rmap").getBoundingClientRect(),v=rs.mv,x=(cx??m.left+m.width/2)-m.left,y=(cy??m.top+m.height/2)-m.top,z=Math.max(.25,Math.min(2,v.z*k));v.x=x-(x-v.x)*z/v.z;v.y=y-(y-v.y)*z/v.z;v.z=z;mapMove()}

const searching=()=>rs.q.trim()||Object.values(rs.f).some(Boolean);
const inLib=()=>rs.mode==="browse"&&uniTab()==="lib";
function resBody(){
 const m=$("rMain");if(!m)return drawResearch();if(rs.topic&&!topicOf(rs.topic))rs.topic=0;const w=workOf(rs.work);if(rs.mode==="read"&&!w||rs.mode==="edit"&&!R().draft||rs.mode==="call"&&!callOf(rs.call))rs.mode="browse";
 const lib1=inLib(),none=lib1&&net&&!R().topics.length,map=lib1&&!none&&!searching()&&rs.view==="map",t=topicOf(rs.topic);m.className=map?"ismap":"";
 m.innerHTML=rs.mode==="edit"?editPage():rs.mode==="read"?workPage(w):rs.mode==="call"?callPage(callOf(rs.call)):!lib1?UPAGE[uniTab()]():none?startHTML():searching()?searchHTML():map?mapHTML1():t?topicPage(t):`<header class="th1"><h1>Library</h1>${staff()?'<div class="hold"><button class="soft" data-act="uDeps">Add departments</button></div>':""}</header><section><h2>Departments</h2><div class="subs">${roots().map(subCard).join("")}</div></section>${[["Verified work","verified"],...(staff()?[["Published, waiting for a teacher","published"]]:[])].map(([h,s])=>{const l=orderWorks(R().works.filter(w=>w.status===s)).slice(0,6);return l.length?`<section><h2>${h}</h2><div class="wgrid">${l.map(x=>workCard(x,true)).join("")}</div></section>`:""}).join("")}`;
 hydrate(m);openFiles(m);if(map)drawResearch.key===mapKey()?mapMove():mapFit();drawResearch.key=map?mapKey():"";
 const v=$("rView");if(v)v.hidden=none||!!searching();
}
const mapKey=()=>"m"+rs.topic;
function drawResearch(){
 const el=$("research"),top=el.scrollTop;document.body.dataset.role=roleNow();document.body.dataset.part=gated()||!inLib()?"desk":"lib";
 if(!net)try{localStorage.setItem("wisdomAtlasRole",rs.role)}catch(e){}
 if(gated())return drawGate(el);gs={};
 if(!net&&!R().topics.length)return void(el.innerHTML=`<div class="zero first"><h1>One place for everything your university finds out.</h1><p>Teachers offer topics, students register and hand in their work, and every finished paper stays here for the next batch.</p><div><button class="solid" data-act="uDeps">Add your departments</button><button class="soft" data-act="rPapers">See an example university</button></div></div>`);
 if(rs.mode==="read"&&!workOf(rs.work)||rs.mode==="edit"&&!R().draft||rs.mode==="call"&&!callOf(rs.call))rs.mode="browse";const lib1=inLib(),d=scope1(),where1=[rs.mode,uniTab(),rs.topic,rs.work,rs.call,rs.view].join();if(lib1&&d&&!inScope()(rs.topic))rs.topic=d;
 const o=(k,l,first)=>`<select data-rf="${k}" aria-label="${first}"><option value="">${first}</option>${l.map(([v,n])=>`<option value="${esc(v)}"${String(v)===String(rs.f[k])?" selected":""}>${esc(n)}</option>`).join("")}</select>`,W=R().works,same=l=>uniq(l).sort().map(x=>[x,x]),fo=rs.fo||["root","kind","status","batch","lang"].some(k=>rs.f[k]),dn=topicOf(myDept())?.name;
 el.innerHTML=uniTop()+(!lib1?'<div class="rlay one"><section id="rMain"></section></div>':`<div class="rlay"><div class="rtop"><label class="big">${icon("search")}<input id="rq" type="search" placeholder="Search topics, papers, people, any language" aria-label="Search research" autocomplete="off" value="${esc(rs.q)}"></label>
 <div class="rfil">${dn?`<div class="seg" role="group" aria-label="Department"><button data-act="uAll" class="${rs.all?"":"on"}" aria-pressed="${!rs.all}"><span dir="auto">${esc(dn)}</span></button><button data-act="uAll" data-v="1" class="${rs.all?"on":""}" aria-pressed="${!!rs.all}">All departments</button></div>`:""}<button class="ghost" data-act="uFil" aria-expanded="${!!fo}">Filters${icon("down")}</button>${fo?`${dn&&!rs.all?"":o("root",kids(0).map(t=>[t.id,t.name]),"All departments")}${o("kind",["file","video","object","image","table"].map(k=>[k,BLOCKS[k][0]]),"Any material")}${o("status",[["verified","Verified"],["published","Not verified"]],"Verified or not")}${o("batch",same(W.map(w=>w.batch)),"Any batch")}${o("lang",same(W.map(w=>w.lang)),"Any language")}`:""}</div></div>
 <aside><ul class="tree">${d?"":`<li><div class="${rs.topic?"":"on"}" style="--d:0"><span class="tw"></span><button data-act="rTopic" data-id="0"><span>All topics</span></button></div></li>`}${treeHTML()}</ul>${staff()?`<button class="ghost addt" data-act="rSub" data-id="${rs.topic}">${icon("plus")}${rs.topic?"Add topic inside":"Add department"}</button>`:""}
 ${R().draft?`<button class="resume" data-act="rResume"><small>Unfinished work</small><b>${esc(R().draft.title||"Untitled")}</b></button>`:""}</aside>
 <div class="rbar"><div class="seg" id="rView">${[["page","Page"],["map","Map"]].map(([k,n])=>`<button data-act="rView" data-v="${k}" class="${rs.view===k?"on":""}" aria-pressed="${rs.view===k}">${n}</button>`).join("")}</div></div><section id="rMain"></section></div>`);
 resBody();el.scrollTop=drawResearch.at===where1?top:0;drawResearch.at=where1;livePeak();
}

// Actions
function startWork(topic,o={}){
 const go1=()=>{const prev=R().works.at(-1);R().draft={id:uid(),topic,title:"",by:rs.me||(net?"":db.research.me?.name)||"",batch:net?.me?.batch||prev?.batch||"",lang:"",status:"published",teacher:"",when:"",note:"",made:isoToday(),from:0,blocks:layoutFor(topic).map(([k,h])=>newBlock(k,h)),...o};keep();rs.mode="edit";drawResearch();if(!o.title)document.querySelector(".ti")?.focus()};
 R().draft&&(R().draft.title||R().draft.blocks.some(filled))?sure("Replace your unfinished work?",`“${esc(R().draft.title||"Untitled")}” has not been published. Starting a new one discards it.`,"Discard and start new",go1):go1();
}
async function filesToBlocks(files){
 const out=[];for(const f of files){if(/^image\//.test(f.type)){const[m]=await photos([f]);if(m){const last1=out.find(b=>b.kind==="image");last1?last1.items.push(m):out.push({...newBlock("image"),items:[m]})}}
  else{const r=await putFile(f);if(r)out.push({...newBlock(/^video\//.test(f.type)?"video":"file",/^video\//.test(f.type)?"":isPdf(f)?"Paper":""),file:r})}}return out;
}
// Files, links or text dropped or pasted here become sections.
async function takeIn(files,text){
 if(!signed())return toast("Sign in to add work");const mine0=!inLib()&&rs.mode==="browse"&&roleNow()==="student"&&myStart();if(mine0&&!workOf(mine0.work)&&files.length)return pdfFor(mine0,files);if(rs.mode!=="edit"&&(!rs.topic||!inLib()))return toast("Open a topic first, then add files to it");if(net&&files.length)toast("Uploading…");
 const t=text.trim(),one=/^https?:\/\/\S+$/i.test(t),bs=files.length?await filesToBlocks(files):t?[one?{...newBlock(ytId(t)||/vimeo|drive\.google.*video/i.test(t)?"video":"file"),url:t}:{...newBlock("text"),text:t}]:[];if(!bs.length)return;
 if(rs.mode==="edit"){const d=R().draft;bs.forEach(b=>{const i=d.blocks.findIndex(x=>x.kind===b.kind&&!filled(x));i<0?d.blocks.push(b):d.blocks[i]={...b,h:d.blocks[i].h||b.h}});keep();resBody();return toast("Added to this work")}
 const lay=layoutFor(rs.topic).map(([k,h])=>newBlock(k,h));bs.forEach(b=>{const i=lay.findIndex(x=>x.kind===b.kind&&!filled(x));i<0?lay.unshift(b):lay[i]={...b,h:lay[i].h||b.h}});
 startWork(rs.topic,{title:files[0]?files[0].name.replace(/\.[^.]+$/,"").replace(/[_-]+/g," "):"",blocks:lay});
}
function topicForm(parent,id){
 const t=id?topicOf(id):{name:"",about:"",tpl:"general"},root=id?!t.parent:!parent;
 openDialog(`<h2>${id?"Edit topic":root?"Add a department":`Add inside ${esc(topicOf(parent).name)}`}</h2><label>Name<input name="name" value="${esc(t.name)}" autocomplete="off" dir="auto" autofocus></label><p class="err" hidden>Enter a name.</p>
 ${root?`<label>Usual sections<select name="tpl">${Object.entries(LAYOUTS).map(([k,[n]])=>`<option value="${k}"${k===t.tpl?" selected":""}>${n}</option>`).join("")}</select></label>`:""}<label>In simple words<textarea name="about" rows="3" dir="auto">${esc(t.about)}</textarea></label>${FOOT(id?"Save changes":"Add",id?"":'<button class="ghost again" data-more="1">Add and start another</button>')}`,d=>{
  const name=d.name.trim();if(!name){dlg.querySelector(".err").hidden=false;return false}if(!id&&parent){rs.shut[parent]=false;rs.shut["m"+parent]=false}
  mut(id?"topic.edit":"topic.add",{id:id||0,parent:parent||0,name,about:d.about.trim(),tpl:d.tpl||""},()=>{if(id){Object.assign(topicOf(id),{name,about:d.about.trim(),...(d.tpl&&d.tpl!==t.tpl?{tpl:d.tpl,layout:null}:{})});return}
   R().topics.push({id:uid(),name,parent:parent||0,also:[],about:d.about.trim(),tpl:d.tpl||"general",layout:null,gaps:[]});});
  if(topicForm.more){topicForm.more=false;setTimeout(()=>topicForm(parent))}
 });
 const m=dlg.querySelector("[data-more]");if(m)m.onclick=()=>{topicForm.more=true};dlg.querySelector("footer .solid").onclick=()=>{topicForm.more=false};
}
function alsoForm(id){
 const bad=under1(id),l=R().topics.filter(t=>!bad.has(t.id)&&t.id!==topicOf(id).parent),have=topicOf(id).also,nm=t=>pathOf(t.id).map(x=>x.name).join(" / ");
 if(!l.length)return toast("There is no other topic to use this in yet");
 openDialog(`<h2>Also use ${esc(topicOf(id).name)} in</h2><p>It stays one topic. Work added in one place shows in all of them.</p><div class="alist">${l.map(t=>`<label class="chk"><input type="checkbox" name="a${t.id}"${have.includes(t.id)?" checked":""}><span dir="auto">${esc(nm(t))}</span></label>`).join("")}</div>${FOOT("Save")}`,d=>{const also=l.filter(t=>d["a"+t.id]).map(t=>t.id);mut("topic.also",{id,also},()=>topicOf(id).also=also)});
}
function dropTopic(id){
 const t=topicOf(id),w=worksIn(id).length,c=R().topics.filter(x=>x.parent===id).length;
 if(!t.parent&&(w||c))return toast("Move or delete what is inside this department first");
 sure(`Delete ${esc(t.name)}?`,w||c?`${[w?plural(w,"work"):"",c?plural(c,"topic"):""].filter(Boolean).join(" and ")} inside will move up to ${esc(topicOf(t.parent).name)}.`:"There is nothing inside it.","Delete topic",()=>{
  mut("topic.drop",{id},()=>{const r=R();r.works.forEach(x=>{if(x.topic===id)x.topic=t.parent});if(r.draft?.topic===id)r.draft.topic=t.parent||r.draft.topic;r.topics.forEach(x=>{if(x.parent===id){x.parent=t.parent;x.also=x.also.filter(a=>a!==t.parent)}x.also=x.also.filter(a=>a!==id)});r.topics=r.topics.filter(x=>x.id!==id);if(r.draft&&!r.topics.some(x=>x.id===r.draft.topic))r.draft=null;rs.topic=t.parent},"Topic deleted");if(net)rs.topic=t.parent});
}
const same1=(a,b)=>JSON.stringify([a.title,a.by,a.blocks.filter(filled)])===JSON.stringify([b.title,b.by,b.blocks.filter(filled)]);
function publish(){
 const d=R().draft,e=m=>{const x=document.querySelector(".edit .err");x.textContent=m;x.hidden=false;x.scrollIntoView({block:"center"})};
 if(!d.title.trim())return e("Give this work a title.");if(!d.by.trim())return e("Add who wrote it.");if(!d.blocks.some(filled))return e("Fill at least one section.");
 const old=d.from&&workOf(d.from),w={...d,title:d.title.trim(),by:d.by.trim(),lang:d.lang.trim()||guessLang([d.title,...d.blocks.map(b=>b.text)].join(" ")),blocks:d.blocks.filter(filled).map(b=>({...b,url:safeUrl(b.url)}))};if(!old)rs.me=w.by;if(net)return sendWork(d,w);
 let lost=false;change(()=>{const r=R();r.draft=null;if(old){lost=old.status==="verified"&&!same1(old,w);Object.assign(old,w,{id:old.id,from:0,note:same1(old,w)?old.note:"",...(lost?{status:"published",teacher:"",when:""}:{status:old.status,teacher:old.teacher,when:old.when})});rs.work=old.id}else{const{start,...x}=w,s=startOf(start);r.works.push({...x,from:0});rs.work=w.id;if(s)s.work=w.id}rs.mode="read";if(d.start){rs.mode="browse";rs.tab="home"}});
 toast(lost?"Saved. A teacher has to verify it again.":old?"Changes saved":d.start?"Handed in":"Published",old?undefined:["Undo",undo]);
}
async function sendWork(d,w){
 const b=document.querySelector("[data-act=rPublish]");if(sendWork.on)return;sendWork.on=true;if(b)b.disabled=true;
 const r=await netDo("work.save",{...w,id:d.from||0,key:String(d.id),blocks:w.blocks});sendWork.on=false;if(b)b.disabled=false;
 if(r.error===409){const now1=workOf(d.from);if(now1)sure("Someone else changed this work","Your version is still here. Publishing it replaces theirs. The server keeps a copy of the replaced version.","Publish mine",()=>{d.rev=now1.rev;keep();publish()});return}
 if(r.error===404&&d.from){d.from=0;keep();toast("That work was deleted. Publish again to add yours as new work.");return}
 if(r.error)return;R().draft=null;keep();rs.work=r.id;rs.mode="read";if(d.start){rs.mode="browse";rs.tab="home"}drawResearch();toast(r.lost?"Saved. A teacher has to verify it again.":d.from?"Changes saved":d.start?"Handed in":"Published");
}
const teacher=fn=>{let n="";try{n=localStorage.getItem("wisdomAtlasTeacher")||""}catch(e){}ask({title:"Verify as",label:"Teacher name",ok:"Verify",value:n},v=>{try{localStorage.setItem("wisdomAtlasTeacher",v)}catch(e){}fn(v)})};
const gid=e=>+e.dataset.id;
Object.assign(ACT,{
 rTopic(e){rs.topic=gid(e);rs.mode="browse";rs.tab="lib";if(rs.topic&&!inScope()(rs.topic))rs.all=true;rs.q="";rs.f=noF();if(rs.topic&&e.closest(".tree,.crumbs,.sub,.lead,.mute")&&!e.closest(".tree"))rs.view="page";drawResearch()},
 rOpen(e){if(mapDrag.moved)return;rs.topic=gid(e);rs.view="page";drawResearch()},
 rFold(e){rs.shut[gid(e)]=!e.dataset.shut;drawResearch()},rMapFold(e){rs.shut["m"+gid(e)]=!e.dataset.shut;resBody();mapFit()},
 rView(e){rs.view=e.dataset.v;drawResearch()},rRole(e){Object.assign(rs,{gate:"",hello:"",role:e.dataset.v,tab:"",mode:"browse",all:false,topic:0,bd:undefined});drawResearch()},rFit:mapFit,rZoom:e=>mapZoom(+e.dataset.v),
 rClear(){rs.q="";rs.f=noF();drawResearch()},
 rWork(e){rs.work=gid(e);rs.mode="read";drawResearch()},rNew:e=>startWork(gid(e)),rResume(){rs.mode="edit";drawResearch()},rLeave(){const d=R().draft;rs.topic=d.topic;rs.mode="browse";if(R().starts.some(s=>s.mine&&(s.id===d.start||s.work&&s.work===d.from)))rs.tab="home";drawResearch();toast("Kept as unfinished work")},
 rDiscard(){const f=R().draft.from;sure("Discard this?",f?"The published version stays as it was.":"What you wrote here will be removed.","Discard",()=>{R().draft=null;keep();rs.mode=f?"read":"browse";drawResearch()})},
 rPublish:publish,rEdit(e){const w=workOf(gid(e));startWork(w.topic,{...structuredClone(w),id:uid(),from:w.id})},
 rLayout(){const d=R().draft,r=rootOf(d.topic);const layout=d.blocks.map(b=>[b.kind,b.h]);keep();mut("topic.layout",{id:r.id,layout},()=>topicOf(r.id).layout=layout).then(x=>!x.error&&toast(`New work in ${r.name} will start with these sections`))},
 rSub:e=>topicForm(gid(e)),rGap(e){const id=gid(e);ask({title:"What is still unanswered?",label:"Question",ok:"Add question"},v=>mut("gap.add",{id,text:v},()=>topicOf(id).gaps.push({id:uid(),text:v})))},
 uGapCall(e){const g=topicOf(gid(e)).gaps.find(g=>g.id===+e.dataset.g);callForm(0,{topic:gid(e),title:g.text})},rGapWork(e){const g=topicOf(gid(e)).gaps.find(g=>g.id===+e.dataset.g);startWork(gid(e),{title:g.text})},rGapDrop(e){const id=gid(e),g1=+e.dataset.g;mut("gap.drop",{id,gap:g1},()=>{const t=topicOf(id);t.gaps=t.gaps.filter(g=>g.id!==g1)},"Question removed")},
 rMenu(e){const id=gid(e);under(e,[["Edit topic",()=>topicForm(0,id)],...(topicOf(id).parent?[["Also use in another topic",()=>alsoForm(id)]]:[]),0,["Delete topic",()=>dropTopic(id),"bad"]])},
 rCite:e=>citeWork(workOf(gid(e))),
 rWorkMenu(e){const id=gid(e),w=workOf(id);under(e,[...(net&&w.own?[["Who can edit",()=>teamForm(id)]]:[]),...(canEdit(w)||staff()?[["Move to another topic",()=>{const l=R().topics,nm=t=>pathOf(t.id).map(x=>x.name).join(" / ");ask({title:"Move this work",label:"Topic",ok:"Move",value:nm(topicOf(workOf(id).topic)),list:l.map(nm)},v=>{const t=l.find(t=>nm(t)===v);t?mut("work.move",{id,topic:t.id},()=>workOf(id).topic=t.id):toast("Choose a topic from the list")})}]]:[]),["Print or save as PDF",()=>print()],...((net?w.own:canEdit(w))||staff()?[0,["Delete work",()=>{const r=mut("work.drop",{id},()=>R().works=R().works.filter(w=>w.id!==id),net?"":"Work deleted");if(net)r.then(x=>!x.error&&toast("Work deleted",["Undo",()=>netDo("work.back",{id})]))},"bad"]]:[])])},
 rVerify(e){const id=gid(e);if(net){mut("work.verify",{id,rev:workOf(id).rev},null,"Verified");return}teacher(n=>{change(()=>Object.assign(workOf(id),{status:"verified",teacher:n,when:isoToday(),note:""}));toast("Verified",["Undo",undo])})},
 rUnverify(e){const id=gid(e);mut("work.unverify",{id},()=>Object.assign(workOf(id),{status:"published",teacher:"",when:""}),"Verification removed")},
 rAsk(e){const id=gid(e);ask({title:"What should change?",label:"Note to the students",ok:"Send"},v=>mut("work.ask",{id,text:v},()=>Object.assign(workOf(id),{note:v})))},
 rPlay(e){const u=e.dataset.u;if(location.protocol==="file:")return void open(u,"_blank","noopener");e.outerHTML=`<iframe class="yt1" src="https://www.youtube-nocookie.com/embed/${ytId(u)}?autoplay=1" title="Video" allow="autoplay; encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`},
 rPapers(){change(()=>{db.research=sampleResearch()});Object.assign(rs,{topic:0,mode:"browse",tab:"home",role:"visitor"});drawResearch()}
});
const rEl=$("research");let rt=0;
rEl.addEventListener("input",e=>{
 const t=e.target;if(t.id==="rq"){rs.q=t.value;if(rs.mode!=="browse")rs.mode="browse";clearTimeout(rt);rt=setTimeout(resBody,R().works.length>500?120:0);return}
 if(t.dataset.rf){rs.f[t.dataset.rf]=t.value;rs.mode="browse";return resBody()}if(t.id==="rDeep"){rs.deep=t.checked;return resBody()}
 const d=R().draft;if(rs.mode!=="edit"||!d)return;if(t.dataset.d)d[t.dataset.d]=t.value;
 const b=d.blocks[t.closest("[data-i]")?.dataset.i];if(b){if(t.dataset.f)b[t.dataset.f]=t.value;else if(t.dataset.r)b.rows[t.dataset.r][t.dataset.c]=t.value}if(t.matches("textarea"))grow(t);keep();
});
rEl.addEventListener("click",e=>{
 const x=e.target.closest("[data-x]");if(!x)return;const d=R().draft,i=+x.closest("[data-i]")?.dataset.i,b=d.blocks[i],k=x.dataset.x,re=()=>{keep();const t=rEl.scrollTop;resBody();rEl.scrollTop=t};
 if(k==="add"){d.blocks.push(newBlock(x.dataset.k));re();const s=$("blocks").lastElementChild;s.scrollIntoView({block:"center"});s.querySelector("textarea,input:not(.bh input)")?.focus()}
 else if(k==="cut"){d.blocks.splice(i,1);re();if(filled(b))toast("Section removed",["Undo",()=>{if(R().draft===d){d.blocks.splice(i,0,b);re()}}])}
 else if(k==="up"||k==="down"){const j=i+(k==="up"?-1:1);[d.blocks[i],d.blocks[j]]=[d.blocks[j],d.blocks[i]];re()}
 else if(k==="row"){b.rows.push(b.rows[0].map(()=>""));re()}else if(k==="col"){b.rows.forEach(r=>r.push(""));re()}
 else if(k==="pic")pickImages(async f=>{b.items.push(...await photos(f));if(R().draft===d)re()});else if(k==="unpic"){b.items.splice(+x.dataset.k,1);re()}
 else if(k==="unfile"){b.file=null;re()}
 else if(k==="file"){const f=$("anyFile");f.accept=b.kind==="video"?"video/*":"";f.onchange=async()=>{const y=f.files[0];f.value="";if(!y)return;x.textContent="Adding…";const r=await putFile(y,p=>{x.textContent=`Adding ${p}%`});if(r)b.file=r;if(R().draft===d)re()};f.click()}
});
// Cells copied from a spreadsheet fill the table from where they are pasted.
rEl.addEventListener("paste",e=>{
 const c=e.target.closest("[data-r]"),t=e.clipboardData.getData("text/plain");if(!c||!/[\t\n]/.test(t.trim()))return;e.preventDefault();e.stopPropagation();const b=R().draft.blocks[c.closest("[data-i]").dataset.i],y=+c.dataset.r,x=+c.dataset.c;
 t.replace(/\r/g,"").replace(/\n$/,"").split("\n").forEach((l,j)=>{while(b.rows.length<=y+j)b.rows.push(b.rows[0].map(()=>""));l.split("\t").forEach((v,i)=>{while(b.rows[0].length<=x+i)b.rows.forEach(r=>r.push(""));b.rows[y+j][x+i]=v})});keep();resBody();
});
const mapDrag={on:false,moved:false};
rEl.addEventListener("pointerdown",e=>{if(e.target.closest("#rmap")&&!e.target.closest(".pill")&&e.isPrimary)Object.assign(mapDrag,{on:true,moved:false,x:e.clientX,y:e.clientY,ox:rs.mv.x,oy:rs.mv.y})});
addEventListener("pointermove",e=>{if(!mapDrag.on)return;const x=e.clientX-mapDrag.x,y=e.clientY-mapDrag.y;if(!mapDrag.moved&&Math.hypot(x,y)<5)return;mapDrag.moved=true;rs.mv.x=mapDrag.ox+x;rs.mv.y=mapDrag.oy+y;mapMove()});
addEventListener("pointerup",()=>{mapDrag.on=false;if(mapDrag.moved)setTimeout(()=>mapDrag.moved=false)});addEventListener("pointercancel",()=>{mapDrag.on=false;mapDrag.moved=false});
rEl.addEventListener("wheel",e=>{if(!e.target.closest("#rmap"))return;e.preventDefault();if(e.ctrlKey||e.metaKey)mapZoom(Math.exp(-Math.max(-60,Math.min(60,e.deltaY))*.006),e.clientX,e.clientY);else{rs.mv.x-=e.deltaX;rs.mv.y-=e.deltaY;mapMove()}},{passive:false});
