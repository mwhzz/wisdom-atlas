// Signing in, and the first steps after it. One question at a time, and a light climbs the mountain with every answer.
const inp1=(n,l,a="")=>`<label>${l}<input name="${n}" required ${a}></label>`,ID='autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="50"';
const passIn=(l,a,h="")=>`<label>${l}<span class="pw"><input name="password" type="password" required ${a}><button type="button" data-act="gEye" aria-pressed="false">Show</button></span>${h?`<small>${h}</small>`:""}</label>`;
const newPass=l=>passIn(l,'minlength="8" maxlength="200" autocomplete="new-password"',"At least 8 characters.");
const pickList=(n,l)=>`<div class="picks">${l.map(([v,i,b,s])=>`<button type="button" class="pick3" data-act="gPick" data-n="${n}" data-v="${v}">${i?`<i>${icon(i)}</i>`:""}<span><b${i?"":' dir="auto"'}>${b}</b>${s?`<small>${s}</small>`:""}</span></button>`).join("")}</div>`;
const deptPick=now1=>`<input type="hidden" name="dept" value="${now1||""}">${pickList("dept",kids(0).map(t=>[t.id,"",esc(t.name)]))}`;
const gBtn=(v,t)=>`<button type="button" class="ghost" data-act="nGate" data-v="${v}">${t}</button>`;
const wantLine=()=>{const c=net?.want&&callOf(net.want);return c?`<p>Then you can start <b dir="auto">${esc(c.title)}</b>.</p>`:net?.idea?"<p>Then you can send your idea.</p>":""};
const nameIn=v=>inp1("name","Your name",`autocomplete="name" maxlength="100" dir="auto" value="${esc(v||"")}"`),codeIn=l=>inp1("code",l,`autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(net?.code||"")}"`);
// Every screen is a list of steps: [key, question, what is under it]. Then the last button and the small links.
const GATES={
 login:()=>({steps:[["in","Welcome back",(net.say?`<p class="say">${esc(net.say)}</p>`:"")+inp1("username","Student ID or username",ID)+passIn("Password",'autocomplete="current-password"')]],ok:"Sign in",more:`<p>New here? ${gBtn("join","Make an account")}</p>${gBtn("reset","I forgot my password")}`}),
 join:()=>({steps:[["name","What is your name?",wantLine()+nameIn()],
  ...(net.code?[]:net.signup&&!net.byCode?[["dept","Which department are you in?",deptPick(rootOf(callOf(net.want)?.topic)?.id)+'<button type="button" class="ghost lk" data-act="gCode">I have a join code</button>']]:[["code","Enter your join code",'<p>Your teacher or admin gives it to you.</p>'+codeIn("Join code")]]),
  ["key","How will you sign in?",(net.code?`<input type="hidden" name="code" value="${esc(net.code)}">`:"")+inp1("username","Student ID or username",ID)+newPass("Password")]],ok:"Create account",more:`<p>Already have an account? ${gBtn("login","Sign in")}</p>`}),
 reset:()=>({steps:[["code","Choose a new password","<p>Ask your admin for a reset code. It works for one day.</p>"+codeIn("Reset code")+newPass("New password")]],ok:"Save and sign in",more:gBtn("login","Back to sign in")}),
 setup:()=>({steps:[["code","Set up Wisdom Atlas","<p>You will be the admin. The setup code is in the window where the server started, and in setup-code.txt inside its data folder.</p>"+codeIn("Setup code")],["name","What is your name?",nameIn()],["key","How will you sign in?",inp1("username","Username",ID)+newPass("Password")]],ok:"Create admin account",more:""}),
 // Without a server there is nothing to protect, so nobody is asked for a password.
 demo:()=>({steps:[["role","Who are you?",`<p>${R().example?"This is an example university, so there is no password.":"This copy keeps everything in this browser, so there is no password."}</p>`+pickList("role",[["student","cube","Student","Take a topic, hand in your work, get the reward."],["teacher","check","Teacher","Offer topics and check what students hand in."],["admin","table","Admin","See every department, every student and the money."]])]],ok:"",more:""}),
 hello:()=>HELLO[roleNow()]?.()||{steps:[],ok:"",more:""}
};
// What a new person sees once, right after the account is made. Every step can be skipped.
const hi=()=>{const n=net?net.me?.name:roleNow()==="student"?R().me?.name:"";return n?`Welcome, <span dir="auto">${esc(n)}</span>`:"Welcome"},firstOf=l=>["first",hi(),"<p>What do you want to do first?</p>"+pickList("first",l)],SKIP='<button type="button" class="ghost" data-act="gSkip">Not now</button>';
const HELLO={
 student:()=>({steps:[...(net?[]:[["name","What is your name?",nameIn(R().me?.name)]]),...(kids(0).length&&(!net||!myDept())?[["dept","Which department are you in?","<p>You see its topics and papers first. You can still open the others.</p>"+deptPick(net?0:myDept())]]:[]),
  firstOf([["home","cube","Choose a topic","Do the work and get the reward."],...(kids(0).length?[["idea","plus","Share an idea","Do it yourself, or leave it to someone else."]]:[]),["lib","post","Read finished papers","See what other students have done."]])],ok:"",more:SKIP}),
 teacher:()=>({steps:[firstOf([["offer","plus","Offer a topic","Write what to research and what the reward is."],["home","check","Check students' work","Verify it, or say what to change."],["lib","post","Look around the library","Everything students have finished."]])],ok:"",more:SKIP}),
 admin:()=>({steps:[["org","What is your university called?",inp1("org","Name of the university",`maxlength="120" autocomplete="organization" dir="auto" value="${esc(orgName())}"`)],
  ["deps","Which departments do you have?",`<label>One on each line<textarea name="deps" rows="6" dir="auto" required placeholder="Mechanical Engineering&#10;Medicine&#10;Business"></textarea></label><p>You can add more later.</p>`],
  ["door","How will students join?",pickList("door",[["self","hand","They make their own account","Good when only your campus can open this site."],["code","links","I give them a code","Good when anyone on the internet can open it."]])]],ok:"",more:SKIP})
};
let gs={};// The screen that is open: its kind, its step, and what is on it.
const gateKind=()=>net?net.down?"":net.setup?"setup":net.gate||(net.me&&rs.hello?"hello":"login"):rs.hello?"hello":"demo";
const gated=()=>net?net.down||net.setup||net.gate||net.me&&rs.hello||!net.me&&!net.open&&!net.data.calls.length:rs.hello||rs.gate;
const canLeave=()=>gateKind()!=="hello"&&(net?!net.setup&&(net.open||net.data.calls.length):true);
function gateHTML(){
 if(net?.down)return`<div class="zero"><h2>The server cannot be reached.</h2><p>Check your connection and try again.</p><div><button class="solid" data-act="nRetry">Try again</button></div></div>`;
 const k=gateKind(),g=GATES[k]();gs={k,at:0,n:g.steps.length,ok:g.ok};
 return`<div class="enter"><aside aria-hidden="true"><div><p dir="auto">${esc(orgName()||"Wisdom Atlas")}</p><strong><span>Pick a topic.</span> <span>Do the research.</span> <span>Get the reward.</span></strong></div><div class="peak"><canvas></canvas><i class="light"></i></div></aside>
 <form class="gate" data-gate="${k}" novalidate><header>${canLeave()?'<button type="button" class="ghost" data-act="nGate" data-v="">See the topics</button>':"<span></span>"}${langPick()}</header><div class="gmid">${g.steps.map(([s,h,x],i)=>`<section data-step="${s}"${i?" hidden":""}>${g.steps.length>1?`<small class="gn">Step ${i+1} of ${g.steps.length}</small>`:""}<h1 tabindex="-1">${h}</h1>${x}</section>`).join("")}<p class="err" role="alert" hidden></p><div class="gb"><button type="button" class="soft" data-act="gBack">Back</button><button class="solid"></button></div></div><footer>${g.more}</footer></form></div>`;
}
// Redrawn only when it is a different screen, so nothing typed is lost when news arrives from the server.
function drawGate(el){
 const key=[gateKind(),lang,net?.say,net?.code,net?.byCode,net?.signup,net?.want,roleNow()].join();if(!net?.down&&key===gs.key&&el.querySelector(".gate"))return;
 el.innerHTML=gateHTML();if(net?.down)return void(gs={});gs.key=key;gateStep(0);livePeak();
}
const gForm=()=>document.querySelector(".gate"),gErr=t=>{const e=gForm().querySelector(".err");e.textContent=t||"";e.hidden=!t};
const climb=t=>{const L=PEAK.left[0],p=t>=1?[PEAK.x,PEAK.y]:PEAK.sky(L+(PEAK.x-L)*t);return[p[0]/9,p[1]/6]};
function gateStep(i){
 const f=gForm(),l=[...f.querySelectorAll("[data-step]")],s=l[i],b=f.querySelector(".gb .solid"),last=i===l.length-1;gs.at=i;l.forEach((x,j)=>x.hidden=j!==i);gErr("");
 f.querySelector("[data-act=gBack]").hidden=!i||s.dataset.step==="first";b.textContent=last&&gs.ok?gs.ok:"Next";
 const h=s.querySelector("[type=hidden][name=dept]"),pick=s.querySelector(".picks");b.hidden=!!pick&&!h?.value;s.querySelectorAll(".pick3").forEach(x=>x.classList.toggle("on",!!h&&x.dataset.v===h.value));
 const d=document.querySelector(".light"),[x,y]=climb(gs.n<2?1:i/(gs.n-1));d.style.left=x+"%";d.style.top=y+"%";
 (s.querySelector("input:not([type=hidden]),textarea")||s.querySelector("h1")).focus({preventScroll:true});
}
const done1=tab=>{Object.assign(rs,{hello:"",gate:"",tab:tab||"",mode:"browse"});drawResearch();rEl.scrollTop=0};
// Keeps the answer of one step. Gives back a message when it cannot.
async function keepStep(k,d){
 const val=n=>String(d.get(n)||"").trim(),net1=async(op,x)=>{try{Object.assign(net,(({org,signup})=>({org,signup}))(await call("admin",{op,...x})));return""}catch(e){return e.message}};
 if(gs.k!=="hello")return"";if(k==="name"&&!net){change(()=>{R().me={...(R().me||{}),name:val("name")}});return""}
 if(k==="dept"){const dept=+val("dept"),r=await mut("me.dept",{dept},()=>{R().me={...(R().me||{name:""}),dept}});return r.error?r.say:""}
 if(k==="org")return net1("org",{name:val("org")});if(k==="deps")return(await addDeps(val("deps"))).say||"";if(k==="door")return net1("signup",{on:gs.door==="self"});return"";
}
async function gateNext(){
 const f=gForm(),s=f.querySelectorAll("[data-step]")[gs.at],k=s.dataset.step,b=f.querySelector(".gb .solid");if(gs.busy)return;
 for(const i of s.querySelectorAll("input,textarea")){if(i.type!=="password"&&i.type!=="hidden"&&i.value!==i.value.trim())i.value=i.value.trim();if(!i.reportValidity())return}
 gs.busy=b.disabled=true;gErr("");const mine=gs;
 try{
  const say=await keepStep(k,new FormData(f));if(say)return gErr(say);
  if(gs.at<gs.n-1){f.querySelectorAll("[data-step=first] h1").forEach(h=>h.innerHTML=hi());return gateStep(gs.at+1)}
  if(gs.k==="hello")return done1();
  const d=Object.fromEntries(new FormData(f));if(d.username)d.username=d.username.replace(/[০-৯]/g,c=>c.charCodeAt(0)-2534);
  const fresh=gs.k==="join"||gs.k==="setup",r=await call(gs.k,d);net.code="";net.byCode=false;await enter(r,fresh);
 }catch(x){
  // A wrong code is on an earlier step, so go back to it.
  const i=x.status===403&&f.isConnected?[...f.querySelectorAll("[data-step]")].findIndex(s=>s.dataset.step==="code"):-1;if(i>=0&&i<gs.at)gateStep(i);if(gForm())gErr(x.message);
 }finally{mine.busy=false;b.disabled=false}
}
$("research").addEventListener("submit",e=>{if(e.target.closest("[data-gate]")){e.preventDefault();gateNext()}});
Object.assign(ACT,{
 nGate(e){const v=e.dataset.v;if(net){net.gate=v;net.say="";net.byCode=false;if(!v)net.want=net.idea=0}else{rs.gate=v?"demo":"";rs.hello=""}drawResearch()},
 gBack(){gateStep(gs.at-1)},gSkip(){done1()},gCode(){const n=gForm().elements.name.value;net.byCode=true;drawResearch();gForm().elements.name.value=n;gateStep(1)},
 gEye(e){const i=e.parentElement.querySelector("input"),on=i.type==="password";i.type=on?"text":"password";e.textContent=on?"Hide":"Show";e.setAttribute("aria-pressed",on);i.focus()},
 gPick(e){
  const{n,v}=e.dataset;if(n==="dept"){gForm().elements.dept.value=v;return gateNext()}if(n==="door"){gs.door=v;return gateNext()}
  if(n==="role"){rs.gate="";const old=v==="student"&&R().me?.name;ACT.rRole({dataset:{v}});if(v==="admin"||old||!R().topics.length)return;rs.hello="1";return drawResearch()}
  done1(v==="lib"?"lib":"home");if(v==="idea")ideaForm();if(v==="offer")callForm()}
});
