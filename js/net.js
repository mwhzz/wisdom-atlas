// The university server: signing in, sending changes and picking up everyone else's.
// A copy opened without a server, such as the one on GitHub Pages, keeps research in this browser and skips all of this.
let net=null;
const FROM_SERVER=2**50;// Files on the server have ids above this. Ids made in a browser stay far below it.
const signed=()=>net?!!net.me:rs.role!=="visitor",staff=()=>["teacher","admin"].includes(net?net.me?.role:rs.role),admin1=()=>net?.me?.role==="admin";
const asTeacher=w=>mayJudge(w.topic),canEdit=w=>net?w.mine:staff()||rs.role==="student"&&(R().starts.some(s=>s.mine&&s.work===w.id)||!!db.research.me?.name&&w.by.includes(db.research.me.name)),undoIt=()=>net?undefined:["Undo",undo];
class NetError extends Error{constructor(s,m){super(m);this.status=s}}
async function call(p,b){
 let r;try{r=await fetch("api/"+p,b===undefined?{cache:"no-store"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)})}catch(e){throw new NetError(0,"The server cannot be reached. Check your connection and try again.")}
 const d=await r.json().catch(()=>({}));if(!r.ok)throw new NetError(r.status,d.error||"Something went wrong. Try again.");return d;
}
// Unfinished work is kept on this device at once, and on the server a moment later, so it can be continued on another computer.
// {rev: the server copy it grew from, sent: the server has it, draft}
let kt=0,kd=false,pt=0;
function keep(){if(!net)return save();kd=true;clearTimeout(kt);kt=setTimeout(keepNow,200)}
const draftKey=()=>"draft:"+net.me.id,storeDraft=()=>kvSet(draftKey(),JSON.stringify({rev:net.drev||0,sent:!!net.dsent,draft:net.data.draft})).catch(()=>toast("This browser cannot keep your unfinished work. Publish it before you close the page."));
function keepNow(){if(!kd||!net?.me)return;kd=false;clearTimeout(kt);net.dsent=false;storeDraft();clearTimeout(pt);pt=setTimeout(pushDraft,1200)}
addEventListener("pagehide",keepNow);document.addEventListener("visibilitychange",()=>{if(document.hidden){keepNow();pushDraft()}});
async function pushDraft(){
 if(!net?.me||net.dsent!==false||pushDraft.on)return;pushDraft.on=true;clearTimeout(pt);const who=net.me.id,s=JSON.stringify(net.data.draft),same=()=>net.me?.id===who;
 try{const r=await call("draft",{rev:net.drev||0,draft:net.data.draft});if(!same())return;net.drev=r.rev;if(!kd&&JSON.stringify(net.data.draft)===s)net.dsent=true;storeDraft()}
 catch(e){if(!same())return;if(e.status===409)await pullDraft().catch(()=>{});else if(e.status===401)signedOut()}
 finally{pushDraft.on=false;if(net.me&&net.dsent===false){clearTimeout(pt);pt=setTimeout(pushDraft,5000)}}
}
// The newer copy wins. When both this device and another one changed it, the person chooses.
async function pullDraft(){
 const who=net.me?.id,d=await call("draft");if(net.me?.id!==who)return;const mine=net.dsent===false?net.data.draft:null;
 const use=()=>{net.data.draft=d.draft;net.drev=d.rev;net.dsent=true;kd=false;storeDraft();if(rs.mode==="edit"&&!d.draft)rs.mode="browse";drawResearch()},hold=()=>{net.drev=d.rev;storeDraft();pushDraft()};
 if(!mine||net.dsent!==false)return d.rev!==net.drev?use():undefined;if(d.rev===net.drev||!d.draft||JSON.stringify(d.draft)===JSON.stringify(mine))return hold();
 net.drev=d.rev;const name=x=>esc(x.title||"Untitled");openDialog(`<h2>You wrote on two devices</h2><p>Which one do you want to keep?</p><div class="gaps"><div><span><b dir="auto">${name(mine)}</b><small>This device</small></span><button type="button" class="solid" data-d="mine">Keep</button></div><div><span><b dir="auto">${name(d.draft)}</b><small>The other device</small></span><button type="button" class="soft" data-d="other">Keep</button></div></div><footer></footer>`,()=>{});
 dlg.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{dlg.close();b.dataset.d==="mine"?hold():use()});
}

function apply(c){
 if(!c||c.epoch===net.epoch&&c.ver<net.ver)return false;const d=net.data,moved=c.full||c.topics||c.uni||c.works.length||c.gone.length;
 if(c.topics){const f=d.draft,old=f&&c.topics.every(t=>t.id!==f.topic)&&d.topics.find(t=>t.id===f.topic);d.topics=c.topics;if(f&&!topicOf(f.topic))f.topic=topicOf(old?.parent)?.id||c.topics[0]?.id||0;if(rs.topic&&!topicOf(rs.topic))rs.topic=0}
 if(c.uni)Object.assign(d,c.uni);if(c.me&&net.me){if(["role","dept","batch"].some(k=>c.me[k]!==net.me[k]))c.moved=true;Object.assign(net.me,c.me)}
 const m=new Map(c.full?[]:d.works.map(w=>[w.id,w]));c.works.forEach(w=>m.set(w.id,w));c.gone.forEach(i=>m.delete(i));d.works=[...m.values()].sort((a,b)=>a.id-b.id);
 net.ver=c.ver;net.epoch=c.epoch;net.ready=true;if(net.me&&net.dsent!==false&&(c.draft||0)!==(net.drev||0)&&rs.mode!=="edit"&&!pushDraft.on)pullDraft().catch(()=>{});return!!(moved||c.moved);
}
function signedOut(){keepNow();const was=net.me;net.me=null;net.data=emptyResearch();net.ver=0;net.ready=false;net.gate="login";if(was)net.say="Your session ended. Sign in again. Unfinished work is still here.";redraw()}
const redraw=()=>{drawBars();drawResearch()};
async function netDo(op,args={}){
 try{const r=await call("do",{op,...args,since:net.ver,epoch:net.epoch});apply(r.changes);redraw();return r}
 catch(e){if(e.status===401)signedOut();else{toast(e.message);if(e.status===409||e.status===404)await sync(true)}return{error:e.status||-1,say:e.message}}
}
// One way to change research: at the server when there is one, otherwise here.
async function mut(op,args,fn,msg){if(!net){change(fn);if(msg)toast(msg,["Undo",undo]);return{}}const r=await netDo(op,args);if(!r.error&&msg)toast(msg);return r}
async function sync(force){
 if(!net?.me&&!net?.open||sync.on)return;sync.on=true;
 try{const first=!net.ready,before=JSON.stringify(workOf(rs.work));if(!apply(await call(`research?since=${net.ver}&epoch=${net.epoch||""}`)))return;
  drawBars();const a=document.activeElement,w=workOf(rs.work);
  // Never redraw under someone who is writing, and do not restart a video for a change elsewhere.
  if(first||force)drawResearch();else if(rs.mode==="edit"||dlg.open||!$("menu").hidden||mapDrag.on)return;else if(rs.mode==="read"&&w&&JSON.stringify(w)===before)return;else if(a?.closest?.("#research")&&a.matches("input,select"))resBody();else drawResearch();
 }catch(e){if(e.status===401)signedOut();else if(!net.ready){net.down=true;redraw()}}finally{sync.on=false}
}
setInterval(()=>{if(!document.hidden&&net?.ready)sync()},2e4);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&net?.ready)sync()});

async function enter(d){
 clearTimeout(pt);const want=net.want;Object.assign(net,{me:d.user,setup:d.setup,open:d.open,signup:d.signup,org:d.org||"",career:!!d.career,want:0,drev:0,dsent:undefined,maxFile:d.maxFile,down:false,gate:"",say:"",ready:false,ver:0,epoch:"",data:{...emptyResearch(),...d.board}});rs={...rs,tab:"",all:false,bd:undefined,topic:0,work:0,mode:"browse",q:"",f:noF(),me:d.user?.name};
 if(d.user){const s=await kvGet(draftKey()).catch(()=>null);if(s)try{const x=JSON.parse(s),old=x.blocks?{rev:0,sent:false,draft:x}:x;Object.assign(net,{drev:old.rev,dsent:old.sent});net.data.draft=old.draft}catch(e){}if(net.dsent!==false)net.dsent=true}
 if(d.user||d.open)await sync();if(d.user&&net.dsent===false)await pullDraft().catch(()=>{});redraw();if(net.idea&&d.user){net.idea=false;if(roleNow()==="student"&&!myStart())ideaForm()}else if(want&&d.user&&callOf(want)){if(roleNow()==="student")regForm(want);else openCall(want)}
}
async function netStart(){
 if(!document.querySelector('meta[name="atlas-server"]'))return;net={data:emptyResearch(),ver:0};document.body.dataset.net="1";
 try{await enter(await call("me"))}catch(e){net.down=true}readHash();
}
function readHash(){const m=/^#(join|reset|topic)=([\w-]+)$/.exec(location.hash);if(!net||!m)return;history.replaceState(null,"",location.pathname);if(m[1]==="topic"){if(callOf(+m[2])&&!net.setup){net.gate="";rs.call=+m[2];rs.mode="call"}else net.want=+m[2];return drawResearch()}net.gate=m[1];net.code=m[2];drawResearch()}
addEventListener("hashchange",readHash);

// Files go straight to the server, with progress for large ones.
const sendUp=(blob,name,type,step1)=>new Promise((ok,no)=>{const x=new XMLHttpRequest;x.open("PUT",`api/files?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`);x.upload.onprogress=e=>e.lengthComputable&&step1?.(Math.round(e.loaded/e.total*100));x.onload=()=>{let d={};try{d=JSON.parse(x.responseText)}catch(e){}x.status===200?ok(d):no(new NetError(x.status,d.error||"The upload did not finish. Try again."))};x.onerror=()=>no(new NetError(0,"The upload stopped. Check your connection and try again."));x.send(blob)});
const upErr=e=>{if(e.status===401)signedOut();else toast(e.message)};
async function netFile(f,step1){if(f.size>net.maxFile){toast(`${f.name} is over ${Math.round(net.maxFile/1048576)} MB. Upload it elsewhere and add the link.`);return null}try{const d=await sendUp(f,f.name,f.type,step1);return{id:d.id,name:d.name,type:d.type,size:d.size}}catch(e){upErr(e);return null}}
async function netPics(l){const out=[];for(const m of l)try{const b=await mediaGet(m.id),d=await sendUp(b,"photo.jpg",b.type||"image/jpeg");out.push({...m,id:d.id})}catch(e){upErr(e);break}return out}
// Copies research made in this browser, or the example, to the server.
async function bringIn(r){
 toast("Copying to the server…");const works=structuredClone(r.works);
 for(const w of works)for(const b of w.blocks){b.items=await netPics(b.items);if(b.file){const x=await mediaGet(b.file.id).catch(()=>null);b.file=x&&await netFile(new File([x],b.file.name,{type:b.file.type}))}}
 const n=works.length,ok=works.filter(w=>w.title.trim()&&w.by.trim()&&w.blocks.some(filled)),d=await netDo("import",{topics:r.topics,works:ok,calls:r.calls||[]});if(!d.error)toast(`${plural(ok.length,"work")} copied, not verified yet${n>ok.length?`. ${n-ok.length} had no title or writer and stayed here.`:""}`);
}

// Signing in
const inp1=(n,l,a="")=>`<label>${l}<input name="${n}" required ${a}></label>`,PW='type="password" minlength="8" autocomplete="new-password"',ID='autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3"';
const GATES={
 login:["Sign in",()=>inp1("username","Username",ID+" autofocus")+inp1("password","Password",'type="password" autocomplete="current-password"'),"Sign in",'<button type="button" class="ghost" data-act="nGate" data-v="join">Make an account</button><button type="button" class="ghost" data-act="nGate" data-v="reset">Forgot password</button>'],
 join:["Make your account",()=>`${net.want&&callOf(net.want)?`<p>Then you can start <b dir="auto">${esc(callOf(net.want).title)}</b>.</p>`:""}${net.signup&&!net.code?`<label>Department<select name="dept" required><option value="">Choose</option>${kids(0).map(t=>`<option value="${t.id}"${rootOf(callOf(net.want)?.topic)?.id===t.id?" selected":""}>${esc(t.name)}</option>`).join("")}</select></label>`:inp1("code","Join code from your teacher",`autocomplete="off" value="${esc(net.code||"")}"${net.code?"":" autofocus"}`)}`+inp1("name","Your name",'autocomplete="name"'+(net.code?" autofocus":""))+inp1("username","Username, such as your student ID",ID)+inp1("password","Password, at least 8 characters",PW),"Create account",'<button type="button" class="ghost" data-act="nGate" data-v="login">I already have an account</button>'],
 reset:["Choose a new password",()=>`<p>Ask your admin for a reset code. It works for one day.</p>`+inp1("code","Reset code",`autocomplete="off" value="${esc(net.code||"")}"`)+inp1("password","New password, at least 8 characters",PW),"Save and sign in",'<button type="button" class="ghost" data-act="nGate" data-v="login">Back to sign in</button>'],
 setup:["Set up this server",()=>`<p>You will be the admin. The setup code is in the window where the server started, and in setup-code.txt inside its data folder.</p>`+inp1("code","Setup code",'autocomplete="off" autofocus')+inp1("name","Your name",'autocomplete="name"')+inp1("username","Username",ID)+inp1("password","Password, at least 8 characters",PW),"Create admin account",""]
};
function gateHTML(){
 if(net.down)return`<div class="zero"><h2>The server cannot be reached.</h2><p>Check your connection and try again.</p><div><button class="solid" data-act="nRetry">Try again</button></div></div>`;
 const k=net.setup?"setup":net.gate||"login",[t,f,ok,more]=GATES[k];
 return`<form class="gate" data-gate="${k}"><h1>${t}</h1>${net.say?`<p class="say">${esc(net.say)}</p>`:""}${f()}<p class="err" role="alert" hidden></p><button class="solid">${ok}</button><footer>${more}${!net.setup&&(net.open||net.data.calls.length)?'<button type="button" class="ghost" data-act="nGate" data-v="">See the topics</button>':""}</footer></form>`;
}
const gated=()=>net&&(net.down||net.setup||net.gate||!net.me&&!net.open&&!net.data.calls.length);
$("research").addEventListener("submit",async e=>{
 const f=e.target.closest("[data-gate]");if(!f)return;e.preventDefault();const b=f.querySelector(".solid"),err=f.querySelector(".err");b.disabled=true;err.hidden=true;
 try{const d=await call(f.dataset.gate,Object.fromEntries(new FormData(f)));net.code="";await enter(d)}catch(x){err.textContent=x.message;err.hidden=false;b.disabled=false}
});
const ROLE={student:"Student",teacher:"Teacher",admin:"Admin"};
function startHTML(){return staff()?`<div class="zero"><h2>Start with a department.</h2><p>Open topics inside it as deep as you need. Students then add their work under each one.</p><div><button class="solid" data-act="uDeps">Add your departments</button>${admin1()?`${db.research.topics.length?'<button class="soft" data-act="nBring">Copy research from this browser</button>':""}<button class="soft" data-act="nExample">Add the drone example</button>`:""}</div></div>`:'<div class="zero"><h2>There are no topics yet.</h2><p>Your teachers add the departments and topics. Come back soon.</p></div>'}

// People and codes, for admins
let pq="";const deptOpts=d=>`<option value="0">No department</option>${kids(0).map(t=>`<option value="${t.id}"${t.id===d?" selected":""}>${esc(t.name)}</option>`).join("")}`;
async function adm(b){try{const d=await call("admin",b);net.adm=d;if(uniTab()==="people"&&rs.mode==="browse")resBody();return d}catch(e){if(e.status===401)signedOut();else toast(e.message);if(uniTab()==="people"&&net.adm)resBody();return null}}
const linkTo=(k,c)=>`${location.origin}${location.pathname}#${k}=${c}`;
async function copy(t){try{await navigator.clipboard.writeText(t)}catch(e){const a=document.createElement("textarea");a.value=t;(dlg.open?dlg:document.body).append(a);a.select();document.execCommand("copy");a.remove()}toast("Copied")}
const showCode=(k,t,c)=>{openDialog(`<h2>${t}</h2><p>${k==="join"?"Send this link, or read out the code.":"Give this only to them. It works once, for one day, and is not shown again."}</p><div class="code">${esc(c)}</div><footer><button type="button" class="soft" data-close>Done</button><button type="button" class="solid cl">Copy link</button></footer>`,()=>{});dlg.querySelector(".cl").onclick=()=>copy(linkTo(k,c))};
function peopleRows(){const w=words(pq),l=net.adm.users.filter(u=>{const h=fold([u.name,u.username,u.batch,u.role].join(" "));return w.every(x=>h.includes(x))});return l.slice(0,200).map(u=>`<tr class="${u.off?"off":""}"><td><b dir="auto">${esc(u.name)}</b><small>${esc(u.username)}</small></td><td>${esc(u.batch)}</td><td><select data-dept="${u.id}" aria-label="Department of ${esc(u.name)}">${deptOpts(u.dept)}</select></td><td>${u.id===net.me.id?ROLE[u.role]:`<select data-role="${u.id}" aria-label="Role of ${esc(u.name)}">${Object.entries(ROLE).map(([k,n])=>`<option value="${k}"${k===u.role?" selected":""}>${n}</option>`).join("")}</select>`}</td><td>${u.off?"Turned off":""}</td><td>${u.id===net.me.id?"":`<button class="ghost sq" data-act="nUser" data-id="${u.id}" aria-label="Options for ${esc(u.name)}" aria-haspopup="menu">${icon("more")}</button>`}</td></tr>`).join("")||'<tr><td colspan="6">Nobody matches.</td></tr>'}
function peoplePage(){
 const a=net.adm;if(!a){adm();return'<p class="mute">Loading…</p>'}
 return`<div class="read"><header class="th1"><h1>People and codes</h1><div class="hold"><button class="solid" data-act="nCode">New join code</button></div></header>
 <section><h2>Join codes</h2>${a.codes.length?`<div class="gaps">${a.codes.map(c=>`<div><span><b class="mono">${esc(c.code)}</b> <small>${[ROLE[c.kind],topicOf(c.dept)?.name,c.batch,c.uses>1?`${c.used} of ${c.uses} used`:"works once","until "+new Date(c.until).toLocaleDateString(LOC(),{day:"numeric",month:"short"})].filter(Boolean).map(esc).join(", ")}</small></span><button class="soft" data-act="nCopy" data-v="${esc(c.code)}">Copy link</button><button class="ghost sq" data-act="nCodeDrop" data-v="${esc(c.code)}" aria-label="Stop code ${esc(c.code)}">${icon("close")}</button></div>`).join("")}</div>`:'<p class="mute">Make one code for a whole batch. Teachers each get their own.</p>'}</section>
 <section><div class="sh"><h2>${a.users.length===1?"1 person":a.users.length+" people"}</h2><input id="pq" type="search" placeholder="Find a person" aria-label="Find a person" value="${esc(pq)}"></div><div class="tw1"><table class="ppl"><tbody>${peopleRows()}</tbody></table></div></section>
 <section class="allow1"><h2>Who may come in</h2><label class="chk"><input type="checkbox" id="nOpen"${a.open?" checked":""}>Anyone who can open this site may read without signing in</label><label class="chk"><input type="checkbox" id="nSelf"${a.signup?" checked":""}>Students may make their own account without a code</label></section></div>`;
}
$("research").addEventListener("input",e=>{if(e.target.id==="pq"){pq=e.target.value;$("rMain").querySelector(".ppl tbody").innerHTML=peopleRows()}});
$("research").addEventListener("change",e=>{const t=e.target;if(t.dataset.role)adm({op:"user.role",id:+t.dataset.role,role:t.value}).then(d=>d&&toast("Role changed"));if(t.dataset.dept)adm({op:"user.dept",id:+t.dataset.dept,dept:+t.value}).then(d=>d&&toast("Department changed"));if(t.id==="nSelf")adm({op:"signup",on:t.checked}).then(d=>{if(d)net.signup=d.signup});if(t.id==="nOpen")adm({op:"open",open:t.checked}).then(d=>{if(d)net.open=d.open})});
function codeForm(){
 openDialog(`<h2>New join code</h2><label>Who is it for<select name="kind"><option value="student">Students</option><option value="teacher">One teacher</option><option value="admin">One admin</option></select></label><label>Department<select name="dept">${deptOpts(0)}</select></label><div class="two"><label>Batch<input name="batch" placeholder="Batch 25" autocomplete="off"></label><label>How many students<input name="uses" type="number" min="1" max="2000" value="60"></label></div><label>Works for how many days<input name="days" type="number" min="1" max="180" value="14"></label>${FOOT("Make code")}`,d=>{adm({op:"code.new",...d}).then(r=>r?.code&&showCode("join","Join code",r.code))});
 dlg.querySelector("select").onchange=e=>dlg.querySelector(".two").hidden=e.target.value!=="student";
}
function passForm(){
 openDialog(`<h2>Change password</h2><label>Current password<input name="old" type="password" autocomplete="current-password" autofocus></label><label>New password, at least 8 characters<input name="password" ${PW}></label><p class="err" role="alert" hidden></p>${FOOT("Change password")}`,d=>{const e=dlg.querySelector(".err");call("password",d).then(()=>{dlg.close();toast("Password changed. Other devices were signed out.")},x=>{e.textContent=x.message;e.hidden=false});return false});
}
function teamForm(id){const w=workOf(id);openDialog(`<h2>Who can edit this</h2><p>Add your teammates by username. They can edit, but only you can change this list.</p><label>Usernames, one on each line<textarea name="names" rows="5" autocapitalize="none" spellcheck="false" autofocus>${esc((w.team||[]).join("\n"))}</textarea></label>${FOOT("Save")}`,d=>{netDo("work.team",{id,names:d.names.split(/[\s,]+/).filter(Boolean)}).then(r=>!r.error&&toast("Team saved"))})}
Object.assign(ACT,{
 nGate(e){net.gate=e.dataset.v;net.say="";drawResearch()},async nRetry(){try{await enter(await call("me"))}catch(e){toast(e.message)}},
 nMine(){libOf({f:{...noF(),mine:true}})},nCheck(){libOf({f:{...noF(),check:true}})},
 nPeople(){ACT.uTab({dataset:{v:"people"}})},nCode:codeForm,nCopy:e=>copy(linkTo("join",e.dataset.v)),nCodeDrop(e){const c=e.dataset.v;sure("Stop this code?","People who already joined keep their accounts.","Stop code",()=>adm({op:"code.drop",code:c}))},
 nUser(e){const u=net.adm.users.find(x=>x.id===+e.dataset.id);under(e,[["Reset password",()=>adm({op:"user.reset",id:u.id}).then(r=>r?.code&&showCode("reset","Reset code for "+esc(u.name),r.code))],0,u.off?["Turn account on",()=>adm({op:"user.off",id:u.id,off:false})]:["Turn account off",()=>sure(`Turn off ${esc(u.name)}?`,"They are signed out and cannot sign in. Their work stays.","Turn off",()=>adm({op:"user.off",id:u.id,off:true})),"bad"]])},
 nMe:e=>under(e,[["Everything you wrote",ACT.nMine],["Change password",passForm],0,["Sign out",async()=>{keepNow();await pushDraft();try{await enter(await call("logout",{}))}catch(x){toast(x.message)}}]]),
 nBring:()=>bringIn(db.research),nExample:()=>bringIn(sampleResearch())
});
