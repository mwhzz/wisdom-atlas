// Run with: node --test server/test.mjs
import{test,after}from"node:test";import assert from"node:assert/strict";import{spawn}from"node:child_process";import fs from"node:fs";import os from"node:os";import path from"node:path";import{fileURLToPath}from"node:url";
const DATA=fs.mkdtempSync(path.join(os.tmpdir(),"wisdom-test-")),PORT=20000+Math.floor(Math.random()*20000),U=`http://127.0.0.1:${PORT}`;let child;
const start=()=>new Promise((ok,no)=>{child=spawn(process.execPath,[path.join(path.dirname(fileURLToPath(import.meta.url)),"server.mjs")],{env:{...process.env,DATA,PORT,HOST:"127.0.0.1",MAX_FILE_MB:"1",USER_SPACE_MB:"2",TRUST_PROXY:"0"}});child.stdout.on("data",d=>/running/.test(d)&&ok());child.stderr.on("data",d=>process.stderr.write(d));child.on("exit",no)});
const halt=()=>new Promise(r=>{child.removeAllListeners("exit");child.on("exit",r);child.kill()});
after(async()=>{await halt();fs.rmSync(DATA,{recursive:true,force:true})});
class Person{
 async req(m,p,b,h={}){const r=await fetch(U+p,{method:m,headers:{...(this.c?{cookie:this.c}:{}),...(b!==undefined&&m==="POST"?{"content-type":"application/json"}:{}),...h},body:b===undefined?undefined:m==="POST"?JSON.stringify(b):b});const s=r.headers.get("set-cookie");if(s)this.c=s.split(";")[0];this.set=s;const t=await r.text();let d;try{d=JSON.parse(t)}catch(e){d=t}return{s:r.status,d,h:r.headers}}
 post(p,b,h){return this.req("POST","/api/"+p,b,h)}do(op,b={}){return this.post("do",{op,...b})}get(p,h){return this.req("GET",p,undefined,h)}
 async work(id){return(await this.get("/api/research")).d.works.find(w=>w.id===id)}
}
const admin=new Person,teacher=new Person,t2=new Person,ana=new Person,bo=new Person,guest=new Person,block=t=>({kind:"text",h:"Aim",text:t});let root,sub,work,code;
const W=(o={})=>({topic:sub,title:"Paper",by:"Ana",blocks:[block("one")],key:"k1",...o});
await start();

test("setup needs the code and works once",async()=>{
 assert.equal((await guest.get("/api/me")).d.setup,true);assert.equal((await guest.post("setup",{code:"AAAA",name:"x",username:"xxx",password:"password1"})).s,403);
 const c=fs.readFileSync(path.join(DATA,"setup-code.txt"),"utf8");assert.equal((await admin.post("setup",{code:c.toLowerCase(),name:"Head",username:"head",password:"password1"})).d.user.role,"admin");
 assert.match(admin.set,/HttpOnly; SameSite=Lax/);assert.equal(fs.existsSync(path.join(DATA,"setup-code.txt")),false);assert.equal((await guest.post("setup",{code:c,name:"x",username:"xxx",password:"password1"})).s,409)});
test("codes decide the role",async()=>{
 const mk=async(kind,uses)=>(await admin.post("admin",{op:"code.new",kind,uses,batch:"Batch 25"})).d.code,join=(p,code,username,extra={})=>p.post("join",{code,username,name:username.toUpperCase(),password:"password1",...extra});
 code=await mk("student",2);assert.equal((await join(ana,code,"ana",{role:"admin"})).d.user.role,"student");assert.equal((await join(bo,code,"ana")).s,409);assert.equal((await join(bo,code,"bob",{password:"short"})).s,400);assert.equal((await join(bo,code,"bob")).d.user.batch,"Batch 25");
 assert.equal((await join(new Person,code,"cy")).s,403,"a full code stops working");
 const t=await mk("teacher",50);assert.equal((await join(teacher,t,"tea")).d.user.role,"teacher");assert.equal((await join(new Person,t,"cy")).s,403,"a teacher code works once");await join(t2,await mk("teacher"),"tea2")});
test("reading needs an account until the admin opens it",async()=>{
 assert.equal((await guest.get("/api/research")).s,401);assert.equal((await ana.post("admin",{op:"open",open:true})).s,403);await admin.post("admin",{op:"open",open:true});assert.equal((await guest.get("/api/research")).s,200);assert.equal((await guest.do("gap.add",{id:1,text:"x"})).s,401);await admin.post("admin",{op:"open",open:false})});
test("only teachers shape topics",async()=>{
 assert.equal((await ana.do("topic.add",{name:"No"})).s,403);root=(await teacher.do("topic.add",{name:"Engineering",tpl:"engineering"})).d.id;sub=(await teacher.do("topic.add",{name:"Drone",parent:root})).d.id;
 assert.equal((await teacher.do("topic.also",{id:root,also:[sub]})).s,400);assert.equal((await teacher.do("topic.drop",{id:root})).s,400)});
test("publishing and verifying",async()=>{
 work=(await ana.do("work.save",W({status:"verified",teacher:"Fake"}))).d.id;let w=await ana.work(work);assert.equal(w.status,"published");assert.equal(w.teacher,"");
 assert.equal((await ana.do("work.save",W())).d.id,work,"sending twice makes one work");
 assert.equal((await ana.do("work.verify",{id:work,rev:1})).s,403);assert.equal((await bo.do("work.save",W({id:work,rev:1}))).s,403);assert.equal((await bo.do("work.drop",{id:work})).s,403);
 await teacher.do("work.ask",{id:work,text:"Add numbers"});assert.equal((await ana.work(work)).note,"Add numbers");assert.equal((await bo.work(work)).note,"","others do not see the note");
 await teacher.do("work.verify",{id:work,rev:1});w=await bo.work(work);assert.equal(w.status,"verified");assert.equal(w.teacher,"TEA");
 assert.equal((await ana.do("work.save",W({id:work,rev:1}))).d.lost,false);assert.equal((await ana.work(work)).status,"verified","an unchanged save keeps it");
 assert.equal((await ana.do("work.save",W({id:work,rev:2,blocks:[block("two")]}))).d.lost,true);assert.equal((await ana.work(work)).status,"published");
 assert.equal((await teacher.do("work.verify",{id:work,rev:2})).s,409,"a teacher cannot verify text they have not seen");assert.equal((await ana.do("work.save",W({id:work,rev:1}))).s,409)});
test("teams and own work",async()=>{
 assert.equal((await ana.do("work.team",{id:work,names:["nobody"]})).s,400);await ana.do("work.team",{id:work,names:["bob"]});assert.equal((await bo.work(work)).mine,true);assert.equal((await bo.do("work.save",W({id:work,rev:3,blocks:[block("three")]}))).s,200);assert.equal((await bo.do("work.team",{id:work,names:[]})).s,403);
 const id=(await teacher.do("work.save",W())).d.id;assert.equal((await teacher.do("work.verify",{id,rev:1})).s,403);assert.equal((await t2.do("work.verify",{id,rev:1})).s,200)});
test("files",async()=>{
 const up=(p,b,type,name="a.pdf")=>p.req("PUT",`/api/files?name=${encodeURIComponent(name)}&type=${type}`,b);assert.equal((await up(guest,"x","text/html")).s,401);
 const f=(await up(ana,"0123456789","application/pdf","প্রতিবেদন.pdf")).d;assert.equal(f.size,10);assert.equal((await guest.get("/api/files/"+f.id)).s,401);const r=await bo.get("/api/files/"+f.id,{range:"bytes=2-4"});assert.equal(r.s,206);assert.equal(String(r.d),"234");
 const h=(await up(ana,"<script>1</script>","text/html","x.html")).d,g=await bo.get("/api/files/"+h.id);assert.equal(g.h.get("content-type"),"application/octet-stream");assert.match(g.h.get("content-disposition"),/^attachment/);
 assert.equal((await up(ana,Buffer.alloc(1.1*1048576),"video/mp4")).s,413);await up(ana,Buffer.alloc(1e6),"video/mp4");assert.equal((await up(ana,Buffer.alloc(1e6),"video/mp4")).s,200);assert.equal((await up(ana,Buffer.alloc(1e6),"video/mp4")).s,413,"space per person");
 await ana.do("work.save",W({id:work,rev:4,blocks:[{kind:"file",file:{id:f.id,name:"spoof",type:"text/html"},url:"javascript:alert(1)"},{kind:"file",file:{id:5}},{kind:"evil"}]}));const b=(await ana.work(work)).blocks;assert.equal(b.length,2);assert.equal(b[0].file.name,"প্রতিবেদন.pdf");assert.equal(b[0].url,"");assert.equal(b[1].file,null)});
test("changes since last time",async()=>{
 const a=(await bo.get("/api/research")).d,since=()=>bo.get(`/api/research?since=${a.ver}&epoch=${a.epoch}`);let d=(await since()).d;assert.equal(d.works.length,0);assert.equal(d.topics,undefined);await ana.do("work.drop",{id:work});d=(await since()).d;assert.deepEqual(d.gone,[work]);await ana.do("work.back",{id:work});d=(await since()).d;assert.equal(d.works[0].id,work)});
test("deleting a topic keeps its work",async()=>{await teacher.do("topic.drop",{id:sub});assert.equal((await ana.work(work)).topic,root)});
test("other sites and odd requests are refused",async()=>{
 assert.equal((await ana.do("gap.add",{id:root,text:"x"})).s,200);assert.equal((await ana.post("do",{op:"gap.add",id:root,text:"x"},{origin:"https://evil.example"})).s,403);assert.equal((await ana.req("PUT","/api/do","{}")).s,405);assert.equal((await ana.do("constructor")).s,400);assert.equal((await ana.do("__proto__")).s,400);
 for(const p of["/server/server.mjs","/server/data/wisdom.db","/.git/config","/js/..%2fserver%2fserver.mjs","/js/../server/server.mjs","/README.md"])assert.equal((await guest.get(p)).s,404,p);
 const i=await guest.get("/");assert.match(i.d,/atlas-server/);assert.match(i.h.get("content-security-policy"),/sha256-/)});
test("accounts can be turned off, reset and changed",async()=>{
 const l=(await admin.get("/api/admin")).d.users,id=n=>l.find(u=>u.username===n).id;assert.equal(JSON.stringify(l).includes("pass"),false);assert.equal((await ana.get("/api/admin")).s,403);assert.equal((await admin.post("admin",{op:"user.role",id:id("head"),role:"student"})).s,400);
 await admin.post("admin",{op:"user.off",id:id("bob"),off:true});assert.equal((await bo.get("/api/research")).s,401);assert.equal((await new Person().post("login",{username:"bob",password:"password1"})).s,403);
 const c=(await admin.post("admin",{op:"user.reset",id:id("ana")})).d.code;assert.equal((await new Person().post("join",{code:c,username:"zed",name:"z",password:"password1"})).s,403,"a reset code cannot make accounts");const n=new Person;assert.equal((await n.post("reset",{code:c,password:"password2"})).s,200);assert.equal((await ana.get("/api/research")).s,401);assert.equal((await n.post("reset",{code:c,password:"password3"})).s,403);
 assert.equal((await n.post("password",{old:"wrong",password:"password4"})).s,403);assert.equal((await n.post("password",{old:"password2",password:"password4"})).s,200);await n.post("logout",{});assert.equal((await n.get("/api/research")).s,401);assert.equal((await ana.post("login",{username:"ANA",password:"password4"})).s,200)});
test("guessing is slowed down",async()=>{for(let i=0;i<8;i++)assert.equal((await guest.post("login",{username:"tea",password:"nope"})).s,401);assert.equal((await guest.post("login",{username:"tea",password:"password1"})).s,429)});
test("bringing in research",async()=>{
 const r=await admin.do("import",{topics:[{id:2,name:"Child",parent:1,also:[3]},{id:1,name:"Top"},{id:3,name:"Side",parent:1}],works:[{topic:2,title:"T",by:"B",status:"verified",blocks:[block("x")]}]});assert.equal(r.s,200);const t=r.d.changes.topics,c=t.find(x=>x.name==="Child");assert.equal(c.parent,t.find(x=>x.name==="Top").id);assert.equal(c.also[0],t.find(x=>x.name==="Side").id);assert.equal(r.d.changes.works.find(w=>w.title==="T").status,"published");
 const n=t.length;assert.equal((await admin.do("import",{topics:[{id:1,name:"a",parent:2},{id:2,name:"b",parent:1}],works:[]})).s,400);assert.equal((await admin.get("/api/research")).d.topics.length,n,"a failed import leaves nothing")});
const uni=async p=>(await p.get("/api/research")).d.uni,kim=new Person,lee=new Person,med=new Person,mech=new Person;let mech1,med1,call,start1,paper;
test("departments come with the code",async()=>{
 mech1=(await admin.do("topic.add",{name:"Mechanical"})).d.id;med1=(await admin.do("topic.add",{name:"Medicine",tpl:"computing"})).d.id;assert.equal((await admin.get("/api/research")).d.topics.find(t=>t.id===med1).tpl,"computing");
 const mk=async(kind,dept,uses=1)=>(await admin.post("admin",{op:"code.new",kind,uses,dept})).d.code,join=(p,code,username)=>p.post("join",{code,username,name:username.toUpperCase(),password:"password1"});
 const c=await mk("student",mech1,2);assert.equal((await join(kim,c,"kim")).d.user.dept,mech1);await join(lee,c,"lee");await join(med,await mk("teacher",med1),"medt");assert.equal((await join(mech,await mk("teacher",mech1),"mecht")).d.user.role,"teacher");
 assert.equal((await med.do("me.dept",{dept:mech1})).s,403,"a teacher cannot move themselves");assert.equal((await kim.do("me.dept",{dept:5})).s,400)});
test("teachers offer topics in their own department",async()=>{
 const o={topic:mech1,title:"A cheap wind turbine",about:"Build one",needs:"A video",help:"Room 204",kind:"project",reward:"20 marks",due:"2999-01-01",seats:1};
 assert.equal((await kim.do("call.save",o)).s,403);assert.equal((await med.do("call.save",o)).s,403);assert.equal((await mech.do("call.save",{...o,title:" "})).s,400);await mech.do("call.save",o);await mech.do("call.save",{...o,title:"Old",due:"2001-01-01",seats:0});
 const l=(await uni(kim)).calls;call=l.find(c=>c.title===o.title);assert.equal(call.reward,"20 marks");assert.equal(call.taken,0);assert.equal(call.needs,"A video");assert.equal(call.help,"Room 204");assert.equal((await kim.do("start.add",{id:l.find(c=>c.title==="Old").id})).s,400,"after the last date");
 assert.equal((await guest.get("/api/me")).d.career,false,"no job message until an admin turns it on");assert.equal((await mech.post("admin",{op:"career",on:true})).s,403);await admin.post("admin",{op:"career",on:true});assert.equal((await guest.get("/api/me")).d.career,true);const b=(await guest.get("/api/me")).d.board;assert.equal(b.calls.length,2);assert.equal(/MECHT|Room 204/.test(JSON.stringify(b)),false,"no names before signing in");assert.equal((await admin.do("topic.drop",{id:mech1})).s,400)});
test("one topic at a time, and only free places",async()=>{
 assert.equal((await kim.do("start.add",{id:call.id,names:["mecht"]})).s,400);start1=(await kim.do("start.add",{id:call.id})).d.id;assert.ok(start1);assert.equal((await lee.do("start.add",{id:call.id})).s,409);assert.equal((await kim.do("call.own",{topic:mech1,title:"Mine"})).s,400);
 assert.equal((await uni(lee)).starts.length,0,"others do not see who took it");assert.equal((await uni(lee)).people.length,0);assert.equal((await uni(mech)).starts[0].names[0],"KIM");
 assert.equal((await lee.do("start.team",{id:start1,names:["lee"]})).s,403);assert.equal((await kim.do("start.team",{id:start1,names:["lee"]})).s,200);assert.equal((await uni(lee)).starts[0].mine,true)});
test("handing in, checking and the reward",async()=>{
 const w=(o={})=>({topic:mech1,start:start1,title:"Turbine",by:"Kim, Lee",blocks:[block("x")],key:"s1",...o});assert.equal((await ana.do("work.save",w())).s,403);paper=(await kim.do("work.save",w())).d.id;assert.equal((await kim.do("work.save",w())).d.id,paper,"sending twice makes one work");
 assert.equal((await lee.do("work.save",w({key:"s2"}))).s,400,"the team hands in one work");assert.equal((await lee.work(paper)).mine,true);assert.equal((await kim.do("start.leave",{id:start1})).s,400);
 assert.equal((await med.do("work.verify",{id:paper,rev:1})).s,403,"another department");assert.equal((await med.do("work.ask",{id:paper,text:"x"})).s,403);assert.equal((await mech.do("start.given",{id:start1,on:true})).s,400);
 assert.equal((await mech.do("work.verify",{id:paper,rev:1})).s,200);assert.equal((await med.do("start.given",{id:start1,on:true})).s,403);assert.equal((await mech.do("start.given",{id:start1,on:true})).s,200);assert.equal((await uni(kim)).starts[0].given,true)});
test("money: full cost and a tenth more, paid by an admin",async()=>{
 await mech.do("call.save",{topic:mech1,title:"Pump",kind:"project",amount:"500000",back:true,cap:20000});await mech.do("call.save",{topic:mech1,title:"Paper",kind:"paper",amount:2000,back:true});let l=(await uni(ana)).calls;const c=l.find(x=>x.title==="Pump");assert.equal(c.amount,500000);assert.equal(l.find(x=>x.title==="Paper").back,false,"a paper has no costs to pay back");
 const id=(await ana.do("start.add",{id:c.id})).d.id;assert.equal((await lee.do("start.costs",{id,costs:[]})).s,403);await ana.do("start.costs",{id,costs:[{t:"Motor",n:15000},{t:"Pipe",n:"3000.4"},{t:"",n:5},{t:"Bad",n:-9}]});assert.deepEqual((await uni(ana)).starts[0].costs.map(x=>x.n),[15000,3000]);
 const w=(await ana.do("work.save",{topic:mech1,start:id,title:"Pump",by:"Ana",blocks:[block("x")],key:"pump"})).d.id;await mech.do("work.verify",{id:w,rev:1});assert.equal((await ana.do("start.costs",{id,costs:[{t:"Car",n:9e5}]})).s,400,"costs close once verified");
 assert.equal((await mech.do("start.given",{id,on:true})).s,403);assert.equal((await admin.do("start.given",{id,on:true})).s,200);assert.equal((await uni(ana)).starts[0].paid,519800)});
test("own ideas, and leaving",async()=>{
 const id=(await kim.do("call.own",{topic:mech1,title:"Bamboo bicycle",kind:"project"})).d.id;assert.ok(id,"free again once verified");let c=(await uni(mech)).calls.find(x=>x.own);assert.equal(c.ok,false);assert.equal((await uni(ana)).calls.some(x=>x.own),false);
 assert.equal((await med.do("call.ok",{id:c.id,ok:true})).s,403);assert.equal((await mech.do("call.ok",{id:c.id,ok:false})).s,400);await mech.do("call.ok",{id:c.id,ok:true});assert.equal((await uni(kim)).calls.find(x=>x.own).ok,true);
 await kim.do("start.leave",{id});assert.equal((await uni(mech)).calls.some(x=>x.own),false);assert.equal((await mech.do("start.add",{id:call.id,names:["kim"]})).s,409,"a teacher cannot go past the places");await mech.do("call.save",{...call,seats:2});assert.equal((await mech.do("start.add",{id:call.id,names:["kim"]})).s,200)});
test("an idea for anyone",async()=>{
 const give=(p,title,o={})=>p.do("call.gift",{topic:mech1,title,about:"From the roof",kind:"project",...o});assert.equal((await mech.do("call.gift",{topic:mech1,title:"No"})).s,400,"teachers offer topics instead");assert.equal((await guest.do("call.gift",{topic:mech1,title:"No"})).s,401);
 const id=(await give(kim,"Rain water garden")).d.id;assert.ok(id,"also while working on a topic");let g=(await uni(kim)).calls.find(c=>c.id===id);assert.equal(g.gave,true);assert.equal(g.giver,undefined,"no account numbers");assert.equal((await uni(ana)).calls.some(c=>c.id===id),false,"other students do not see it yet");
 g=(await uni(mech)).calls.find(c=>c.id===id);assert.match(g.from,/^kim$/i);assert.equal(g.about,"From the roof");assert.equal((await ana.do("start.add",{id})).s,400);assert.equal((await mech.do("call.ok",{id,ok:true})).s,400,"it needs a reward and a date first");assert.equal((await med.do("call.ok",{id,ok:false,say:"No"})).s,403);
 const g2=(await give(kim,"Second")).d.id;await mech.do("call.ok",{id:g2,ok:false,say:"Done last year"});assert.equal((await uni(kim)).calls.find(c=>c.id===g2).say,"Done last year");assert.equal((await ana.do("gift.drop",{id:g2})).s,403);assert.equal((await kim.do("gift.drop",{id:g2})).s,200);
 assert.equal((await med.do("call.save",{...g,amount:5})).s,403);assert.equal((await mech.do("call.save",{...g,amount:4000,seats:2})).s,200);g=(await uni(ana)).calls.find(c=>c.id===id);assert.equal(g.own,false);assert.equal(g.open,true);assert.equal(g.amount,4000);assert.match(g.from,/^kim$/i);assert.equal((await uni(kim)).calls.find(c=>c.id===id).gave,true);
 assert.equal((await kim.do("gift.drop",{id})).s,403,"a topic stays");const b=(await guest.get("/api/me")).d.board.calls.find(c=>c.id===id);assert.ok(b);assert.equal(b.from,undefined,"no names before signing in");
 for(let i=0;i<10;i++)assert.equal((await give(kim,"Idea "+i)).s,200);assert.equal((await give(kim,"Too many")).s,400)});
test("unfinished writing follows its writer",async()=>{
 assert.equal((await guest.get("/api/draft")).s,401);assert.equal((await kim.post("draft",{rev:0,draft:{title:"Half"}})).d.rev,1);assert.equal((await kim.get("/api/draft")).d.draft.title,"Half");assert.equal((await lee.get("/api/draft")).d.draft,null);assert.equal((await kim.post("draft",{rev:0,draft:{title:"Older"}})).s,409);await kim.post("draft",{rev:1,draft:null});assert.equal((await kim.get("/api/draft")).d.draft,null)});
test("making an account without a code",async()=>{
 const n=new Person,o={name:"New",username:"newbie",password:"password1",dept:mech1,role:"admin"};assert.equal((await n.post("join",o)).s,403);assert.equal((await kim.post("admin",{op:"signup",on:true})).s,403);await admin.post("admin",{op:"signup",on:true});const u=(await n.post("join",o)).d.user;assert.equal(u.role,"student");assert.equal(u.dept,mech1);
 assert.equal((await new Person().post("join",{...o,username:"other",code:"AAAA-AAAA-AAAA"})).s,403,"a wrong code is still wrong")});
test("everything is still there after a restart",async()=>{await halt();await start();assert.equal((await ana.work(work)).id,work);assert.equal((await uni(mech)).starts.length,3);assert.equal(fs.readdirSync(path.join(DATA,"backups")).length,1)});
