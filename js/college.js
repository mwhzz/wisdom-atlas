// College: topics the university offers, who took them, and one dashboard for each kind of person.
// A call is a topic on offer. A start is one student or team working on it. Finished means a teacher verified the work.
const callOf=id=>R().calls.find(c=>c.id===id),startOf=id=>R().starts.find(s=>s.id===id);
const roleNow=()=>net?net.me?.role||"visitor":rs.role,orgName=()=>(net?net.org:db.research.org)||"";
const myDept=()=>{if(roleNow()==="admin"||roleNow()==="visitor")return 0;const d=net?net.me?.dept:db.research.me?.dept;return topicOf(d)&&!topicOf(d).parent?d:0};
// The library starts in the person's own department. Everything else is one press away.
const scope1=()=>rs.all?0:myDept(),roots=()=>{const d=scope1();return kids(0).filter(t=>!d||t.id===d)},inScope=()=>{const d=scope1(),s=d&&under1(d);return id=>!s||s.has(id)};
const mayJudge=id=>staff()&&(roleNow()==="admin"||!myDept()||under1(myDept()).has(id));
const taken1=c=>net?c.taken||0:R().starts.filter(s=>s.call===c.id).length,spare=c=>c.seats?Math.max(0,c.seats-taken1(c)):Infinity;
const pastDue=c=>!!c.due&&c.due<isoToday(),dayGap=d=>Math.round((Date.parse(d)-Date.parse(isoToday()))/864e5);
const dueSay=d=>{const n=dayGap(d);return n>1?`${n} days left`:n===1?"1 day left":n===0?"Last day":n===-1?"1 day late":`${-n} days late`};
const WORK_KIND={paper:["Research paper","post"],project:["Project","cube"],tutorial:["Project tutorial","play"]};
// Money, in whole taka. A project or tutorial gets its full cost back and a tenth more.
const EXTRA1=.1,taka=n=>"৳"+Math.round(n).toLocaleString("en-IN"),spent=s=>(s.costs||[]).reduce((a,x)=>a+x.n,0),backFor=(c,s)=>c.back?Math.round(Math.min(spent(s),c.cap||Infinity)*(1+EXTRA1)):0,owedTo=s=>{const c=callOf(s.call);return(c.amount||0)+backFor(c,s)},hasMoney=c=>!!(c.amount||c.back),hasPrize=c=>hasMoney(c)||!!c.reward;
const prizeParts=c=>[c.amount?`<span>${taka(c.amount)}</span>`:"",c.back?"<span>Full cost back + 10%</span>":"",c.reward?`<span dir="auto">${esc(c.reward)}</span>`:""].filter(Boolean),prize=c=>prizeParts(c).join(" + ");
const mayPay=c=>mayJudge(c.topic)&&(!hasMoney(c)||roleNow()==="admin");
const stateOf=s=>{const w=workOf(s.work),c=callOf(s.call);return w?w.status==="verified"?"done":w.note?"fix":"wait":c?.own&&!c.ok?c.say?"no":"idea":"write"};
const STATE1={idea:"Waiting for a yes",no:"Choose another topic",write:"Being written",wait:"Waiting for a teacher",fix:"Changes asked",done:"Verified"};
const lateNow=s=>{const c=callOf(s.call);return!!c&&pastDue(c)&&!workOf(s.work)};
const myStarts=()=>R().starts.filter(s=>s.mine&&callOf(s.call)),myStart=()=>myStarts().find(s=>stateOf(s)!=="done");
const stateTag=s=>{const k=stateOf(s),l=lateNow(s);return`<span class="badge ${k==="done"?"ok":l||k==="fix"||k==="no"?"warn":""}">${k==="done"?icon("check"):""}${l?"Late":STATE1[k]}</span>`};

// Tabs. Each person gets only what they need.
function uniTabs(){
 const lib=["lib","Library"],r=roleNow();
 return{visitor:[["home","Topics"],...(!net||net.open?[lib]:[])],student:[["home","My work"],["topics","Topics"],lib],teacher:[["home","To do"],["topics","Topics"],["students","Students"],lib],admin:[["home","Dashboard"],["topics","Topics"],["students","Students"],lib,...(net?[["people","People"]]:[])]}[r]||[lib];
}
const uniTab=()=>{const l=uniTabs().map(t=>t[0]);return l.includes(rs.tab)?rs.tab:!net&&!R().calls.length&&staff()?"lib":"home"};
function uniTop(){
 const now1=uniTab(),l=uniTabs(),u=net?.me;
 return`<div class="utop">${l.length>1?`<nav class="seg utabs" aria-label="Research">${l.map(([k,n])=>`<button data-act="uTab" data-v="${k}" class="${k===now1?"on":""}"${k===now1?' aria-current="page"':""}>${n}</button>`).join("")}</nav>`:"<span></span>"}
 ${u?`<button class="who1 acct" data-act="nMe" aria-haspopup="menu"><span><b dir="auto">${esc(u.name)}</b><small>${[ROLE[u.role],topicOf(u.dept)?.name].filter(Boolean).map(esc).join(", ")}</small></span>${icon("down")}</button>`:net||rs.role==="visitor"?`<button class="solid acct" data-act="nGate" data-v="login">Sign in</button>`:`<button class="who1 acct" data-act="nMe" aria-haspopup="menu"><span>${rs.role==="student"&&R().me?.name?`<b dir="auto">${esc(R().me.name)}</b><small>${[ROLE.student,topicOf(myDept())?.name].filter(Boolean).map(esc).join(", ")}</small>`:`<b>${ROLE[rs.role]}</b>${R().example?"<small>Example</small>":""}`}</span>${icon("down")}</button>`}</div>`;
}

// Each kind is known at a glance: a paper is a sheet, a project is a blueprint, a tutorial is a video with its steps.
const KIND_ART={project:'<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 14l42 24v46l-42 24-42-24V38zM18 38l42 24 42-24M60 62v46"/><path class="thin" d="M39 26l42 24v46M81 26L39 50v46M8 38v46M4 38h8M4 84h8"/></svg>',tutorial:'<svg class="art" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="21"/><path d="M18 14.500v15l12-7.500z"/></svg><span class="track" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>'};
// A topic looks like a ticket: the task on top, what it gives on the stub below.
const whyShut=c=>!c.open?"Closed":pastDue(c)?"Last date passed":!spare(c)?"Full":"";
function ticket(c){
 const [kn,ki]=WORK_KIND[c.kind],me=R().starts.find(s=>s.mine&&s.call===c.id),shut=whyShut(c),n=taken1(c),st=staff();
 return`<article class="tkt k-${c.kind}${shut&&!st?" shut":""}"><button class="tmain" data-act="uCall" data-id="${c.id}"><span class="tkind">${icon(ki)}<span>${kn}</span><i>·</i><span dir="auto">${esc(rootOf(c.topic)?.name||"")}</span></span><b dir="auto">${esc(c.title)}</b><span class="tabout" dir="auto">${esc(c.about)}</span>${KIND_ART[c.kind]||""}</button>
 <div class="stub"><dl>${hasPrize(c)?`<div class="rw"><dt>Reward</dt><dd>${prizeParts(c).map((x,i)=>i?`<small>+ ${x}</small>`:x).join("")}</dd></div>`:""}${c.due?`<div><dt>Last date</dt><dd>${when(c.due)}</dd></div>`:""}${c.seats?`<div><dt>Places</dt><dd>${spare(c)?`${spare(c)} left`:"Full"}</dd></div>`:""}</dl>
 <footer>${st?`<small>${n?`${n} registered`:"Nobody yet"}${shut&&shut!=="Full"?`, <span>${shut}</span>`:""}</small>${mayJudge(c.topic)?`<button class="ghost sq" data-act="uCallMenu" data-id="${c.id}" aria-label="Topic options" aria-haspopup="menu">${icon("more")}</button>`:""}`:me?'<span class="badge ok">Your topic</span>':shut?`<span class="badge">${shut}</span>`:`${c.due?`<small>${dueSay(c.due)}</small>`:"<small></small>"}<button class="solid" data-act="uReg" data-id="${c.id}">Register</button>`}</footer></div></article>`;
}
const offered=()=>R().calls.filter(c=>!c.own),canTake=c=>!whyShut(c);
const sortCalls=l=>[...l].sort((a,b)=>!canTake(a)-!canTake(b)||(a.due||"9").localeCompare(b.due||"9")||b.id-a.id);
// The list of topics with two small filters: department and kind.
function board(){
 const l=offered().filter(c=>staff()||canTake(c)||R().starts.some(s=>s.mine&&s.call===c.id)),d=rs.bd??myDept(),deps=kids(0).filter(t=>l.some(c=>rootOf(c.topic)?.id===t.id)),shown=sortCalls(l.filter(c=>(!d||rootOf(c.topic)?.id===d)&&(!rs.bk||c.kind===rs.bk)));
 const chip=(id,n)=>`<button data-act="uDep" data-id="${id}" class="chip1${d===id?" on":""}" aria-pressed="${d===id}"><span${id?' dir="auto"':""}>${n}</span></button>`;
 return`<div class="ubar">${deps.length>1||d?`<div class="chips2">${chip(0,"All departments")}${uniq([...(d&&topicOf(d)?[topicOf(d)]:[]),...deps]).map(t=>chip(t.id,esc(t.name))).join("")}</div>`:"<span></span>"}${uniq(l.map(c=>c.kind)).length>1?`<div class="seg">${[["","Everything"],...Object.entries(WORK_KIND).filter(([k])=>l.some(c=>c.kind===k)).map(([k,[n]])=>[k,n])].map(([k,n])=>`<button data-act="uKind" data-v="${k}" class="${(rs.bk||"")===k?"on":""}" aria-pressed="${(rs.bk||"")===k}">${n}</button>`).join("")}</div>`:""}</div>
 ${shown.length?`<div class="tkts">${shown.map(ticket).join("")}${mayIdea()?ideaCard():""}</div>`:`<div class="zero"><h2>${l.length?"No topic here right now.":"No topics are offered yet."}</h2><p>${staff()?"Offer one, and students can register for it.":l.length?"Look in all departments, or come back soon.":"Your teachers add them here. Come back soon."}</p>${l.length?'<div><button class="soft" data-act="uDep" data-id="0">All departments</button></div>':""}</div>${mayIdea()&&kids(0).length?`<div class="tkts">${ideaCard()}</div>`:""}`}`;
}
// Why the university pays for this: it looks for talented people. An admin turns this on, because it speaks for the university.
const careerOn=()=>!!(net?net.career:db.research.career);
const careerHTML=()=>careerOn()?`<section class="career"><div><h2>We are looking for people who want to go far.</h2><p>The university pays for these projects to find talented people and help them into advanced jobs, in large companies, here and abroad. If that is the work you want, this is for you.</p></div><ol><svg viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true"><path d="M125 107C250 104 290 88 375 78S540 58 625 45S790 22 875 9"/></svg><li><i></i><b>Do one topic well</b></li><li><i></i><b>A teacher verifies it</b></li><li><i></i><b>The university notices you</b></li><li><i></i><b>A good job, here or abroad</b></li></ol><small>Nobody can promise a job. Good work gives you a real chance.</small></section>`:"";
// The banner: a mountain drawn in fine lines, like an engraving in an old atlas. Its summit is the highest reward.
const PEAK=(()=>{
 const W=900,ROWS=54,hill=(x,y,cx,cy,w,h)=>h*Math.exp(-((x-cx)**2+((y-cy)*1.15)**2)/w),fold=(x,y,f,p)=>1-Math.abs(Math.sin(x*f+Math.sin(y*f*.7+p)*1.3+p));
 const up=(x,y)=>{const b=hill(x,y,.12,.4,.022,.62)+hill(x,y,.1,.42,.1,.46)+hill(x,y,-.36,.34,.018,.3)+hill(x,y,-.38,.46,.06,.3)+hill(x,y,.58,.3,.05,.4)+hill(x,y,.42,.72,.05,.2)+hill(x,y,-.72,.25,.06,.24);
  return b*(.66+.22*fold(x,y,9,.4)+.13*fold(x+y,y,19,1.7)+.06*fold(x-y,y,41,.9))+.012*fold(x,y,13,2)};
 const N=151,at=new Float32Array(ROWS*N*4);const best=(a,b)=>{let t=[0,1e3];for(let j=0;j<at.length;j+=4){const Y=at[j+1]-at[j+2];if(at[j]>a&&at[j]<b&&Y<t[1])t=[at[j],Y]}return t};let k=0;
 for(let r=0;r<ROWS;r++){const y=r/(ROWS-1),sc=.62+.5*y,base=250+330*y**1.35;
  for(let i=0;i<N;i++,k+=4){const x=i/62-1,h=up(x,y);at[k]=W/2+x*W*.62*sc;at[k+1]=base;at[k+2]=h*330*sc;at[k+3]=Math.max(0,1-h*4)*sc*(.3+.7*y)}}
 const top=best(0,W);return{at,N,ROWS,sky:x=>best(x-9,x+9),x:top[0],y:top[1],left:best(230,350),right:best(640,760)};
})();
// Three summits, three things worth knowing. Only the highest one is loud.
function summit(l){
 const c=[...l].sort((a,b)=>b.amount-a.amount)[0],p=l.filter(c=>c.back).sort((a,b)=>b.cap-a.cap)[0],
  spot=(k,[x,y],act,small,big)=>`<button class="top1 ${k}${livePeak.up?" up":""}" style="left:${(x/9).toFixed(2)}%;top:${(y/6).toFixed(2)}%" ${act}><span><small>${small}</small><b>${big}</b></span><i></i></button>`;
 return`<div class="peak"><canvas aria-hidden="true"></canvas>${c?.amount?spot("",[PEAK.x,PEAK.y],`data-act="uCall" data-id="${c.id}"`,"Highest reward",taka(c.amount)):""}${p?spot("low r",PEAK.right,`data-act="uCall" data-id="${p.id}"`,"For projects","Cost back + 10%"):""}${l.length>1?spot("low l",PEAK.left,'data-act="uDown"',"Open now",plural(l.length,"topic")):""}</div>`;
}
// The mountain rises once, then slow waves pass over the low ground. It rests while nobody can see it, and for good on a computer that cannot keep up.
function livePeak(){
 cancelAnimationFrame(livePeak.f);livePeak.eye?.disconnect();const cv=document.querySelector(".peak canvas");if(!cv)return;
 const g=cv.getContext("2d"),{at,N,ROWS}=PEAK,still=matchMedia("(prefers-reduced-motion:reduce)").matches;let seen=true,last=0,slow=0;
 let t0=0;const rise=t=>still||livePeak.up?1:!t0?0:1-(1-Math.min(1,Math.max(0,(t-t0)/1900)))**4;
 function paint(t){
  const d=Math.min(1.5,devicePixelRatio||1),w=cv.clientWidth,z=w/900*d,W=Math.round(w*d),H=Math.round(cv.clientHeight*d);if(!W)return;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
  g.setTransform(z,0,0,z,0,0);g.clearRect(0,0,900,600);const c=g.createLinearGradient(0,PEAK.y,0,590);[[0,"#fff6dc"],[.16,"#f2d493"],[.4,"#c79f5ec4"],[.7,"#5f9a7f66"],[1,"#2f7a5f00"]].forEach(x=>c.addColorStop(...x));
  g.strokeStyle=c;g.fillStyle="#000";g.lineWidth=innerWidth<760?1.3:1.05;g.lineJoin="round";const up=rise(t),s=still?0:t/1000;
  for(let r=0,k=0;r<ROWS;r++){g.beginPath();for(let i=0;i<N;i++,k+=4){const x=at[k],v=at[k+3],y=at[k+1]-at[k+2]*up-(v?v*(5.5*Math.sin(x*.016+r*.21-s*.85)+3*Math.sin(x*.031-r*.13+s*.6)):0);i?g.lineTo(x,y):g.moveTo(x,y)}g.globalCompositeOperation="destination-out";g.fill();g.globalCompositeOperation="source-over";g.stroke()}
  // Both sides fade out.
  const m=g.createLinearGradient(0,0,900,0);(innerWidth>900&&!cv.closest(".enter")?[.2,.5,.82,1]:[.06,.32,.74,.95]).forEach((x,i)=>m.addColorStop(x,i%3?"#000":"#0000"));g.globalCompositeOperation="destination-in";g.fillStyle=m;g.fillRect(0,0,900,600);g.globalCompositeOperation="source-over";
  if(up===1&&!livePeak.up||still)livePeak.up=true;if(up>.8)cv.parentElement.querySelectorAll(".top1,.light").forEach(x=>x.classList.add("up"));
 }
 const step=t=>{if(!cv.isConnected||!seen)return;if(t-last>30||rise(t)<1){if(last&&livePeak.up){slow=Math.max(0,slow+(t-last>44?1:-1));if(slow>20)return}last=t;paint(t)}livePeak.f=requestAnimationFrame(step)};
 paint(0);livePeak.eye=new ResizeObserver(()=>paint(t0?performance.now():0));livePeak.eye.observe(cv);if(still)return;
 const io=new IntersectionObserver(([e])=>{seen=e.isIntersecting;cancelAnimationFrame(livePeak.f);if(seen){last=0;t0||=performance.now();livePeak.f=requestAnimationFrame(step)}});io.observe(cv);const ro=livePeak.eye;livePeak.eye={disconnect(){ro.disconnect();io.disconnect()}};
}
const finished=()=>[...R().works].filter(w=>w.status==="verified").sort((a,b)=>(b.when||"").localeCompare(a.when||"")||b.id-a.id);

// The first page anyone sees, before signing in.
function landing(){
 const l=sortCalls(offered()).filter(canTake),f=finished(),back=l.some(c=>c.back),mp=Math.max(0,...l.filter(c=>c.kind==="paper").map(c=>c.amount));
 return`<div class="land"><header class="uhero"><div>${orgName()?`<p class="org" dir="auto">${esc(orgName())}</p>`:""}<h1><span>Pick a topic.</span> <span>Do the research.</span> <span>Get the reward.</span></h1><p class="lead">Your university offers the topics. Choose one, register, and write your paper or build your project here.</p><div class="hold"><button class="solid" data-act="uDown">See the topics</button><button class="soft" data-act="nGate" data-v="login">Sign in</button>${f.length?'<button class="soft" data-act="uTab" data-v="lib">See finished papers</button>':""}</div></div>
 ${summit(l)}</header>
 ${careerHTML()}
 <section id="uTopics"><h2>Open topics</h2>${board()}</section>
 ${mp||back?`<section class="pays"><h2>What you get</h2><div>${mp?`<div><b>Research paper</b><strong>Up to ${taka(mp)}</strong><p>Each topic shows its own reward. You get it when a teacher verifies your work.</p></div>`:""}${back?`<div class="dark1"><b>Project or project tutorial</b><strong>Full cost back + 10%</strong><p>Keep your receipts. If you spend ${taka(20000)}, you get ${taka(22000)}.</p></div>`:""}</div></section>`:""}
 <section class="how"><h2>How it works</h2><ol><li><b>Register for a topic</b><p>Alone or with teammates. One topic at a time.</p></li><li><b>Hand in your work</b><p>Write it here, or add your PDF, photos and video.</p></li><li><b>A teacher checks it</b><p>They verify it, or tell you what to change.</p></li><li><b>Get your reward</b><p>Your work goes into the library with your name.</p></li></ol></section>
 ${f.length?`<section><div class="sh"><h2>Finished by students</h2>${f.length>6?'<button class="soft" data-act="uTab" data-v="lib">See all</button>':""}</div><div class="wgrid">${f.slice(0,6).map(w=>workCard(w,true)).join("")}</div></section>`:""}</div>`;
}
// One topic, in full: what to do, every step from registering to the reward, and the money.
function openCall(id){rs.call=id;rs.mode="call";history.pushState({call:id},"");drawResearch();rEl.scrollTop=0}
addEventListener("popstate",e=>{if(e.state?.call&&callOf(e.state.call)){rs.call=e.state.call;rs.mode="call"}else if(rs.mode==="call")rs.mode="browse";else return;drawResearch()});
const nearWorks=(c,not)=>{const s=new Set([...under1(c.topic),...pathOf(c.topic).slice(1).flatMap(t=>[...under1(t.id)])]);return finished().filter(w=>w.id!==not&&s.has(w.topic)).slice(0,3)};
const NEEDS={paper:["Your question, and why it matters","How you did the research","Results in a table or pictures","What the results mean","Every source you used"],project:["Photos of the finished project","A short video of it working","A list of parts with prices","How you built it, step by step","A receipt for everything you bought"],tutorial:["Every step, in simple words","A photo or video for each step","A list of parts with prices","A receipt for everything you bought","Mistakes others should avoid"]};
function stepsOf(c){
 const build=c.kind!=="paper",due=c.due?when(c.due,"long"):"",L=[
  ["reg","Register",["Press Register. Do it alone, or add your teammates. The topic is then yours, and you see it on your page.","You can work on one topic at a time."]],
  build?["plan","Plan what you need",["List the parts and their prices before you buy anything.",c.back&&c.cap?`Up to ${taka(c.cap)} can be paid back, so plan inside that.`:"Ask your teacher if you are not sure about a part."]]:["plan","Read and plan",["Read the finished papers on this topic first. Then decide what you will measure or compare.","Ask your teacher if you are not sure where to start."]],
  ...(build&&c.back?[["buy","Buy the parts and keep every receipt",["Add each thing you buy on your page, with its price and a photo of the receipt.","The app adds everything up and shows how much you get back."]]]:[]),
  c.kind==="paper"?["do","Do the research and write it",["Write here in Bangla, English or any language. It is saved as you write, so you can stop and continue later.","If your paper is already written, add the PDF instead."]]:c.kind==="project"?["do","Build it and write down how",["Take photos while you build. Film it working at the end.","Write down what went wrong too. It helps the next students."]]:["do","Build it and record every step",["Take a photo or film each step as you do it.","Write it so that someone who has never built it can follow."]],
  ["hand","Hand it in",[due?`Press Hand in by ${due}.`:"Press Hand in when you are ready.","If something is missing, you can still change it afterwards."]],
  ["check","A teacher checks it",["The teacher verifies your work, or tells you what to change.","If changes are asked, fix them and hand it in again. You do not lose your place."]],
  ["pay",hasPrize(c)?"Get your reward":"Your work goes into the library",[c.back?"You get the full cost back and 10% more, together with any reward for this topic.":hasPrize(c)?"You get the reward for this topic once your work is verified.":"It stays there with your name, for everyone to read.",hasMoney(c)?"Your page shows when it is paid. Your university tells you how you will receive the money.":""]]];
 return L;
}
const stepNow=s=>{const k=stateOf(s),d=R().draft;return{wait:"check",done:"pay",fix:"do"}[k]||(d?.start===s.id?"do":"plan")};
// The money is fixed by the university: nothing to work out, only the most a student can get.
function moneyOf(c){
 const top=c.cap?Math.round(c.cap*(1+EXTRA1))+(c.amount||0):0,rows=[c.back?["Full cost back",c.cap?`Up to ${taka(c.cap)}`:"No limit"]:0,c.back?["10% extra",c.cap?`Up to ${taka(c.cap*EXTRA1)}`:"On everything you spend"]:0,c.back&&c.amount?["Reward for this topic",taka(c.amount)]:0,c.reward?["Also",`<span dir="auto">${esc(c.reward)}</span>`]:0].filter(Boolean);
 return`<small>${hasMoney(c)?"What you get":"Reward"}</small><strong>${c.back&&top?`Up to ${taka(top)}`:c.back&&!c.amount?"Full cost back + 10%":c.amount?taka(c.amount):c.reward?`<span dir="auto">${esc(c.reward)}</span>`:"Your name in the library"}</strong>${hasMoney(c)&&rows.length?`<dl>${rows.map(([t,v])=>`<div><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl>`:""}${hasMoney(c)?`<p>${c.back?"The university sets this. You get back what you really spend, so keep your receipts.":"The university sets this amount. You get it when your work is verified."}</p>`:""}`;
}
const PHASE={reg:0,plan:0,buy:1,do:1,hand:2,check:2,pay:2},PHASES=["Get ready","Do the work","Hand in and finish"];
// The bar with the button shows up once the button at the top is out of sight.
const barNow=()=>{const b=rEl.querySelector(".regbar"),a=rEl.querySelector(".chero .cact");if(b&&a)b.classList.toggle("on",a.getBoundingClientRect().bottom<rEl.getBoundingClientRect().top+8)};
rEl.addEventListener("scroll",barNow,{passive:true});
function callPage(c){
 const [kn,ki]=WORK_KIND[c.kind],me=R().starts.find(s=>s.mine&&s.call===c.id),st=staff(),shut=whyShut(c),now1=me&&stepNow(me),L=stepsOf(c),at=L.findIndex(x=>x[0]===now1),all1=me&&stateOf(me)==="done"&&(me.given||!hasPrize(c)),reads=nearWorks(c,me?.work),needs=lines1(c.needs||""),checks=lines1(c.checks||""),regs=st?R().starts.filter(s=>s.call===c.id):[];
 const act1=st?(mayJudge(c.topic)?`<button class="solid" data-act="uEdit" data-id="${c.id}">Edit</button><button class="soft" data-act="uCallMenu" data-id="${c.id}" aria-haspopup="menu">More</button>`:""):me?'<button class="solid" data-act="uTab" data-v="home">Go to my work</button>':shut?`<span class="badge">${shut}</span>`:`<button class="solid" data-act="uReg" data-id="${c.id}">Register</button>`;
 const faq=[["Can I work with others?","Yes. Add your teammates when you register, or later from your page. The reward is one amount for the whole team."],["What if I am late?","You can still hand your work in, but your teacher sees that it is late. Ask for more time before the last date."],["What if I cannot finish?","You can leave the topic from your page until you hand something in. Then someone else can take your place."],...(c.back?[["What if I lose a receipt?","Add the cost anyway. Your teacher sees that the receipt is missing, so talk to them about it."],["When can I no longer change my costs?","When a teacher has verified your work. Add everything before that."]]:[]),...(careerOn()?[["Will I get a job?","Nobody can promise that. The university uses these projects to find talented people, so work done well gives you a real chance."]]:[]),["Who can see my work?","Work you hand in goes into the library straight away. It is marked as not verified until a teacher checks it."]];
 requestAnimationFrame(barNow);
 const step1=([k,t,p],i)=>`<li class="${all1||me&&i<at?"did":me&&i===at?"now":""}"${me&&i===at&&!all1?' aria-current="step"':""}><span class="sn">${all1||me&&i<at?icon("check"):i+1}</span><div>${me&&i===at&&!all1?'<em>You are here</em>':""}<b>${t}</b>${p.filter(Boolean).map(x=>`<p>${x}</p>`).join("")}</div></li>`;
 const facts=[["Last date",c.due?`${when(c.due,"long")}<small>${dueSay(c.due)}</small>`:"No last date"],["Places",c.seats?spare(c)?`${spare(c)} left`:"Full":"No limit"],["Teacher",c.teacher?`<span dir="auto">${esc(c.teacher)}</span>`:""],["Idea from",c.from&&!c.own?`<span dir="auto">${esc(c.from)}</span>`:""],["Ask for help",c.help?`<span dir="auto">${esc(c.help)}</span>`:""]].filter(x=>x[1]);
 return`<article class="cpage"><nav class="crumbs" aria-label="Path"><button data-act="uBack">Topics</button><i>/</i><span dir="auto">${esc(pathOf(c.topic).map(t=>t.name).join(" / "))}</span></nav>
 <header class="chero k-${c.kind}">${(KIND_ART[c.kind]||"").replace(/<span class="track".*/,"")}<div class="ctop"><span class="tkind">${icon(ki)}<span>${kn}</span></span><h1 dir="auto">${esc(c.title)}</h1>${c.about?`<p class="lead" dir="auto">${esc(c.about)}</p>`:""}<dl class="cfact">${facts.map(([t,v])=>`<div><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl></div>
 <aside class="cpay">${moneyOf(c)}<div class="cact">${act1}</div>${!st&&!me&&!shut?"<small>You can leave the topic until you hand something in.</small>":""}</aside></header>
 ${regs.length?`<section class="cpane"><h2>Registered<small class="num">${regs.length}</small></h2><div class="gaps">${regs.map(s=>`<div><span dir="auto">${esc(s.names.join(", "))}</span>${stateTag(s)}</div>`).join("")}</div></section>`:""}
 <div class="duo${checks.length?"":" one"}"><section class="cpane"><h2>What to hand in</h2><ul class="need">${(needs.length?needs:NEEDS[c.kind]).map(x=>`<li>${icon("check")}<span${needs.length?' dir="auto"':""}>${needs.length?esc(x):x}</span></li>`).join("")}</ul></section>
 ${checks.length?`<section class="cpane look1"><h2>What the teacher looks for</h2><ul class="need">${checks.map(x=>`<li><i></i><span dir="auto">${esc(x)}</span></li>`).join("")}</ul></section>`:""}</div>
 <section class="csteps"><h2>Every step, from start to reward</h2><div>${PHASES.map((h,n)=>`<div><h3>${h}</h3><ol class="steps1">${L.map((x,i)=>PHASE[x[0]]===n?step1(x,i):"").join("")}</ol></div>`).join("")}</div></section>
 ${careerHTML()}
 <section class="cask"><h2>Questions students ask</h2><div class="faq">${faq.map(([q,a])=>`<details><summary>${q}${icon("down")}</summary><p>${a}</p></details>`).join("")}</div></section>
 ${reads.length?`<section><h2>Good to read first</h2><div class="wgrid">${reads.map(w=>workCard(w,false)).join("")}</div></section>`:""}
 ${!st&&(me||!shut)?`<div class="regbar"><div><b dir="auto">${esc(c.title)}</b><small>${prizeParts(c)[0]||"Your name in the library"}</small></div>${act1}</div>`:""}</article>`;
}
const topicsPage=()=>`<header class="th1"><h1>Topics</h1><div class="hold">${staff()?'<button class="solid" data-act="uOffer">Offer a topic</button>':""}</div></header>${board()}`;

// Student: the one topic they are working on, and the next thing to do.
function myCard(s){
 const c=callOf(s.call),k=stateOf(s),w=workOf(s.work),d=R().draft,mine1=d&&(d.start===s.id||w&&d.from===w.id),step1={idea:0,no:0,write:1,wait:2,fix:1,done:3}[k];
 const big={idea:["Write while you wait","uWrite"],write:[mine1?"Continue writing":"Start writing","uWrite"],fix:[mine1?"Continue writing":"Make the changes","uWrite"],wait:["Open your work","uOpen"],no:["Choose another topic","uLeave"]}[k];
 const say={idea:"Your idea is with your teachers. You can already start.",no:c.say,write:c.due?dueSay(c.due):"Hand it in when you are ready.",wait:"Handed in. A teacher will read it next.",fix:w?.note}[k];
 const facts=[["Reward",prize(c),2],["Last date",c.due?when(c.due,"long"):""],["Teacher",c.teacher,1],["Team",s.names.length>1?s.names.join(", "):"",1]].filter(x=>x[1]);
 return`<section class="mine1"><div class="mtop"><span class="tkind">${icon(WORK_KIND[c.kind][1])}<span>${WORK_KIND[c.kind][0]}</span></span>${stateTag(s)}<button class="ghost sq" data-act="uMine" data-id="${s.id}" aria-label="Options" aria-haspopup="menu">${icon("more")}</button></div>
 <h1 dir="auto">${esc(c.title)}</h1>${c.about?`<p class="lead" dir="auto">${esc(c.about)}</p>`:""}
 <ol class="prog" aria-label="Progress">${["Choose a topic","Hand in your work","A teacher checks it",hasPrize(c)?"Get your reward":"Finished"].map((t,i)=>`<li class="${i<step1||!i?"did":i===step1?"now":""}"${i===step1?' aria-current="step"':""}>${t}</li>`).join("")}</ol>
 <div class="mnext${k==="fix"||k==="no"||lateNow(s)?" warn":""}"><p>${k==="fix"||k==="no"?`<b dir="auto">${esc((k==="no"?c.teacher:w.teacher)||"")}</b>`:""}<span${k==="fix"||k==="no"?' dir="auto"':""}>${k==="fix"||k==="no"?esc(say):say}</span></p><div class="hold"><button class="solid" data-act="${big[1]}" data-id="${s.id}">${big[0]}</button>${(k==="write"||k==="idea")&&!mine1?`<button class="soft" data-act="uPdf" data-id="${s.id}">${icon("plus")}Hand in a PDF</button>`:""}</div></div>
 ${facts.length?`<dl class="fact1">${facts.map(([t,v,h])=>`<div><dt>${t}</dt><dd${h===1?' dir="auto"':""}>${h===2?v:esc(v)}</dd></div>`).join("")}</dl>`:""}<button class="soft allt" data-act="uSteps" data-id="${s.id}">See the details and every step</button>${c.back&&k!=="no"?costList(s,true):""}</section>`;
}
// What was bought, with receipts, and how much comes back.
function costList(s,edit){
 const c=callOf(s.call),l=s.costs||[],t=spent(s);return`<div class="costs"><div class="sh"><h2>What it cost</h2>${edit?`<button class="soft" data-act="uCost" data-id="${s.id}">${icon("plus")}Add a cost</button>`:""}</div>${l.length?`<ul>${l.map((x,i)=>`<li><span dir="auto">${esc(x.t)}</span>${x.file?`<a class="lnk" data-file="${fileTag(x.file)}" download="${esc(x.file.name)}">Receipt</a>`:edit?`<button class="lnk" data-act="uReceipt" data-id="${s.id}" data-i="${i}">Add receipt</button>`:'<small>No receipt</small>'}<b>${taka(x.n)}</b>${edit?`<button class="ghost sq" data-act="uCostDrop" data-id="${s.id}" data-i="${i}" aria-label="Remove this cost">${icon("close")}</button>`:""}</li>`).join("")}</ul><dl><div><dt>Spent</dt><dd>${taka(t)}</dd></div>${c.cap&&t>c.cap?`<div><dt>Paid back up to</dt><dd>${taka(c.cap)}</dd></div>`:""}<div class="sum"><dt>You get back, with 10% extra</dt><dd>${taka(backFor(c,s))}</dd></div></dl>`:`<p class="mute">Write down each thing you buy and add the receipt. You get the full cost back and 10% more.${c.cap?` <span>Up to ${taka(c.cap)} can be paid back.</span>`:""}</p>`}</div>`;
}
function costBox(w){const s=R().starts.find(s=>s.work===w.id&&(staff()||s.mine)),c=s&&callOf(s.call);return c?.back&&(s.costs||[]).length?`<div class="mine1 cbox">${costList(s,false)}</div>`:""}
const saveCosts=(id,l,msg)=>setStart(id,"start.costs",{costs:l},s=>s.costs=l,msg);
// Ideas given away: where each one is now.
const giftNew=c=>c.gift&&c.own&&!c.say;
function giftList(){
 const l=R().calls.filter(c=>c.gave).sort((a,b)=>b.id-a.id);return l.length?`<section><h2>Your ideas</h2><div class="gaps">${l.slice(0,12).map(c=>`<div><span><b dir="auto">${esc(c.title)}</b>${c.own?c.say?`<small>${c.teacher?`<span dir="auto">${esc(c.teacher)}</span>: `:""}<span dir="auto">${esc(c.say)}</span></small>`:"<small>Waiting for a teacher</small>":"<small>It is a topic now. Thank you.</small>"}</span>${c.own?`<button class="ghost" data-act="uGiftDrop" data-id="${c.id}">${c.say?"Remove":"Take back"}</button>`:`<button class="soft" data-act="uCall" data-id="${c.id}">Open</button>`}</div>`).join("")}</div></section>`:"";
}
function studentHome(){
 if(!myDept()&&kids(0).length>1&&!myStarts().length)return`<div class="ask1"><h1>Which department are you in?</h1><p class="lead">You will see its topics and papers first. You can still open the others.</p><div class="subs">${kids(0).map(t=>`<button class="sub" data-act="uDept" data-id="${t.id}"><b dir="auto">${esc(t.name)}</b></button>`).join("")}</div></div>`;
 const s=myStart(),done=myStarts().filter(s=>stateOf(s)==="done"),ds=under1(myDept()||0),l=sortCalls(offered().filter(c=>canTake(c)&&(!myDept()||ds.has(c.topic)))).slice(0,3);
 const read1=s?nearWorks(callOf(s.call),s.work):[];
 return`${s?myCard(s):`<header class="th1"><div><h1>${done.length?"Choose your next topic":"Choose your topic"}</h1><p class="lead">Register for one, and it becomes your work here.</p></div></header><section>${l.length?"":`<p class="mute">Your department has no open topic right now.</p>`}<div class="tkts">${l.map(ticket).join("")}${ideaCard()}</div><button class="soft allt" data-act="uTab" data-v="topics">See all topics</button></section>`}
 ${read1.length?`<section><h2>Good to read first</h2><div class="wgrid">${read1.map(w=>workCard(w,false)).join("")}</div></section>`:""}
 ${giftList()}
 ${done.length?`<section><h2>Finished</h2><div class="gaps">${done.map(s=>{const c=callOf(s.call);return`<div><span><b dir="auto">${esc(c.title)}</b><small>${hasPrize(c)?`<span>${hasMoney(c)?taka(s.given?s.paid:owedTo(s)):esc(c.reward)}</span>, <span>${s.given?"reward received":"reward on its way"}</span>`:"Verified"}</small></span><button class="soft" data-act="uOpen" data-id="${s.id}">Open</button></div>`}).join("")}</div></section>`:""}`;
}

// Teacher and admin
const startByWork=()=>new Map(R().starts.filter(s=>s.work).map(s=>[s.work,s]));
function toCheck(){const by=startByWork(),has1=w=>callOf(by.get(w.id)?.call)?.mine?1:0;return R().works.filter(w=>w.status!=="verified"&&!w.note&&!w.mine&&mayJudge(w.topic)).sort((a,b)=>has1(b)-has1(a)||a.id-b.id)}
const seenStarts=()=>R().starts.filter(s=>callOf(s.call)&&mayJudge(callOf(s.call).topic));
const row1=(b,small,btns)=>`<div><span><b dir="auto">${esc(b)}</b><small>${small}</small></span>${btns}</div>`;
const oweOf=()=>seenStarts().filter(s=>stateOf(s)==="done"&&!s.given&&hasPrize(callOf(s.call))&&mayPay(callOf(s.call)));
function oweList(){const l=oweOf();return l.length?`<section><div class="sh"><h2>Rewards to give<small class="num">${l.length}</small></h2></div><div class="gaps">${l.slice(0,12).map(s=>{const c=callOf(s.call);return`<div><span><b dir="auto">${esc(s.names.join(", "))}</b><small dir="auto">${esc(c.title)}</small></span>${hasMoney(c)?`<strong class="cash">${taka(owedTo(s))}</strong>`:""}${c.reward?`<small dir="auto">${esc(c.reward)}</small>`:""}<button class="ghost" data-act="uOpen" data-id="${s.id}">Open</button><button class="soft" data-act="uGiven" data-id="${s.id}">${hasMoney(c)?"Mark as paid":"Given"}</button></div>`}).join("")}</div></section>`:""}
// Ideas waiting for an answer: from students who want to do it themselves, and ideas for anyone.
function ideaList(){
 const l=[...seenStarts().filter(s=>stateOf(s)==="idea").map(s=>[callOf(s.call),s.names.join(", ")]),...R().calls.filter(c=>giftNew(c)&&mayJudge(c.topic)).map(c=>[c,c.from])].sort((a,b)=>a[0].id-b[0].id);
 return l.length?`<section><div class="sh"><h2>New ideas from students<small class="num">${l.length}</small></h2></div><div class="gaps ideas">${l.slice(0,20).map(([c,by])=>`<div><span><b dir="auto">${esc(c.title)}</b><small><span dir="auto">${esc(by)}</span>, <span>${c.gift?"anyone may do it":"wants to do it"}</span></small>${c.about?`<details><summary>Read the idea${icon("down")}</summary><p dir="auto">${esc(c.about)}</p></details>`:""}</span><button class="ghost" data-act="uNo" data-id="${c.id}">Say no</button><button class="soft" data-act="${c.gift?"uEdit":"uYes"}" data-id="${c.id}">${c.gift?"Make it a topic":"Agree"}</button></div>`).join("")}</div></section>`:"";
}
function teacherHome(){
 const l=toCheck(),by=startByWork(),ss=seenStarts(),late=ss.filter(lateNow),part=(h,n,rows,more="")=>n?`<section><div class="sh"><h2>${h}<small class="num">${n}</small></h2>${more}</div><div class="gaps">${rows}</div></section>`:"",names=s=>`<span dir="auto">${esc(s.names.join(", "))}</span>`;
 return`<header class="th1"><h1>${l.length?`${plural(l.length,"work")} to check`:"Nothing to check right now"}</h1><div class="hold"><button class="solid" data-act="uOffer">Offer a topic</button></div></header>
 ${l.length?`<div class="gaps first1">${l.slice(0,6).map(w=>{const c=callOf(by.get(w.id)?.call);return row1(w.title,`<span dir="auto">${esc(w.by)}</span>${c?.mine?', <span>your topic</span>':""}`,`<button class="solid" data-act="rWork" data-id="${w.id}">Read it</button>`)}).join("")}</div>${l.length>6?'<button class="soft allt" data-act="nCheck">See all</button>':""}`:""}
 ${ideaList()}
 ${part("Late",late.length,late.slice(0,5).map(s=>row1(callOf(s.call).title,`${names(s)}, <span>${dueSay(callOf(s.call).due)}</span>`,`<button class="soft" data-act="uDue" data-id="${s.call}">Give more time</button>`)).join(""),late.length>5?'<button class="soft" data-act="uTab" data-v="students">See all</button>':"")}
 ${oweList()}
 ${!offered().some(c=>mayJudge(c.topic))?'<div class="dropz"><b>Offer your first topic.</b><span>Write what to research, the reward and the last date. Students register for it themselves.</span></div>':""}`;
}
let uq="";
const deptPeople=()=>{const d=myDept();return R().people.filter(p=>p.role==="student"&&(!d||p.dept===d))};
function studentRows(){
 const w=words(uq),rank={fix:2,write:1,idea:1,wait:3,no:4,done:5},all1=seenStarts().filter(s=>w.every(x=>fold([...s.names,callOf(s.call).title].join(" ")).includes(x))).sort((a,b)=>lateNow(b)-lateNow(a)||rank[stateOf(a)]-rank[stateOf(b)]||(callOf(a.call).due||"9").localeCompare(callOf(b.call).due||"9"));
 const on=new Set(R().starts.filter(s=>stateOf(s)!=="done").flatMap(s=>s.people||[])),idle=deptPeople().filter(p=>!on.has(p.id)&&w.every(x=>fold([p.name,p.username,p.batch].join(" ")).includes(x)));
 return`${all1.length?`<div class="tw1"><table class="ppl stu"><thead><tr><th>Student</th><th>Topic</th><th>Last date</th><th>Now</th><th></th></tr></thead><tbody>${all1.slice(0,200).map(s=>{const c=callOf(s.call);return`<tr><td dir="auto"><b>${esc(s.names.join(", "))}</b></td><td dir="auto">${esc(c.title)}</td><td>${c.due?when(c.due):""}</td><td>${stateTag(s)}</td><td><button class="ghost sq" data-act="uStuMenu" data-id="${s.id}" aria-label="Options" aria-haspopup="menu">${icon("more")}</button></td></tr>`}).join("")}</tbody></table></div>`:w.length?"":'<div class="dropz"><b>Nobody has registered yet.</b><span>Students appear here when they take a topic.</span></div>'}
 ${idle.length?`<section><h2>Without a topic<small class="num">${idle.length}</small></h2><div class="gaps">${idle.slice(0,60).map(p=>row1(p.name,[p.username,p.batch].filter(Boolean).map(esc).join(", "),`<button class="soft" data-act="uGive" data-v="${esc(p.username)}">Give a topic</button>`)).join("")}</div></section>`:""}`;
}
const studentsPage=()=>`<header class="th1"><h1>Students</h1><div class="hold"><button class="soft" data-act="uSheet">Save for Excel</button></div></header><label class="big ufind">${icon("search")}<input id="uq" type="search" placeholder="Find a student or topic" aria-label="Find a student or topic" autocomplete="off" value="${esc(uq)}"></label><div id="uRows">${studentRows()}</div>`;
function adminHome(){
 const ss=R().starts.filter(s=>callOf(s.call)),works=R().works,deps=kids(0),of1=new Map(deps.map(d=>[d.id,under1(d.id)])),busy=ss.filter(s=>stateOf(s)!=="done"),wait=works.filter(w=>w.status!=="verified"&&!w.note),ver1=works.filter(w=>w.status==="verified"),late=ss.filter(lateNow);
 const P=R().people,todo=[["Add your departments",deps.length,"uDeps"],...(net?[["Invite teachers and students",P.length>1,"uPeople"]]:[]),["Offer the first topic",offered().length,"uOffer"]],left=todo.filter(t=>!t[1]);
 const kpi=(n,t,act,bad)=>`<button class="kpi${bad&&n?" warn":""}" data-act="${act}"><b>${n}</b><span>${t}</span></button>`;
 return`<header class="th1"><div>${orgName()?`<p class="org" dir="auto">${esc(orgName())}</p>`:""}<h1>Dashboard</h1></div><div class="hold"><button class="solid" data-act="uOffer"${deps.length?"":" disabled"}>Offer a topic</button><button class="ghost sq" data-act="uAdmin" aria-label="More" aria-haspopup="menu">${icon("more")}</button></div></header>
 ${left.length?`<section class="setup1"><h2>Get started</h2><ol>${todo.map(([t,ok,a])=>`<li class="${ok?"did":""}"><span>${ok?icon("check"):""}</span><b>${t}</b>${ok?"":`<button class="${left[0][0]===t?"solid":"soft"}" data-act="${a}">Do it</button>`}</li>`).join("")}</ol></section>`:""}
 ${deps.length&&!left.length||works.length?`<div class="kpis">${kpi(busy.length,"Working now","uStudents")}${kpi(wait.length,"Waiting for a teacher","nCheck")}${kpi(late.length,"Late","uStudents",1)}${kpi(ver1.length,"Verified","uVerified")}</div>${ss.some(s=>hasMoney(callOf(s.call)))?`<dl class="money"><div><dt>To pay now</dt><dd>${taka(oweOf().reduce((a,s)=>a+owedTo(s),0))}</dd></div><div><dt>Paid so far</dt><dd>${taka(ss.reduce((a,s)=>a+(s.given?s.paid:0),0))}</dd></div></dl>`:""}`:""}
 ${ideaList()}
 ${oweList()}
 ${deps.length?`<section><h2>Departments</h2><div class="tw1"><table class="ppl deps"><thead><tr><th>Department</th>${net?"<th>Teachers</th><th>Students</th>":""}<th>Open topics</th><th>Working</th><th>Waiting</th><th>Verified</th></tr></thead><tbody>${deps.map(d=>{const s=of1.get(d.id),n=l=>`<td class="n">${l.length||"·"}</td>`;return`<tr><td><button class="lnk" data-act="uDepOpen" data-id="${d.id}" dir="auto">${esc(d.name)}</button></td>${net?n(P.filter(p=>p.dept===d.id&&p.role!=="student"))+n(P.filter(p=>p.dept===d.id&&p.role==="student")):""}${n(offered().filter(c=>canTake(c)&&s.has(c.topic)))}${n(busy.filter(x=>s.has(callOf(x.call).topic)))}${n(wait.filter(w=>s.has(w.topic)))}${n(ver1.filter(w=>s.has(w.topic)))}</tr>`}).join("")}</tbody></table></div></section>`:""}`;
}
const UPAGE={home:()=>({visitor:landing,student:studentHome,teacher:teacherHome,admin:adminHome})[roleNow()](),topics:topicsPage,students:studentsPage,people:()=>peoplePage()};

// Forms. They stay open with a message when the server says no, so nothing has to be typed twice.
const holdForm=p=>{const b=dlg.querySelector("footer .solid");b.disabled=true;p.then(r=>{if(!r.error)return dlg.close();const e=dlg.querySelector(".err");e.textContent=r.say||"Something went wrong. Try again.";e.hidden=false;b.disabled=false});return false};
const errSay=t=>{const e=dlg.querySelector(".err");e.textContent=t;e.hidden=false;return false};
const topicOpts=sel=>{const d=roleNow()==="admin"?0:myDept();return R().topics.filter(t=>!d||under1(d).has(t.id)).map(t=>({id:t.id,n:pathOf(t.id).map(x=>x.name).join(" / ")})).sort((a,b)=>a.n.localeCompare(b.n)).map(t=>`<option value="${t.id}"${t.id===sel?" selected":""}>${esc(t.n)}</option>`).join("")};
const kindPick=k=>`<fieldset class="pick2"><legend>What should come out of it?</legend>${Object.entries(WORK_KIND).map(([v,[n,i]])=>`<label><input type="radio" name="kind" value="${v}"${v===k?" checked":""}><span>${icon(i)}${n}</span></label>`).join("")}</fieldset>`;
function callForm(id,o={}){
 if(!R().topics.length)return deptForm();const c=id?callOf(id):{title:"",about:"",kind:"paper",reward:"",amount:0,back:true,cap:0,due:"",seats:0,needs:"",checks:"",help:"",topic:myDept()||(rs.tab==="lib"&&rs.topic)||rs.bd||kids(0)[0].id,...o},gift=!!c.gift&&c.own;
 openDialog(`<h2>${gift?"Make it a topic":id?"Edit topic":"Offer a topic"}</h2>${gift?`<p>Idea from <b dir="auto">${esc(c.from)}</b>. Add the reward and the last date, and every student can register for it.</p>`:""}${kindPick(c.kind)}<label>Topic<input name="title" value="${esc(c.title)}" dir="auto" autocomplete="off" placeholder="A low-cost water filter for one family" autofocus></label><label>What should they find out or build?<textarea name="about" rows="3" dir="auto">${esc(c.about)}</textarea></label>
 <div class="two"><label>Reward in taka<input name="amount" type="number" min="0" step="1" inputmode="numeric" value="${c.amount||""}" placeholder="5000"></label><label>Also give<input name="reward" value="${esc(c.reward)}" dir="auto" autocomplete="off" list="urw" placeholder="Certificate"></label></div>${dlist("urw",uniq(offered().map(x=>x.reward).filter(Boolean)))}
 <div class="two cost1"><label class="chk"><input type="checkbox" name="back"${c.back?" checked":""}>Pay the full cost back, and 10% more</label><label>Highest cost, in taka<input name="cap" type="number" min="0" inputmode="numeric" value="${c.cap||""}" placeholder="No limit"></label></div>
 <div class="two"><label>Last date<input name="due" type="date" value="${esc(c.due)}"></label><label>Places<input name="seats" type="number" min="0" max="5000" value="${c.seats||""}" placeholder="No limit"></label></div><label>Department<select name="topic">${topicOpts(c.topic)}</select></label>
 <details${c.needs||c.checks||c.help?" open":""}><summary>More for the details page</summary><label>What to hand in, one on each line<textarea name="needs" rows="3" dir="auto" placeholder="Left empty, the usual list is shown">${esc(c.needs||"")}</textarea></label><label>What you look for when checking, one on each line<textarea name="checks" rows="3" dir="auto">${esc(c.checks||"")}</textarea></label><label>Where students can ask for help<input name="help" value="${esc(c.help||"")}" dir="auto" autocomplete="off" placeholder="Room 204, Sunday 2 to 4 pm"></label></details><p class="err" role="alert" hidden></p>${FOOT(id&&!gift?"Save changes":"Offer this topic")}`,d=>{
  const v={title:d.title.trim(),about:d.about.trim(),kind:d.kind,reward:d.reward.trim(),amount:Math.max(0,Math.round(+d.amount)||0),back:d.kind!=="paper"&&!!d.back,cap:Math.max(0,Math.round(+d.cap)||0),due:d.due||"",seats:Math.max(0,Math.round(+d.seats)||0),topic:+d.topic,needs:d.needs.trim(),checks:d.checks.trim(),help:d.help.trim()};if(!v.title)return errSay("Give the topic a name.");
  return holdForm(mut("call.save",{id:id||0,...v},()=>{id?Object.assign(callOf(id),v,gift?{own:false,open:true,ok:true,say:"",mine:true}:{}):R().calls.push({id:uid(),...v,open:true,own:false,ok:true,say:"",teacher:"",mine:true,at:isoToday()})},id&&!gift?"Changes saved":"Students can register for it now"))},"wide1");
 const show=()=>{const k=dlg.querySelector("[name=kind]:checked").value;dlg.querySelector(".cost1").hidden=k==="paper"};dlg.querySelectorAll("[name=kind]").forEach(r=>r.onchange=show);show();
}
function regForm(id){
 const c=callOf(id),now1=myStart();if(!c)return;if(now1)return openDialog(`<h2>One topic at a time</h2><p>You are working on <b dir="auto">${esc(callOf(now1.call).title)}</b>. Finish it first, or leave it to choose another.</p><footer><button type="button" class="soft" data-close>Close</button><button class="solid">Go to my work</button></footer>`,()=>{setTimeout(()=>ACT.uTab({dataset:{v:"home"}}))});
 openDialog(`<h2>Register for this topic</h2><p class="regt" dir="auto">${esc(c.title)}</p><dl class="fact1">${[["Reward",prize(c),2],["Last date",c.due?when(c.due,"long"):""],["Teacher",c.teacher,1]].filter(x=>x[1]).map(([t,v,h])=>`<div><dt>${t}</dt><dd${h===1?' dir="auto"':""}>${h===2?v:esc(v)}</dd></div>`).join("")}</dl>
 ${net?"":`<label>Your name<input name="me" value="${esc(db.research.me?.name||"")}" autocomplete="name" dir="auto" autofocus></label>`}<details><summary>I am working with others</summary><label>${net?"Their usernames, one on each line":"Their names, one on each line"}<textarea name="names" rows="3" ${net?'autocapitalize="none" spellcheck="false"':'dir="auto"'}></textarea></label></details><p class="err" role="alert" hidden></p>${FOOT("Start this topic")}`,d=>{
  const l=(d.names||"").split(net?/[\s,]+/:/[\n,]+/).map(x=>x.trim()).filter(Boolean),me1=(d.me||"").trim();if(!net&&!me1)return errSay("Enter your name.");
  return holdForm(mut("start.add",{id,names:l},()=>{const r=R();r.me={name:me1,dept:r.me?.dept||rootOf(c.topic)?.id||0};r.starts.push({id:uid(),call:id,paid:0,costs:[],names:[me1,...l],people:[],mine:true,work:0,at:isoToday(),given:false})},"This is your topic now").then(r=>{if(!r.error){rs.tab="home";rs.mode="browse";drawResearch()}return r}))});
}
// A student's own idea. It turns into a topic card beside the form while they type.
const IDEA={paper:["Find something out","Why do phone batteries die faster in winter?"],project:["Build something","A wheelchair that climbs one step"],tutorial:["Show how to make it","How to build a water sensor at home"]};
let ideaKept={};// What was typed stays when the window is closed, for the same person only.
function ideaForm(){
 const busy=!!myStart(),k={kind:"paper",who:"me",title:"",about:"",me:db.research.me?.name||"",...(ideaKept.by===net?.me?.id?ideaKept:{})},opts=topicOpts(+k.topic||myDept());
 openDialog(`<aside aria-hidden="true"><p>It will look like this</p><div class="iprev"></div><ol><li>You send it</li><li>A teacher answers</li><li class="mineto">It becomes your topic</li><li class="anyto">It becomes a topic for everyone</li></ol></aside><div class="iform"><header><h2>What is your idea?</h2><p>It does not have to be perfect. Two lines are enough.</p></header>
 <fieldset class="ikind"><legend>What should come out of it?</legend>${Object.entries(WORK_KIND).map(([v,[n,i]])=>`<label><input type="radio" name="kind" value="${v}"${v===k.kind?" checked":""}><span>${icon(i)}<b>${n}</b><small>${IDEA[v][0]}</small></span></label>`).join("")}</fieldset>
 <label class="ibig">Name your idea<input name="title" maxlength="200" dir="auto" autocomplete="off" autofocus value="${esc(k.title)}"></label>
 <label>What do you want to find out or build?<textarea name="about" rows="3" dir="auto" placeholder="Who has this problem, and how would you try to solve it?">${esc(k.about)}</textarea></label>
 ${busy?'<p class="inote">You already have a topic, so another student can do this one.</p>':`<fieldset class="ikind duo1"><legend>Who will do it?</legend>${[["me","I will do it"],["any","Someone else can do it"]].map(([v,b])=>`<label><input type="radio" name="who" value="${v}"${v===k.who?" checked":""}><span><b>${b}</b></span></label>`).join("")}</fieldset>`}
 <div class="${net?"":"two"}"><label>Department<select name="topic">${opts}</select></label>${net?"":`<label>Your name<input name="me" value="${esc(k.me)}" autocomplete="name" dir="auto"></label>`}</div>
 <p class="err" role="alert" hidden></p>${FOOT("Send to a teacher")}</div>`,d=>{
  const v={title:d.title.trim(),about:d.about.trim(),kind:d.kind,topic:+d.topic},me1=(d.me||"").trim(),gift=busy||d.who==="any";if(!v.title)return errSay("Give your idea a name.");if(!net&&!me1)return errSay("Enter your name.");
  return holdForm(mut(gift?"call.gift":"call.own",v,()=>{const r=R(),id=uid();r.me={name:me1,dept:r.me?.dept||rootOf(v.topic)?.id||0};r.calls.push({id,...v,reward:"",amount:0,back:false,cap:0,due:"",seats:gift?0:1,open:false,own:true,ok:false,say:"",teacher:"",at:isoToday(),...(gift?{gift:true,gave:true,from:me1}:{})});if(!gift)r.starts.push({id:uid(),call:id,paid:0,costs:[],names:[me1],people:[],mine:true,work:0,at:isoToday(),given:false})},gift?"Sent. A teacher will read it.":"Sent. You can already start.").then(r=>{if(!r.error){ideaKept={};rs.tab="home";rs.mode="browse";drawResearch()}return r}))},"idea");
 const f=dlg.querySelector("form"),show=()=>{
  const d=Object.fromEntries(new FormData(f)),[n,i]=WORK_KIND[d.kind],by=net?net.me?.name:d.me;ideaKept={...d,by:net?.me?.id};dlg.querySelector("aside ol").className=busy||d.who==="any"?"any":"";f.elements.title.placeholder=IDEA[d.kind][1];
  dlg.querySelector(".iprev").innerHTML=`<div class="tkt k-${d.kind}"><div class="tmain"><span class="tkind">${icon(i)}<span>${n}</span><i>·</i><span dir="auto">${esc(rootOf(+d.topic)?.name||"")}</span></span>${d.title.trim()?`<b dir="auto">${esc(d.title.trim())}</b>`:'<b class="wait1">Your idea</b>'}<span class="tabout" dir="auto">${esc(d.about.trim())}</span>${KIND_ART[d.kind]||""}</div><div class="stub"><dl><div><dt>Idea from</dt>${(by||"").trim()?`<dd dir="auto">${esc(by.trim())}</dd>`:"<dd>You</dd>"}</div></dl></div></div>`};
 f.addEventListener("input",show);show();
}
// Anyone may have an idea, so visitors find the way in here too. They get an account, or a name, first.
const mayIdea=()=>!staff();
const ideaCard=()=>`<button class="tkt inew" data-act="uIdea"><i>${icon("plus")}</i><span><b>Do you have an idea of your own?</b><small>Is something missing here? Tell us what you want to find out or build. You can do it yourself, or leave it to someone else.</small></span><em>Share your idea</em></button>`;
function askIdea(){if(net&&!net.me){net.idea=true;net.want=0;net.gate="join";net.say="";return drawResearch()}if(!net&&rs.role==="visitor"){rs.role="student";rs.me=db.research.me?.name}ideaForm()}
// Several departments at once. The usual sections are guessed from the name and can be changed later.
const TPL_WORDS=[["medicine",/medic|health|nurs|dent|pharm|clinic|public health|মেডি|চিকিৎ|স্বাস্থ্য|ফার্ম|নার্স/i],["microbiology",/micro|bio|genet|agri|মাইক্রো|জীব|কৃষি/i],["computing",/comput|software|data|cse|\bit\b|information tech|কম্পি|সফট/i],["engineering",/engineer|mechan|electr|civil|architect|textile|eee|robot|ইঞ্জি|প্রকৌ|মেকা|যন্ত্র|তড়িৎ/i],["business",/business|econom|account|financ|market|management|bba|ব্যবসা|অর্থ|হিসাব|মার্কে/i],["science",/physic|chemis|math|statist|environ|science|পদার্থ|রসায়ন|গণিত|বিজ্ঞান/i],["arts",/law|english|bangla|history|art|social|politic|journal|islam|philos|আইন|বাংলা|ইতিহাস|সমাজ|কলা/i]];
const guessTpl=n=>TPL_WORDS.find(x=>x[1].test(n))?.[0]||"general";
async function addDeps(text){
 const have=new Set(kids(0).map(t=>fold(t.name))),l=uniq(text.split("\n").map(x=>x.trim()).filter(Boolean)).filter(n=>!have.has(fold(n))).slice(0,60);if(!l.length)return{error:1,say:"Enter at least one new department."};
 if(!net){change(()=>l.forEach(name=>R().topics.push({id:uid(),name,parent:0,also:[],about:"",tpl:guessTpl(name),layout:null,gaps:[]})));toast(`${plural(l.length,"department")} added`,["Undo",undo]);return{}}
 let r={};for(const name of l){r=await netDo("topic.add",{name,parent:0,tpl:guessTpl(name)});if(r.error)return r}toast(`${plural(l.length,"department")} added`);return r;
}
function deptForm(){
 openDialog(`<h2>Add departments</h2><label>One on each line<textarea name="l" rows="6" dir="auto" placeholder="Mechanical Engineering&#10;Medicine&#10;Business" autofocus></textarea></label><p class="err" role="alert" hidden></p>${FOOT("Add")}`,d=>{
  return holdForm(addDeps(d.l))});
}
// A paper in a department that builds things still needs the sections of a paper.
const TUTORIAL=[["text","What you will build"],["table","Parts and prices"],["steps","Step by step"],["video","Video"],["links","Sources"]];
const startLay=c=>(c.kind==="tutorial"?TUTORIAL:c.kind==="paper"&&!rootOf(c.topic)?.layout&&/engineering|computing/.test(rootOf(c.topic)?.tpl)?LAYOUTS.science[1]:layoutFor(c.topic)).map(([k,h])=>newBlock(k,h));
function writeFor(s,o={}){
 const c=callOf(s.call),w=workOf(s.work),d=R().draft;if(d&&(d.start===s.id||w&&d.from===w.id)&&!o.blocks){rs.mode="edit";return drawResearch()}
 if(w)return startWork(w.topic,{...structuredClone(w),id:uid(),from:w.id});
 startWork(c.topic,{title:c.title,by:s.names.join(", "),start:s.id,blocks:startLay(c),...o});
}
// A finished PDF is often all a student has, so it can be handed in on its own.
async function pdfFor(s,files){if(net)toast("Uploading…");const bs=await filesToBlocks(files);if(!bs.length)return;const lay=startLay(callOf(s.call));bs.forEach(b=>{const i=lay.findIndex(x=>x.kind===b.kind&&!filled(x));i<0?lay.unshift(b):lay[i]={...b,h:lay[i].h||b.h}});writeFor(s,{blocks:[...lay.filter(filled),...lay.filter(b=>!filled(b))]})}
function saveSheet(){
 const cell=v=>{let s=String(v??"");if(/^[=@\t\r+-]/.test(s))s="'"+s;return/[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s},on=new Set(R().starts.filter(s=>stateOf(s)!=="done").flatMap(s=>s.people||[])),T=x=>lang==="bn"&&bangla(x)||x;
 const rows=[["Student","Department","Topic","Kind","Last date","Now","Handed in","Reward","Spent","To pay","Paid"].map(T),...seenStarts().map(s=>{const c=callOf(s.call),w=workOf(s.work);return[s.names.join(", "),rootOf(c.topic)?.name,c.title,T(WORK_KIND[c.kind][0]),c.due,T(lateNow(s)?"Late":STATE1[stateOf(s)]),w?.made||"",[c.amount||"",c.reward].filter(Boolean).join(" + "),spent(s)||"",stateOf(s)==="done"&&!s.given&&hasMoney(c)?owedTo(s):"",s.given?s.paid||T("Yes"):""]}),...deptPeople().filter(p=>!on.has(p.id)).map(p=>[p.name,topicOf(p.dept)?.name||"","","","",T("Without a topic"),"","","","",""])];
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+rows.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv"}));a.download=`students-${isoToday()}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
const setStart=(id,op,args,fn,msg)=>mut(op,{id,...args},()=>fn(startOf(id)),msg),dropStart=id=>{const r=R(),s=startOf(id),c=callOf(s.call);r.starts=r.starts.filter(x=>x.id!==id);if(c?.own)r.calls=r.calls.filter(x=>x!==c)};
const libOf=(o={})=>{Object.assign(rs,{tab:"lib",mode:"browse",q:"",topic:0,view:"page",f:noF()},o);drawResearch();rEl.scrollTop=0};
Object.assign(ACT,{
 uTab(e){Object.assign(rs,{tab:e.dataset.v,mode:"browse",q:"",f:noF()});if(e.dataset.v==="people"&&net)net.adm=null;if(e.dataset.v!=="lib")rs.all=false;else rs.topic=0;drawResearch();rEl.scrollTop=0},
 uDep(e){rs.bd=gid(e);resBody()},uKind(e){rs.bk=e.dataset.v;resBody()},uDown(){$("uTopics").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"})},
 uAll(e){rs.all=e.dataset.v==="1";rs.topic=0;rs.f.root="";drawResearch()},uFil(){rs.fo=!rs.fo;drawResearch()},
 uCall:e=>openCall(gid(e)),uSteps(e){openCall(startOf(gid(e)).call)},uBack(){Object.assign(rs,{mode:"browse",tab:roleNow()==="visitor"?"home":"topics"});drawResearch()},
 uReg(e){
  const id=gid(e);if(net&&!net.me){net.idea=false;net.want=id;net.gate="join";net.say="";return drawResearch()}if(!net&&rs.role==="visitor"){rs.role="student";rs.me=db.research.me?.name}regForm(id)},
 uOffer:()=>callForm(),uEdit:e=>callForm(gid(e)),uIdea:askIdea,uDeps:deptForm,uPeople:()=>ACT.uTab({dataset:{v:"people"}}),uStudents:()=>ACT.uTab({dataset:{v:"students"}}),uVerified(){libOf({f:{...noF(),status:"verified"}})},
 uDepOpen:e=>libOf({topic:gid(e)}),uDept(e){const dept=gid(e);mut("me.dept",{dept},()=>{R().me={...(R().me||{name:""}),dept}})},
 uAdmin:e=>under(e,[["Add departments",deptForm],["Name of the university",()=>ask({title:"Name of the university",label:"Name",ok:"Save",value:orgName()},v=>{net?adm({op:"org",name:v}).then(d=>{if(d){net.org=d.org;drawResearch()}}):change(()=>{R().org=v})})],[careerOn()?"Hide the job message":"Show the job message",()=>{const on=!careerOn();net?adm({op:"career",on}).then(d=>{if(d){net.career=d.career;toast(on?"Students now see the job message":"The job message is hidden")}}):change(()=>{R().career=on})}],["Save students for Excel",saveSheet]]),
 uCallMenu(e){const id=gid(e),c=callOf(id);under(e,[...(rs.mode==="call"?[]:[["Edit",()=>callForm(id)]]),...(net?[["Copy link",()=>copy(linkTo("topic",id))]]:[]),...(net?[["Give it to a student",()=>giveTo(id)]]:[]),[c.open?"Close registration":"Open registration",()=>mut("call.open",{id,open:!c.open},()=>{callOf(id).open=!c.open})],0,["Delete topic",()=>{const n=taken1(c);sure(`Delete ${esc(c.title)}?`,n?"Students who registered lose this topic. Work they handed in stays in the library.":"Nobody has registered for it.","Delete topic",()=>mut("call.drop",{id},()=>{const r=R();r.calls=r.calls.filter(x=>x.id!==id);r.starts=r.starts.filter(s=>s.call!==id)},"Topic deleted"))},"bad"]])},
 uWrite(e){writeFor(startOf(gid(e)))},uOpen(e){const w=startOf(gid(e)).work;if(!workOf(w))return toast("That work is not here any more");rs.work=w;rs.mode="read";drawResearch();rEl.scrollTop=0},
 uPdf(e){const s=startOf(gid(e)),f=$("anyFile");f.accept=".pdf,application/pdf";f.onchange=()=>{const l=[...f.files];f.value="";if(l.length)pdfFor(s,l)};f.click()},
 uLeave(e){const id=gid(e),s=startOf(id),say=callOf(s.call).own&&callOf(s.call).say;const go1=()=>setStart(id,"start.leave",{},()=>dropStart(id)).then(r=>{if(!r.error){if(R().draft?.start===id){R().draft=null;keep()}drawResearch()}});say?go1():sure("Leave this topic?","Someone else can take your place. What you wrote and did not hand in is removed.","Leave topic",go1)},
 uMine(e){const id=gid(e),s=startOf(id),w=workOf(s.work);under(e,[["Add a teammate",()=>ask({title:"Add a teammate",label:net?"Username":"Name",ok:"Add"},v=>setStart(id,"start.team",{names:[v]},s=>s.names.push(v),"Teammate added"))],...(w?[["Open your work",()=>ACT.uOpen(e)]]:[0,["Leave this topic",()=>ACT.uLeave({dataset:{id}}),"bad"]])])},
 uGiftDrop(e){const id=gid(e),go1=()=>mut("gift.drop",{id},()=>{const r=R();r.calls=r.calls.filter(c=>c.id!==id)},"Idea removed");callOf(id).say?go1():sure("Take this idea back?","Your teachers no longer see it.","Take back",go1)},
 uYes(e){const id=gid(e);mut("call.ok",{id,ok:true},()=>Object.assign(callOf(id),{ok:true,say:""}),"Agreed")},uNo(e){const id=gid(e);ask({title:"Why not this idea?",label:"Reason",ok:"Send"},v=>mut("call.ok",{id,ok:false,say:v},()=>Object.assign(callOf(id),{ok:false,say:v})))},
 uDue(e){const id=gid(e),c=callOf(id);openDialog(`<h2>Give more time</h2><p dir="auto">${esc(c.title)}</p><label>New last date<input name="due" type="date" min="${isoToday()}" autofocus></label><p class="err" role="alert" hidden></p>${FOOT("Save")}`,d=>{if(!d.due||d.due<isoToday())return errSay("Choose a date from today on.");return holdForm(mut("call.save",{...c,due:d.due},()=>{callOf(id).due=d.due},"New last date saved"))})},
 uCost(e){const id=gid(e);openDialog(`<h2>Add a cost</h2><label>What did you buy?<input name="t" dir="auto" autocomplete="off" autofocus></label><label>Price in taka<input name="n" type="number" min="1" step="1" inputmode="numeric"></label><label>Receipt<input name="f" type="file" accept="image/*,.pdf"></label><p class="err" role="alert" hidden></p>${FOOT("Add")}`,d=>{const n=Math.round(+d.n)||0,t=d.t.trim(),f=dlg.querySelector("[name=f]").files[0];if(!t)return errSay("Write what you bought.");if(n<1)return errSay("Enter the price.");
   return holdForm((async()=>{const file=f?await putFile(f):null;if(f&&!file)return{error:1,say:"The receipt could not be added. Try again."};return saveCosts(id,[...(startOf(id).costs||[]),{t,n,file}],"Cost added")})())})},
 uReceipt(e){const id=gid(e),i=+e.dataset.i,f=$("anyFile");f.accept="image/*,.pdf";f.onchange=async()=>{const x=f.files[0];f.value="";if(!x)return;const file=await putFile(x);if(file)saveCosts(id,startOf(id).costs.map((c,j)=>j===i?{...c,file}:c),"Receipt added")};f.click()},
 uCostDrop(e){const id=gid(e),was=startOf(id).costs;saveCosts(id,was.filter((c,i)=>i!==+e.dataset.i)).then(r=>!r.error&&toast("Cost removed",["Undo",()=>net?saveCosts(id,was):undo()]))},
 uGiven(e){const id=gid(e),total=owedTo(startOf(id));setStart(id,"start.given",{on:true},s=>{s.given=true;s.paid=total}).then(r=>!r.error&&toast("Marked as given",["Undo",()=>net?netDo("start.given",{id,on:false}):undo()]))},
 uStuMenu(e){const id=gid(e),s=startOf(id),c=callOf(s.call),w=workOf(s.work);under(e,[...(w?[["Open the work",()=>ACT.uOpen(e)]]:[]),...(stateOf(s)==="done"&&hasPrize(c)&&mayPay(c)?[[s.given?"Reward not given yet":"Reward given",()=>setStart(id,"start.given",{on:!s.given},x=>{x.paid=x.given?0:owedTo(x);x.given=!x.given})]]:[]),["Take off this topic",()=>sure(`Take ${esc(s.names.join(", "))} off this topic?`,w?"Their work stays in the library.":"The place becomes free again.","Take off",()=>setStart(id,"start.drop",{},()=>dropStart(id))),"bad"]])},
 uGive:e=>giveTo(0,e.dataset.v),uSheet:saveSheet
});
function giveTo(id,name=""){
 const l=sortCalls(offered().filter(c=>mayJudge(c.topic)&&spare(c)));if(!l.length)return toast("Offer a topic first");
 openDialog(`<h2>Give a topic</h2><label>Topic<select name="id">${l.map(c=>`<option value="${c.id}"${c.id===id?" selected":""}>${esc(c.title)}</option>`).join("")}</select></label><label>Usernames, one on each line<textarea name="names" rows="3" autocapitalize="none" spellcheck="false"${name?"":" autofocus"}>${esc(name)}</textarea></label><p class="err" role="alert" hidden></p>${FOOT("Give topic")}`,d=>holdForm(netDo("start.add",{id:+d.id,names:d.names.split(/[\s,]+/).filter(Boolean)}).then(r=>{if(!r.error)toast("Topic given");return r})));
}
rEl.addEventListener("input",e=>{if(e.target.id==="uq"){uq=e.target.value;$("uRows").innerHTML=studentRows()}});

