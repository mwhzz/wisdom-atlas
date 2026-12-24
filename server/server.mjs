// Wisdom Atlas server: the app, accounts, research and files. Needs only Node.js 22.13 or newer.
// Start it with: node server/server.mjs
import http from "node:http";import https from "node:https";import fs from "node:fs";import path from "node:path";
import crypto from "node:crypto";import zlib from "node:zlib";import{promisify}from"node:util";import{pipeline}from"node:stream/promises";import{Transform}from"node:stream";import{fileURLToPath}from"node:url";
const{DatabaseSync}=await import("node:sqlite").catch(()=>{console.error(`Wisdom Atlas needs Node.js 22.13 or newer. This is ${process.version}.`);process.exit(1)});

// Settings come from server/config.json, or from environment variables with the same names.
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.dirname(HERE);
const conf=(()=>{const f=path.join(HERE,"config.json");if(!fs.existsSync(f))return{};try{return JSON.parse(fs.readFileSync(f,"utf8").replace(/^\ufeff/,""))}catch(e){console.error("server/config.json is not valid JSON:",e.message);process.exit(1)}})();
const set=(k,d)=>process.env[k]??conf[k]??d,yes=v=>v===true||v==="1"||v==="true";
const PORT=+set("PORT",8080),HOST=set("HOST","127.0.0.1"),DATA=path.resolve(HERE,set("DATA","data")),PROXY=yes(set("TRUST_PROXY",false)),CERT=set("CERT",""),CERT_KEY=set("CERT_KEY","");
const MAX_FILE=+set("MAX_FILE_MB",500)*1048576,QUOTA=+set("USER_SPACE_MB",5000)*1048576;
const FILES=path.join(DATA,"files"),BACKUPS=path.join(DATA,"backups"),SETUP=path.join(DATA,"setup-code.txt");
[FILES,BACKUPS].forEach(d=>fs.mkdirSync(d,{recursive:true}));

const db=new DatabaseSync(path.join(DATA,"wisdom.db"));
db.exec(`PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL,batch TEXT NOT NULL DEFAULT '',pass TEXT NOT NULL,off INTEGER NOT NULL DEFAULT 0,at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user INTEGER NOT NULL REFERENCES users(id),until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS codes(code TEXT PRIMARY KEY,kind TEXT NOT NULL,batch TEXT NOT NULL DEFAULT '',user INTEGER,uses INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS topics(id INTEGER PRIMARY KEY,parent INTEGER NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS works(id INTEGER PRIMARY KEY,topic INTEGER NOT NULL,owner INTEGER NOT NULL,key TEXT NOT NULL,rev INTEGER NOT NULL,ver INTEGER NOT NULL,gone INTEGER NOT NULL DEFAULT 0,data TEXT NOT NULL,UNIQUE(owner,key));
CREATE INDEX IF NOT EXISTS works_ver ON works(ver);
CREATE TABLE IF NOT EXISTS team(work INTEGER NOT NULL,user INTEGER NOT NULL,PRIMARY KEY(work,user));
CREATE TABLE IF NOT EXISTS versions(work INTEGER NOT NULL,rev INTEGER NOT NULL,user INTEGER NOT NULL,at INTEGER NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY,owner INTEGER NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL,size INTEGER NOT NULL,at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS log(at INTEGER NOT NULL,user INTEGER NOT NULL,op TEXT NOT NULL,ref INTEGER);
CREATE TABLE IF NOT EXISTS calls(id INTEGER PRIMARY KEY,topic INTEGER NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS starts(id INTEGER PRIMARY KEY,call INTEGER NOT NULL,work INTEGER NOT NULL DEFAULT 0,at TEXT NOT NULL,given INTEGER NOT NULL DEFAULT 0,paid INTEGER NOT NULL DEFAULT 0,costs TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS start_people(start INTEGER NOT NULL,user INTEGER NOT NULL,PRIMARY KEY(start,user));
CREATE TABLE IF NOT EXISTS drafts(user INTEGER PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL);`);
// Servers made before departments existed get the new column here.
for(const t of["users","codes"])if(!db.prepare(`PRAGMA table_info(${t})`).all().some(c=>c.name==="dept"))db.exec(`ALTER TABLE ${t} ADD COLUMN dept INTEGER NOT NULL DEFAULT 0`);
const st={},q=s=>st[s]??=db.prepare(s),one=(s,...a)=>q(s).get(...a),all=(s,...a)=>q(s).all(...a),run=(s,...a)=>q(s).run(...a);
const tx=fn=>{db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r}catch(e){db.exec("ROLLBACK");throw e}};
const meta=(k,d)=>one("SELECT v FROM meta WHERE k=?",k)?.v??d,setMeta=(k,v)=>run("INSERT INTO meta VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",k,String(v));
class Fail extends Error{constructor(status,msg){super(msg);this.status=status}}
const no=(status,msg)=>{throw new Fail(status,msg)},str=(v,n=300)=>String(v??"").replace(/\0/g,"").slice(0,n),arr=(v,n=200)=>Array.isArray(v)?v.slice(0,n):[];
const now=()=>Date.now(),DAY=864e5,today=()=>new Date().toLocaleDateString("en-CA");
let lastId=0;const newId=()=>lastId=Math.max(lastId+1,now(),1+Math.max(one("SELECT max(id) m FROM works").m||0,one("SELECT max(id) m FROM topics").m||0,one("SELECT max(id) m FROM calls").m||0,one("SELECT max(id) m FROM starts").m||0));

// Passwords, sessions and codes
const scrypt=promisify(crypto.scrypt),COST={N:32768,r:8,p:1,maxmem:67108864},sha=s=>crypto.createHash("sha256").update(s).digest("hex");
async function hashPass(p){const s=crypto.randomBytes(16);return s.toString("hex")+":"+(await scrypt(p.normalize("NFKC"),s,32,COST)).toString("hex")}
async function samePass(p,h){const[s,k]=h.split(":");return crypto.timingSafeEqual(await scrypt(p.normalize("NFKC"),Buffer.from(s,"hex"),32,COST),Buffer.from(k,"hex"))}
const NOBODY=await hashPass(crypto.randomUUID());
const newCode=()=>Array.from({length:12},()=>"ABCDEFGHJKMNPQRSTUVWXYZ23456789"[crypto.randomInt(31)]).join("").replace(/(.{4})(?=.)/g,"$1-");
const okCode=c=>str(c,40).toUpperCase().replace(/[^A-Z0-9]/g,"").replace(/(.{4})(?=.)/g,"$1-");
const goodPass=p=>typeof p==="string"&&p.length>=8&&p.length<=200?p:no(400,"Use at least 8 characters for the password.");
const goodUser=u=>{const s=str(u,60).trim().toLowerCase();return/^[a-z0-9][a-z0-9._@-]{2,49}$/.test(s)?s:no(400,"Use 3 to 50 letters, numbers, dots or dashes for the username. A student ID or email works.")};
const goodName=n=>str(n,100).trim()||no(400,"Enter your name.");
// Only failed tries are counted. Many students can share one address, so that limit is high.
const tries=new Map();setInterval(()=>{const t=now();tries.forEach((v,k)=>{if(v.until<t)tries.delete(k)})},6e4).unref();
const guard=l=>l.forEach(([k,max])=>{const v=tries.get(k);if(v&&v.until>now()&&v.n>=max)no(429,"Too many tries. Wait ten minutes, then try again.")});
const missed=l=>l.forEach(([k])=>{const v=tries.get(k);v&&v.until>now()?v.n++:tries.set(k,{n:1,until:now()+6e5})});
const ipOf=r=>PROXY&&r.headers["x-forwarded-for"]?r.headers["x-forwarded-for"].split(",").at(-1).trim():r.socket.remoteAddress;
const secure=r=>!!CERT||PROXY&&r.headers["x-forwarded-proto"]==="https";
const tokenOf=r=>/(?:^|;\s*)wisdom=([\w-]{43})/.exec(r.headers.cookie||"")?.[1];
const userOf=r=>{const t=tokenOf(r);return t?one("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user WHERE s.token=? AND s.until>? AND u.off=0",sha(t),now())||null:null};
function signIn(req,res,id){const t=crypto.randomBytes(32).toString("base64url");run("DELETE FROM sessions WHERE until<?",now());run("INSERT INTO sessions VALUES(?,?,?)",sha(t),id,now()+30*DAY);res.setHeader("Set-Cookie",`wisdom=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30*86400}${secure(req)?"; Secure":""}`)}
const isStaff=u=>u?.role==="teacher"||u?.role==="admin",hasUsers=()=>!!one("SELECT 1 x FROM users LIMIT 1"),openRead=()=>meta("open","0")==="1";
const selfOpen=()=>meta("signup","0")==="1",pub=u=>({id:u.id,username:u.username,name:u.name,role:u.role,batch:u.batch,dept:u.dept});
const me=u=>({user:u?pub(u):null,setup:!hasUsers(),open:openRead(),signup:selfOpen(),org:meta("org",""),career:meta("career","0")==="1",maxFile:MAX_FILE,...(u?{}:{board:board()})});
if(!hasUsers()){if(!fs.existsSync(SETUP))fs.writeFileSync(SETUP,newCode()+"\n",{mode:0o600})}

const AUTH={
 async login(b,req,res){
  const name=str(b.username,60).trim().toLowerCase(),ip=ipOf(req),k=[[`l:${ip}:${name}`,8],[`u:${name}`,40],[`i:${ip}`,400]];guard(k);
  const u=one("SELECT * FROM users WHERE username=?",name),good=await samePass(str(b.password,200),u?.pass||NOBODY);
  if(!u||!good){missed(k);no(401,"The username or password is not right.")}if(u.off)no(403,"This account is turned off. Ask your admin.");
  signIn(req,res,u.id);return me(u);
 },
 async setup(b,req,res){
  const k=[[`s:${ipOf(req)}`,20]];guard(k);if(hasUsers())no(409,"This server is already set up. Sign in instead.");
  if(okCode(b.code)!==okCode(fs.readFileSync(SETUP,"utf8"))){missed(k);no(403,"That setup code is not right.")}
  const user=goodUser(b.username),name=goodName(b.name),pass=await hashPass(goodPass(b.password));
  const id=tx(()=>{if(hasUsers())no(409,"This server is already set up. Sign in instead.");return Number(run("INSERT INTO users(username,name,role,pass,at) VALUES(?,?,'admin',?,?)",user,name,pass,now()).lastInsertRowid)});
  fs.rmSync(SETUP,{force:true});signIn(req,res,id);return me(one("SELECT * FROM users WHERE id=?",id));
 },
 async join(b,req,res){
  const free=!b.code&&selfOpen(),k=free?[[`n:${ipOf(req)}`,300]]:[[`c:${ipOf(req)}`,60]];guard(k);const code=okCode(b.code),dept=free?deptId(b.dept):0,get=()=>free?{kind:"student",batch:str(b.batch,60).trim(),dept}:one("SELECT * FROM codes WHERE code=? AND kind<>'reset' AND used<uses AND until>?",code,now());
  if(!get()){missed(k);no(403,"That code is not right, or it has run out. Ask for a new one.")}
  const user=goodUser(b.username),name=goodName(b.name),pass=await hashPass(goodPass(b.password));
  const id=safeTx(()=>{const c=get()||no(403,"That code has run out. Ask for a new one.");if(one("SELECT 1 x FROM users WHERE username=?",user))no(409,"That username is taken. Choose another.");
   if(!free)run("UPDATE codes SET used=used+1 WHERE code=?",code);uniChanged();return Number(run("INSERT INTO users(username,name,role,batch,dept,pass,at) VALUES(?,?,?,?,?,?,?)",user,name,c.kind,c.batch,c.dept||deptId(b.dept),pass,now()).lastInsertRowid)});
  if(free)missed(k);
  signIn(req,res,id);return me(one("SELECT * FROM users WHERE id=?",id));
 },
 async reset(b,req,res){
  const k=[[`c:${ipOf(req)}`,60]];guard(k);const code=okCode(b.code),get=()=>one("SELECT * FROM codes WHERE code=? AND kind='reset' AND used<uses AND until>?",code,now());
  if(!get()){missed(k);no(403,"That code is not right, or it has run out. Ask for a new one.")}
  const pass=await hashPass(goodPass(b.password));
  const id=tx(()=>{const c=get()||no(403,"That code has run out.");run("DELETE FROM codes WHERE code=?",code);run("UPDATE users SET pass=? WHERE id=?",pass,c.user);run("DELETE FROM sessions WHERE user=?",c.user);return c.user});
  const u=one("SELECT * FROM users WHERE id=?",id);if(u.off)no(403,"This account is turned off. Ask your admin.");signIn(req,res,id);return me(u);
 },
 logout(b,req,res){const t=tokenOf(req);if(t)run("DELETE FROM sessions WHERE token=?",sha(t));res.setHeader("Set-Cookie","wisdom=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");return me(null)},
 async password(b,req,res,u){
  if(!u)no(401,"Sign in first.");const k=[[`p:${u.id}`,8]];guard(k);if(!await samePass(str(b.old,200),u.pass)){missed(k);no(403,"Your current password is not right.")}
  const pass=await hashPass(goodPass(b.password));tx(()=>{run("UPDATE users SET pass=? WHERE id=?",pass,u.id);run("DELETE FROM sessions WHERE user=?",u.id)});signIn(req,res,u.id);return me(u);
 }
};

// Admin
const adminView=()=>({users:all("SELECT id,username,name,role,batch,dept,off FROM users ORDER BY name COLLATE NOCASE"),codes:all("SELECT code,kind,batch,dept,uses,used,until FROM codes WHERE kind<>'reset' AND used<uses AND until>? ORDER BY until DESC",now()),open:openRead(),signup:selfOpen(),org:meta("org",""),career:meta("career","0")==="1"});
const other=(b,u)=>{const x=one("SELECT * FROM users WHERE id=?",+b.id||0)||no(404,"That person is not here any more.");return x.id===u.id?no(400,"Ask another admin to change your own account."):x};
const ADMIN={
 "code.new"(b){const kind=["student","teacher","admin"].includes(b.kind)?b.kind:no(400,"Choose who the code is for."),code=newCode();run("INSERT INTO codes(code,kind,batch,dept,uses,until) VALUES(?,?,?,?,?,?)",code,kind,str(b.batch,60).trim(),deptId(b.dept),kind==="student"?Math.min(2000,Math.max(1,Math.round(+b.uses)||1)):1,now()+Math.min(180,Math.max(1,+b.days||14))*DAY);return{code}},
 "code.drop"(b){run("DELETE FROM codes WHERE code=?",str(b.code,40))},
 "user.role"(b,u){const x=other(b,u);if(!["student","teacher","admin"].includes(b.role))no(400,"Choose a role.");run("UPDATE users SET role=? WHERE id=?",b.role,x.id);uniChanged()},
 "user.dept"(b,u){const x=one("SELECT * FROM users WHERE id=?",+b.id||0)||no(404,"That person is not here any more.");run("UPDATE users SET dept=? WHERE id=?",deptId(b.dept),x.id);uniChanged()},
 "user.off"(b,u){const x=other(b,u);run("UPDATE users SET off=? WHERE id=?",b.off?1:0,x.id);run("DELETE FROM sessions WHERE user=?",x.id);uniChanged()},
 "user.reset"(b,u){const x=other(b,u),code=newCode();run("DELETE FROM codes WHERE kind='reset' AND user=?",x.id);run("INSERT INTO codes(code,kind,user,uses,until) VALUES(?,'reset',?,1,?)",code,x.id,now()+DAY);return{code}},
 open(b){setMeta("open",b.open?1:0)},signup(b){setMeta("signup",b.on?1:0)},career(b){setMeta("career",b.on?1:0)},org(b){setMeta("org",str(b.name,120).trim())}
};

// Research. Every rule is checked here; what the page shows or hides is only a convenience.
const EPOCH=crypto.randomUUID(),TPL=["engineering","medicine","microbiology","computing","science","business","arts","general"],KINDS=["text","file","video","image","table","steps","object","links"];
let ver=+meta("ver",1),topicsVer=ver,uniVer=ver;
const bump=()=>{setMeta("ver",++ver);return ver};
const url=u=>/^https?:\/\//i.test(u||"")?str(u,2000):"";
const topicRow=t=>({id:t.id,parent:t.parent,...JSON.parse(t.data)});
const allTopics=()=>all("SELECT * FROM topics ORDER BY id").map(topicRow);
const topic=id=>{const t=one("SELECT * FROM topics WHERE id=?",+id||0);return t?topicRow(t):no(404,"That topic is not here any more.")};
const saveTopic=({id,parent,...d})=>{run("INSERT INTO topics VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET parent=excluded.parent,data=excluded.data",id,parent,JSON.stringify(d));topicsVer=bump()};
function below(id){const l=allTopics(),s=new Set(),go=i=>{if(s.has(i))return;s.add(i);l.forEach(t=>{if(t.parent===i||t.also.includes(i))go(t.id)})};go(id);return s}
const deptId=id=>{const t=one("SELECT id FROM topics WHERE id=? AND parent=0",+id||0);return t?t.id:0};
const deptOf=id=>{let t=one("SELECT id,parent FROM topics WHERE id=?",id),n=0;while(t?.parent&&n++<60)t=one("SELECT id,parent FROM topics WHERE id=?",t.parent);return t?.id||0};
// A teacher who belongs to a department decides only there. An admin, or a teacher with no department, decides everywhere.
const decides=(u,topicId)=>isStaff(u)&&(u.role==="admin"||!deptId(u.dept)||below(u.dept).has(topicId));
const judge=(u,topicId)=>decides(u,topicId)||no(403,isStaff(u)?"This belongs to another department.":"Only a teacher can do this.");
const layout=l=>Array.isArray(l)?l.slice(0,40).filter(x=>KINDS.includes(x?.[0])).map(x=>[x[0],str(x[1],120)]):null;
const pic=m=>{const f=m&&one("SELECT id FROM files WHERE id=?",+m.id||0);return f?{id:f.id,w:Math.max(1,+m.w||1),h:Math.max(1,+m.h||1)}:null};
const file=f=>(f&&one("SELECT id,name,type,size FROM files WHERE id=?",+f.id||0))||null;
const blocks=l=>arr(l,80).filter(b=>KINDS.includes(b?.kind)).map(b=>({kind:b.kind,h:str(b.h,200),text:str(b.text,2e5),url:url(b.url),where:str(b.where),state:str(b.state),ask:str(b.ask),file:file(b.file),items:arr(b.items,60).map(pic).filter(Boolean),rows:arr(b.rows,1000).map(r=>arr(r,40).map(c=>str(c,2000)))}));
const workRow=id=>{const w=one("SELECT * FROM works WHERE id=? AND gone=0",+id||0)||no(404,"That work is not here any more.");return{...w,data:JSON.parse(w.data)}};
const mine=(w,u)=>!!u&&(w.owner===u.id||!!one("SELECT 1 x FROM team WHERE work=? AND user=?",w.id,u.id));
const put=(w,rev=w.rev)=>{run("UPDATE works SET topic=?,rev=?,ver=?,gone=?,data=? WHERE id=?",w.topic,rev,bump(),w.gone,JSON.stringify(w.data),w.id)};
const sees=(w,u)=>{const m=mine(w,u),{checker,...d}=w.data;return{id:w.id,topic:w.topic,rev:w.rev,...d,note:m||isStaff(u)?d.note:"",from:0,mine:m,own:!!u&&w.owner===u.id,...(m?{team:all("SELECT username FROM team JOIN users ON users.id=team.user WHERE work=? ORDER BY username",w.id).map(x=>x.username)}:{})}};
// Topics the university offers, and who has taken them. Finished means a teacher verified the work.
const uniChanged=()=>{uniVer=bump()},callRow=c=>({id:c.id,topic:c.topic,...JSON.parse(c.data)}),callOf=id=>{const c=one("SELECT * FROM calls WHERE id=?",+id||0);return c?callRow(c):no(404,"That topic is not offered any more.")};
const putCall=({id,topic,...d})=>{run("INSERT INTO calls VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET topic=excluded.topic,data=excluded.data",id,topic,JSON.stringify(d));uniChanged()};
const startOf=id=>one("SELECT * FROM starts WHERE id=?",+id||0)||no(404,"That is not here any more."),inStart=(s,u)=>!!one("SELECT 1 x FROM start_people WHERE start=? AND user=?",s.id,u.id);
const peopleIn=s=>all("SELECT u.id,u.name,u.username FROM start_people p JOIN users u ON u.id=p.user WHERE p.start=? ORDER BY p.rowid",s.id),liveWork=s=>{const w=s.work&&one("SELECT * FROM works WHERE id=? AND gone=0",s.work);return w?{...w,data:JSON.parse(w.data)}:null};
const busy=id=>all("SELECT s.* FROM starts s JOIN start_people p ON p.start=s.id WHERE p.user=?",id).some(s=>liveWork(s)?.data.status!=="verified");
const free1=(ids)=>ids.forEach(i=>{if(busy(i))no(400,`${one("SELECT name FROM users WHERE id=?",i).name} is still working on another topic.`)});
const students=names=>[...new Set(arr(names,20).map(n=>str(n,60).trim().toLowerCase()).filter(Boolean))].map(n=>{const x=one("SELECT id,role FROM users WHERE username=? AND off=0",n)||no(400,`There is no account called ${n}.`);return x.role==="student"?x.id:no(400,`${n} is not a student.`)});
const taken=()=>new Map(all("SELECT call,count(*) n FROM starts GROUP BY call").map(x=>[x.call,x.n]));
const shareWork=(w,ids)=>{ids.forEach(i=>i!==w.owner&&run("INSERT OR IGNORE INTO team VALUES(?,?)",w.id,i));put(w)};
// Money is whole taka. A project or tutorial can also get its full cost back, and a tenth more.
const EXTRA=.1,cash=v=>Math.min(1e9,Math.max(0,Math.round(+v)||0)),kindOf=k=>["project","tutorial"].includes(k)?k:"paper",prize=b=>({reward:str(b.reward,200).trim(),amount:cash(b.amount),back:!!b.back&&kindOf(b.kind)!=="paper",cap:cash(b.cap)}),told=b=>({needs:str(b.needs,3000).trim(),checks:str(b.checks,3000).trim(),help:str(b.help,500).trim()});
const costsOf=s=>JSON.parse(s.costs),owed=(c,s)=>{const t=costsOf(s).reduce((a,x)=>a+x.n,0);return(c.amount||0)+(c.back?Math.round(Math.min(t,c.cap||Infinity)*(1+EXTRA)):0)},hasMoney=c=>!!(c.amount||c.back);
const day1=v=>/^\d{4}-\d\d-\d\d$/.test(v||"")?v:"";
// What anyone sees before signing in: the offers and the department names, and nobody's name.
function board(){const t=taken(),l=all("SELECT * FROM calls ORDER BY id").map(callRow).filter(c=>!c.own).map(({by,giver,from,teacher,help,ok,say,...c})=>({...c,topic:deptOf(c.topic),taken:t.get(c.id)||0}));return{topics:allTopics().filter(t=>!t.parent).map(t=>({id:t.id,parent:0,name:t.name,about:t.about,tpl:t.tpl,also:[],layout:null,gaps:[]})),calls:l}}
function uni(u){
 const t=taken(),st=isStaff(u),starts=all("SELECT * FROM starts ORDER BY id").map(s=>{const p=peopleIn(s);return{id:s.id,call:s.call,work:s.work,at:s.at,given:!!s.given,paid:s.paid,costs:costsOf(s),mine:!!u&&p.some(x=>x.id===u.id),names:p.map(x=>x.name),people:p.map(x=>x.id)}}).filter(s=>st||s.mine),seen=new Set(starts.map(s=>s.call));
 return{calls:all("SELECT * FROM calls ORDER BY id").map(callRow).filter(c=>!c.own||st||seen.has(c.id)||u&&c.giver===u.id).map(({by,giver,...c})=>({...c,...(u?{mine:by===u.id,gave:giver===u.id}:{teacher:"",help:"",from:""}),taken:t.get(c.id)||0})),starts,people:st?all("SELECT id,name,username,batch,dept,role FROM users WHERE off=0 ORDER BY name COLLATE NOCASE"):[]};
}
function changes(u,since,epoch){
 if(u)u=one("SELECT * FROM users WHERE id=?",u.id);
 const full=epoch!==EPOCH||!(since>0)||since>ver,from=full?0:since,rows=all("SELECT * FROM works WHERE ver>?",from);
 return{ver,epoch:EPOCH,full,...(u?{me:pub(u),draft:one("SELECT rev FROM drafts WHERE user=?",u.id)?.rev||0}:{}),...(full||uniVer>from?{uni:uni(u)}:{}),...(full||topicsVer>from?{topics:allTopics().map(t=>({...t,gaps:t.gaps.map(({by,...g})=>({...g,mine:!!u&&by===u.id}))}))}:{}),works:rows.filter(w=>!w.gone).map(w=>sees({...w,data:JSON.parse(w.data)},u)),gone:full?[]:rows.filter(w=>w.gone).map(w=>w.id)};
}
const staff=u=>isStaff(u)||no(403,"Only a teacher can do this.");
const makeWork=(b,u,key)=>{const id=newId();run("INSERT INTO works VALUES(?,?,?,?,1,?,0,?)",id,b.topic,u.id,key,bump(),JSON.stringify({...b.data,status:"published",teacher:"",when:"",note:"",checker:0}));return id};
const content=b=>{const l=blocks(b.blocks);return{title:str(b.title).trim()||no(400,"Give this work a title."),by:str(b.by,500).trim()||no(400,"Add who wrote it."),batch:str(b.batch,60).trim(),lang:str(b.lang,60).trim(),blocks:l.length?l:no(400,"Fill at least one section.")}};
const DO={
 "topic.add"(b,u){staff(u);const parent=+b.parent||0;if(parent)topic(parent);const id=newId();saveTopic({id,parent,name:str(b.name,150).trim()||no(400,"Enter a name."),about:str(b.about,3000),tpl:TPL.includes(b.tpl)?b.tpl:"general",also:[],layout:null,gaps:[]});return{id}},
 "topic.edit"(b,u){staff(u);const t=topic(b.id);t.name=str(b.name,150).trim()||no(400,"Enter a name.");t.about=str(b.about,3000);if(TPL.includes(b.tpl)&&b.tpl!==t.tpl){t.tpl=b.tpl;t.layout=null}saveTopic(t)},
 "topic.also"(b,u){staff(u);const t=topic(b.id),bad=below(t.id),also=[...new Set(arr(b.also).map(Number))].filter(x=>x!==t.parent);also.forEach(x=>{topic(x);if(bad.has(x))no(400,"A topic cannot be placed inside itself.")});t.also=also;saveTopic(t)},
 "topic.layout"(b,u){staff(u);const t=topic(b.id);t.layout=layout(b.layout);saveTopic(t)},
 "topic.drop"(b,u){
  staff(u);const t=topic(b.id),l=allTopics(),w=all("SELECT * FROM works WHERE topic=?",t.id);
  if(!t.parent&&(l.some(x=>x.parent===t.id)||w.some(x=>!x.gone)||one("SELECT 1 x FROM calls WHERE topic=?",t.id)))no(400,"Move or delete what is inside this department first.");
  l.forEach(x=>{const y={...x,also:x.also.filter(a=>a!==t.id)};if(x.parent===t.id){y.parent=t.parent;y.also=y.also.filter(a=>a!==t.parent)}if(y.parent!==x.parent||y.also.length!==x.also.length)saveTopic(y)});
  w.forEach(x=>run("UPDATE works SET topic=?,ver=? WHERE id=?",t.parent,bump(),x.id));run("UPDATE calls SET topic=? WHERE topic=?",t.parent,t.id);run("DELETE FROM topics WHERE id=?",t.id);uniChanged();topicsVer=bump()},
 "gap.add"(b,u){const t=topic(b.id);if(t.gaps.length>=200)no(400,"This topic already has 200 questions.");t.gaps.push({id:newId(),text:str(b.text,600).trim()||no(400,"Enter a question."),by:u.id});saveTopic(t)},
 "gap.drop"(b,u){const t=topic(b.id),g=t.gaps.find(g=>g.id===+b.gap);if(!g)return;if(!isStaff(u)&&g.by!==u.id)no(403,"Only a teacher or the person who asked can remove this.");t.gaps=t.gaps.filter(x=>x!==g);saveTopic(t)},
 "work.save"(b,u){
  const data=content(b);
  if(!b.id){topic(b.topic);const s=b.start?startOf(b.start):null;if(s){if(!inStart(s,u))no(403,"You are not working on this topic.");const had=liveWork(s);if(had){if(had.owner===u.id&&had.key===str(b.key,40))return{id:had.id};no(400,"Your teammate already handed this in. Open it and edit that one.")}}const key=str(b.key,40)||crypto.randomUUID(),old=one("SELECT id,gone FROM works WHERE owner=? AND key=?",u.id,key);if(old&&!old.gone)return{id:old.id};const id=makeWork({topic:+b.topic,data:{...data,made:today()}},u,old?crypto.randomUUID():key);if(s){run("UPDATE starts SET work=? WHERE id=?",id,s.id);shareWork(workRow(id),peopleIn(s).map(p=>p.id));uniChanged()}return{id}}
  const w=workRow(b.id);if(!mine(w,u))no(403,"Only the people who wrote this can edit it.");if(w.rev!==+b.rev)no(409,"Someone else changed this while you were writing.");
  const pick=x=>JSON.stringify([x.title,x.by,x.blocks]),same=pick(w.data)===pick(data),lost=!same&&w.data.status==="verified";
  run("INSERT INTO versions VALUES(?,?,?,?,?)",w.id,w.rev,u.id,now(),JSON.stringify(w.data));Object.assign(w.data,data);if(!same)w.data.note="";if(lost)Object.assign(w.data,{status:"published",teacher:"",when:"",checker:0});put(w,w.rev+1);return{id:w.id,lost}},
 "work.verify"(b,u){staff(u);const w=workRow(b.id);judge(u,w.topic);if(mine(w,u))no(403,"Another teacher has to verify your own work.");if(w.rev!==+b.rev)no(409,"This work changed after you opened it. Read it again before verifying.");Object.assign(w.data,{status:"verified",teacher:u.name,when:today(),note:"",checker:u.id});put(w)},
 "work.unverify"(b,u){staff(u);const w=workRow(b.id);judge(u,w.topic);Object.assign(w.data,{status:"published",teacher:"",when:"",checker:0});put(w)},
 "work.ask"(b,u){staff(u);const w=workRow(b.id);judge(u,w.topic);if(w.data.status==="verified")no(400,"Remove the verification first.");Object.assign(w.data,{note:str(b.text,3000).trim()||no(400,"Write what should change."),teacher:u.name});put(w)},
 "work.move"(b,u){const w=workRow(b.id);if(!mine(w,u)&&!isStaff(u))no(403,"Only the writers or a teacher can move this.");topic(b.topic);w.topic=+b.topic;put(w)},
 "work.team"(b,u){const w=workRow(b.id);if(w.owner!==u.id)no(403,"Only the person who added this work can change its team.");const l=[...new Set(arr(b.names,30).map(n=>str(n,60).trim().toLowerCase()).filter(Boolean))].map(n=>one("SELECT id FROM users WHERE username=? AND off=0",n)?.id||no(400,`There is no account called ${n}.`));run("DELETE FROM team WHERE work=?",w.id);l.filter(i=>i!==u.id).forEach(i=>run("INSERT INTO team VALUES(?,?)",w.id,i));put(w)},
 "work.drop"(b,u){const w=workRow(b.id);if(w.owner!==u.id&&!isStaff(u))no(403,"Only the person who added this or a teacher can delete it.");w.gone=1;put(w)},
 "work.back"(b,u){const w=one("SELECT * FROM works WHERE id=?",+b.id||0)||no(404,"That work is not here any more.");if(w.owner!==u.id&&!isStaff(u))no(403,"You cannot bring this back.");topic(w.topic);put({...w,gone:0,data:JSON.parse(w.data)})},
 "me.dept"(b,u){if(u.role!=="student"&&u.dept)no(403,"Ask an admin to change your department.");run("UPDATE users SET dept=? WHERE id=?",deptId(b.dept)||no(400,"Choose a department."),u.id);uniChanged()},
 "call.save"(b,u){
  staff(u);let old=b.id?callOf(b.id):null;if(old)judge(u,old.topic);topic(b.topic);judge(u,+b.topic);
  // An idea somebody gave becomes a topic for everyone, and keeps the name of who had it.
  if(old?.gift&&old.own)old={...old,by:u.id,teacher:u.name,own:false,open:true,ok:true,say:"",at:today()};
  putCall({...(old||{id:newId(),by:u.id,teacher:u.name,open:true,own:false,ok:true,say:"",at:today()}),topic:+b.topic,title:str(b.title,200).trim()||no(400,"Give the topic a name."),about:str(b.about,3000).trim(),kind:kindOf(b.kind),...prize(b),...told(b),due:day1(b.due),seats:Math.min(5000,Math.max(0,Math.round(+b.seats)||0))})},
 "call.open"(b,u){const c=callOf(b.id);judge(u,c.topic);putCall({...c,open:!!b.open})},
 "call.ok"(b,u){const c=callOf(b.id);judge(u,c.topic);if(!c.own)no(400,"Only a student's own idea needs this.");if(c.gift&&b.ok)no(400,"Offer it as a topic instead.");putCall({...c,ok:!!b.ok,say:b.ok?"":str(b.say,600).trim()||no(400,"Write why."),teacher:u.name})},
 "call.drop"(b,u){const c=callOf(b.id);judge(u,c.topic);run("DELETE FROM start_people WHERE start IN (SELECT id FROM starts WHERE call=?)",c.id);run("DELETE FROM starts WHERE call=?",c.id);run("DELETE FROM calls WHERE id=?",c.id);uniChanged()},
 // Only the idea: nobody has to be free for it, and any student may do it later.
 "call.gift"(b,u){
  if(isStaff(u))no(400,"This is for students. Offer a topic instead.");topic(b.topic);if(all("SELECT * FROM calls").map(callRow).filter(c=>c.gift&&c.own&&!c.say&&c.giver===u.id).length>=10)no(400,"You have 10 ideas waiting. Let your teachers read those first.");const id=newId();
  putCall({id,topic:+b.topic,by:0,giver:u.id,from:u.name,gift:true,teacher:"",open:false,own:true,ok:false,say:"",at:today(),title:str(b.title,200).trim()||no(400,"Give the topic a name."),about:str(b.about,3000).trim(),kind:kindOf(b.kind),reward:"",amount:0,back:false,cap:0,due:"",seats:0});return{id}},
 "gift.drop"(b,u){const c=callOf(b.id);if(!c.gift||!c.own||c.giver!==u.id)no(403,"This cannot be taken back.");run("DELETE FROM calls WHERE id=?",c.id);uniChanged()},
 "call.own"(b,u){
  if(isStaff(u))no(400,"This is for students. Offer a topic instead.");free1([u.id]);topic(b.topic);const id=newId();
  putCall({id,topic:+b.topic,by:u.id,teacher:"",open:false,own:true,ok:false,say:"",at:today(),title:str(b.title,200).trim()||no(400,"Give the topic a name."),about:str(b.about,3000).trim(),kind:kindOf(b.kind),reward:"",amount:0,back:false,cap:0,due:"",seats:1});return{id:begin(id,[u.id])}},
 // A student takes a topic, alone or with teammates. A teacher can also give one to students.
 "start.add"(b,u){
  const c=callOf(b.id),st=isStaff(u),more=students(b.names),ids=st?more:[...new Set([u.id,...more])];if(st){judge(u,c.topic);if(!ids.length)no(400,"Enter at least one username.")}
  else{if(!c.open||c.own)no(400,"Registration for this topic is closed.");if(c.due&&c.due<today())no(400,"The last date for this topic has passed.");if(!deptId(u.dept)){run("UPDATE users SET dept=? WHERE id=?",deptOf(c.topic),u.id)}}
  if(c.seats&&(taken().get(c.id)||0)>=c.seats)no(409,"All places for this topic are taken.");free1(ids);return{id:begin(c.id,ids)}},
 "start.team"(b,u){const s=startOf(b.id);if(!inStart(s,u))no(403,"You are not working on this topic.");const w=liveWork(s);if(w?.data.status==="verified")no(400,"This work is already verified.");const ids=students(b.names).filter(i=>!inStart(s,{id:i}));free1(ids);ids.forEach(i=>run("INSERT INTO start_people VALUES(?,?)",s.id,i));if(w)shareWork(w,ids);uniChanged()},
 "start.leave"(b,u){const s=startOf(b.id);if(!inStart(s,u))no(403,"You are not working on this topic.");if(liveWork(s))no(400,"You already handed in work for this topic. Ask your teacher.");run("DELETE FROM start_people WHERE start=? AND user=?",s.id,u.id);if(!peopleIn(s).length)endStart(s);uniChanged()},
 "start.drop"(b,u){const s=startOf(b.id);judge(u,callOf(s.call).topic);endStart(s)},
 // What a project cost, with receipts. Closed once a teacher has verified the work.
 "start.costs"(b,u){const s=startOf(b.id);if(!inStart(s,u))no(403,"You are not working on this topic.");if(!callOf(s.call).back)no(400,"This topic does not pay costs back.");if(s.given||liveWork(s)?.data.status==="verified")no(400,"This work is already verified, so its costs cannot change.");const l=arr(b.costs,300).map(x=>({t:str(x?.t,200).trim(),n:cash(x?.n),file:file(x?.file)})).filter(x=>x.t&&x.n);run("UPDATE starts SET costs=? WHERE id=?",JSON.stringify(l),s.id);uniChanged()},
 "start.given"(b,u){const s=startOf(b.id),c=callOf(s.call);judge(u,c.topic);if(hasMoney(c)&&u.role!=="admin")no(403,"Only an admin can mark money as paid.");if(b.on&&liveWork(s)?.data.status!=="verified")no(400,"Verify the work first.");run("UPDATE starts SET given=?,paid=? WHERE id=?",b.on?1:0,b.on?owed(c,s):0,s.id);uniChanged()},
 // Brings in research made in a browser. Nothing arrives as verified.
 import(b,u){
  if(u.role!=="admin")no(403,"Only an admin can do this.");const map=new Map(),ts=arr(b.topics,3000),left=new Set(ts);
  ts.forEach(t=>map.set(+t.id,newId()));const at=id=>map.get(+id)||0;
  while(left.size){const n=left.size;left.forEach(t=>{const p=at(t.parent);if(p&&[...left].some(x=>at(x.id)===p))return;left.delete(t);saveTopic({id:at(t.id),parent:p,name:str(t.name,150).trim()||"Untitled",about:str(t.about,3000),tpl:TPL.includes(t.tpl)?t.tpl:"general",also:[],layout:layout(t.layout),gaps:arr(t.gaps).map(g=>({id:newId(),text:str(g.text,600),by:u.id}))})});if(left.size===n)no(400,"These topics are nested in a loop.")}
  ts.forEach(t=>{const bad=below(at(t.id)),also=arr(t.also).map(at).filter(x=>x&&!bad.has(x));if(also.length)saveTopic({...topic(at(t.id)),also})});
  arr(b.works,5000).forEach(w=>{if(at(w.topic))makeWork({topic:at(w.topic),data:{...content(w),made:/^\d{4}-\d\d-\d\d$/.test(w.made)?w.made:today()}},u,crypto.randomUUID())});
  arr(b.calls,2000).forEach(c=>{if(at(c.topic)&&!c.own&&str(c.title).trim())putCall({id:newId(),topic:at(c.topic),by:u.id,teacher:u.name,open:c.open!==false,own:false,ok:true,say:"",at:today(),title:str(c.title,200).trim(),about:str(c.about,3000),kind:kindOf(c.kind),...prize(c),...told(c),due:day1(c.due),seats:Math.max(0,+c.seats||0)})})}
};
function begin(call,ids){const id=newId();run("INSERT INTO starts(id,call,at) VALUES(?,?,?)",id,call,today());ids.forEach(i=>run("INSERT INTO start_people VALUES(?,?)",id,i));uniChanged();return id}
function endStart(s){run("DELETE FROM start_people WHERE start=?",s.id);run("DELETE FROM starts WHERE id=?",s.id);const c=one("SELECT * FROM calls WHERE id=?",s.call);if(c&&callRow(c).own)run("DELETE FROM calls WHERE id=?",c.id);uniChanged()}

// Files
const INLINE=/^(application\/pdf|image\/(jpeg|png|webp|gif)|video\/(mp4|webm|ogg|quicktime))$/;
async function upload(req,p,u){
 const size=+req.headers["content-length"]||0,used=one("SELECT coalesce(sum(size),0) n FROM files WHERE owner=?",u.id).n,room=Math.min(MAX_FILE,QUOTA-used);
 const big=()=>new Fail(413,room<MAX_FILE?"You have used all your space on this server. Ask your admin.":`Files can be up to ${Math.round(MAX_FILE/1048576)} MB. Upload it elsewhere and add the link.`);if(size>room)throw big();
 const id=crypto.randomInt(2**47)*8+2**50,tmp=path.join(FILES,id+".part");let n=0;
 try{await pipeline(req,new Transform({transform(c,e,cb){n+=c.length;n>room?cb(big()):cb(null,c)}}),fs.createWriteStream(tmp,{flags:"wx"}));fs.renameSync(tmp,path.join(FILES,String(id)))}catch(e){fs.rmSync(tmp,{force:true});throw e}
 const f={id,name:str(p.get("name"),200).replace(/[\r\n/\\]/g,"_")||"file",type:INLINE.test(p.get("type"))?p.get("type"):"application/octet-stream",size:n};run("INSERT INTO files VALUES(?,?,?,?,?,?)",id,u.id,f.name,f.type,n,now());return f;
}
// Sends a whole file, or only the part that was asked for.
async function ranged(req,res,at,size,h){
 let a=0,z=size-1,code=200;const r=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||"");
 if(r&&(r[1]||r[2])){if(r[1]){a=+r[1];if(r[2])z=Math.min(z,+r[2])}else a=Math.max(0,size-r[2]);if(a>z){res.writeHead(416,{"Content-Range":`bytes */${size}`});return res.end()}code=206;res.setHeader("Content-Range",`bytes ${a}-${z}/${size}`)}
 res.writeHead(code,{"Content-Length":Math.max(0,z-a+1),"Accept-Ranges":"bytes",...h});
 if(req.method==="HEAD"||!size)return res.end();await pipeline(fs.createReadStream(at,{start:a,end:z}),res).catch(()=>{});
}
async function sendFile(req,res,id){
 const f=one("SELECT * FROM files WHERE id=?",id),at=path.join(FILES,String(id));if(!f||!fs.existsSync(at))no(404,"That file is not here.");
 return ranged(req,res,at,f.size,{"Content-Type":f.type,"Cache-Control":"private, max-age=3600","Content-Disposition":`${INLINE.test(f.type)?"inline":"attachment"}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16))}`});
}

// The app itself
const MIME={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".woff2":"font/woff2",".jpg":"image/jpeg"},gzip=promisify(zlib.gzip);
async function send(req,res,code,type,body,h={}){
 let b=Buffer.from(body);if(b.length>1200&&/text|json|svg/.test(type)&&/\bgzip\b/.test(req.headers["accept-encoding"]||"")){b=await gzip(b);h={...h,"Content-Encoding":"gzip"}}
 res.writeHead(code,{"Content-Type":type+(/text|json/.test(type)?"; charset=utf-8":""),"Content-Length":b.length,Vary:"Accept-Encoding",...h});res.end(req.method==="HEAD"?undefined:b);
}
async function page(req,res,p){
 if(p==="/")p="/index.html";if(!/^\/(index\.html|manifest\.json|(css|js|fonts|docs)\/[\w-]+(\.[\w-]+)+)$/.test(p))no(404,"Not found.");
 const f=path.join(ROOT,p);let s;try{s=fs.statSync(f)}catch(e){no(404,"Not found.")}
 if(p==="/index.html"){
  // The page learns here that it has a server. Copies without one, such as GitHub Pages, never see this line.
  const html=fs.readFileSync(f,"utf8").replace(/\r\n/g,"\n").replace("<head>",'<head>\n<meta name="atlas-server" content="1">'),h=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>`'sha256-${crypto.createHash("sha256").update(m[1]).digest("base64")}'`);
  return send(req,res,200,"text/html",html,{"Cache-Control":"no-cache","Content-Security-Policy":`script-src 'self' ${h.join(" ")}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`});
 }
 const tag=`"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`;if(req.headers["if-none-match"]===tag){res.writeHead(304,{ETag:tag});return res.end()}
 return send(req,res,200,MIME[path.extname(f)]||"application/octet-stream",fs.readFileSync(f),{ETag:tag,"Cache-Control":"no-cache"});
}
async function body(req){
 if(!/^application\/json/.test(req.headers["content-type"]||""))no(415,"Send JSON.");const l=[];let n=0;for await(const c of req){n+=c.length;if(n>2e7)no(413,"That is too long to save at once.");l.push(c)}
 try{const o=JSON.parse(Buffer.concat(l).toString("utf8"));if(o&&typeof o==="object"&&!Array.isArray(o))return o}catch(e){}no(400,"That request could not be read.");
}
// The counters live in memory too, so a change that failed has to put them back.
const safeTx=fn=>{try{return tx(fn)}catch(e){ver=+meta("ver",1);topicsVer=Math.min(topicsVer,ver);uniVer=Math.min(uniVer,ver);throw e}};
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:null;
async function api(req,res,p,params){
 const json=d=>send(req,res,200,"application/json",JSON.stringify(d),{"Cache-Control":"no-store"}),u=userOf(req),read=()=>u||openRead()||no(401,"Sign in first.");
 if(req.method==="GET"||req.method==="HEAD"){
  if(p==="me")return json(me(u));if(p==="research"){read();return json(changes(u,+params.get("since"),params.get("epoch")))}
  if(p==="draft"){if(!u)no(401,"Sign in first.");const d=one("SELECT rev,data FROM drafts WHERE user=?",u.id);return json({rev:d?.rev||0,draft:d?.data?JSON.parse(d.data):null})}
  if(p==="admin"){if(u?.role!=="admin")no(u?403:401,"Only an admin can do this.");return json(adminView())}
  const f=/^files\/(\d{1,17})$/.exec(p);if(f){read();return sendFile(req,res,+f[1])}no(404,"Not found.");
 }
 // Requests that change something must come from this site.
 const o=req.headers.origin;if(o){let h;try{h=new URL(o).host}catch(e){}if(h!==req.headers.host)no(403,"This request came from another site.")}
 if(req.method==="PUT"&&p==="files"){if(!u)no(401,"Sign in first.");return json(await upload(req,params,u))}
 if(req.method!=="POST")no(405,"Not allowed.");
 const b=await body(req);
 if(own(AUTH,p))return json(await AUTH[p](b,req,res,u));
 if(!u)no(401,"Sign in first.");
 // Unfinished writing, so it can be continued on another computer. Only its writer ever gets it back.
 if(p==="draft"){const s=b.draft&&typeof b.draft==="object"?JSON.stringify(b.draft):"";if(s.length>6e6)no(413,"This is too long to keep on the server.");return json(tx(()=>{const rev=one("SELECT rev FROM drafts WHERE user=?",u.id)?.rev||0;if(rev!==+b.rev)no(409,"This was changed on another device.");run("INSERT INTO drafts VALUES(?,?,?) ON CONFLICT(user) DO UPDATE SET rev=excluded.rev,data=excluded.data",u.id,rev+1,s);return{rev:rev+1}}))}
 if(p==="admin"){if(u.role!=="admin")no(403,"Only an admin can do this.");const f=own(ADMIN,b.op)||no(400,"Unknown action.");const r=safeTx(()=>{const r=f(b,u);run("INSERT INTO log VALUES(?,?,?,?)",now(),u.id,str(b.op,40),+b.id||null);return r});return json({...r,...adminView()})}
 if(p==="do"){const f=own(DO,b.op)||no(400,"Unknown action."),r=safeTx(()=>{const r=f(b,u);run("INSERT INTO log VALUES(?,?,?,?)",now(),u.id,b.op,+b.id||r?.id||null);return r});return json({...r,changes:changes(u,+b.since,b.epoch)})}
 no(404,"Not found.");
}
async function handle(req,res){
 res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("X-Frame-Options","SAMEORIGIN");res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
 try{const u=new URL(req.url,"http://x"),p=u.pathname;if(p.startsWith("/api/"))await api(req,res,p.slice(5),u.searchParams);else if(req.method==="GET"||req.method==="HEAD")await page(req,res,p);else no(405,"Not allowed.")}
 catch(e){const known=e instanceof Fail;if(!known&&!["ERR_STREAM_PREMATURE_CLOSE","ECONNRESET"].includes(e.code))console.error(new Date().toISOString(),req.method,req.url.split("?")[0],e);if(res.headersSent)return res.destroy();if(!req.complete)res.setHeader("Connection","close");await send(req,res,known?e.status:500,"application/json",JSON.stringify({error:known?e.message:"Something went wrong on the server. Try again."}),{"Cache-Control":"no-store"}).catch(()=>{});if(!req.complete)req.resume()}
}

// A copy of the database each day. The newest 14 are kept. Uploaded files are in data/files.
function dailyCopy(){try{const f=path.join(BACKUPS,`wisdom-${today()}.db`);if(!fs.existsSync(f))db.exec(`VACUUM INTO '${f.replace(/'/g,"''")}'`);fs.readdirSync(BACKUPS).filter(x=>/^wisdom-\d{4}-\d\d-\d\d\.db$/.test(x)).sort().slice(0,-14).forEach(x=>fs.rmSync(path.join(BACKUPS,x)))}catch(e){console.error("The daily copy failed:",e.message)}}
dailyCopy();setInterval(dailyCopy,36e5).unref();
const server=CERT?https.createServer({cert:fs.readFileSync(CERT),key:fs.readFileSync(CERT_KEY)},handle):http.createServer(handle);
server.requestTimeout=72e5;server.on("error",e=>{console.error(e.code==="EADDRINUSE"?`Port ${PORT} is already in use. Set another PORT.`:e);process.exit(1)});
server.listen(PORT,HOST,()=>{const p=server.address().port,local=/^(127\.|localhost|::1)/.test(HOST);console.log(`Wisdom Atlas is running at ${CERT?"https":"http"}://${local||HOST==="0.0.0.0"?"localhost":HOST}:${p}`);if(!hasUsers()){const c=fs.readFileSync(SETUP,"utf8").trim();console.log(`Setup code: ${c}  (also in ${SETUP})\nOr open this link to set it up: ${CERT?"https":"http"}://${local||HOST==="0.0.0.0"?"localhost":HOST}:${p}/#setup=${c}`)};if(!local&&!CERT&&!PROXY)console.warn("Warning: passwords travel unprotected without HTTPS. See server/README.md.")});
const stop=()=>{server.close(()=>{db.close();process.exit(0)});server.closeAllConnections()};process.on("SIGINT",stop);process.on("SIGTERM",stop);
