// The interface in English or Bangla. The app is written in English; in Bangla each text is swapped as it appears.
// Anything a person wrote (dir="auto"), code and text boxes are left alone.
let lang=(()=>{try{const l=localStorage.getItem("wisdomAtlasLang");if(l)return l==="bn"?"bn":"en"}catch(e){}return/^bn\b/i.test(navigator.language||"")?"bn":"en"})();
const LOC=()=>lang==="bn"?"bn-u-nu-latn":"en",tx=(en,bn)=>lang==="bn"?bn:en;
if(lang==="bn")document.write('<script src="js/bangla.js"><\/script>');
let bnBook=null;
function wordBook(){
 if(bnBook)return bnBook;const exact=new Map,units=new Map,like=[];let unit=false;
 for(const l of BANGLA.split("\n")){if(l==="#units"){unit=true;continue}const i=l.indexOf("=");if(i<1)continue;const a=l.slice(0,i),b=l.slice(i+1);
  if(unit){units.set(a,b);units.set(a+"s",b);units.set(a.replace(" ","s "),b);units.set(a.replace(/y$/,"ies"),b)}
  else if(a.includes("{}"))like.push([a.replace(/\{\}/g,"").length,new RegExp("^"+a.split("{}").map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("(.+?)")+"$","s"),b]);else exact.set(a,b)}
 const en=new Intl.DisplayNames("en",{type:"region"}),bn=new Intl.DisplayNames("bn",{type:"region"});for(let a=65;a<91;a++)for(let b=65;b<91;b++){const c=String.fromCharCode(a,b),n=en.of(c);if(n&&n!==c&&!exact.has(n))exact.set(n,bn.of(c))}
 like.sort((a,b)=>b[0]-a[0]);return bnBook={exact,units,like,seen:new Map};
}
// The Bangla for one text, or null when there is none.
function bangla(s,deep=0){
 const w=wordBook();if(w.exact.has(s))return w.exact.get(s);if(deep>3||!/[A-Za-z]/.test(s)||s.length>600)return null;
 if(w.units.has(s))return w.units.get(s);const k=deep+s;if(w.seen.has(k))return w.seen.get(k);let out=null;const sub=x=>bangla(x,deep+1)??x;
 let m=/^([\d.,]+[KMB]?) (.+)$/.exec(s);if(m&&w.units.has(m[2]))out=m[1]+(/^টি|^বার|^জন/.test(w.units.get(m[2]))?"":" ")+w.units.get(m[2]);
 if(out===null)for(const[,re,b]of w.like){m=re.exec(s);if(m){let i=0;out=b.replace(/\{(\d?)\}/g,(_,n)=>sub(m[n?+n:++i]));break}}
 if(out===null)for(const j of[" · ",". ",", "]){if(!s.includes(j))continue;const p=s.split(j),t=p.map(x=>bangla(x,deep+1));if(t.some(x=>x!==null)){out=t.map((x,i)=>x??p[i]).join(j);break}}
 if(w.seen.size>2e4)w.seen.clear();w.seen.set(k,out);return out;
}
const HANDS='[dir="auto"],textarea,script,style,code,pre,[translate="no"],.mono',ATTRS=["placeholder","title","aria-label","data-tip","data-hint","aria-valuetext"];
let was=new WeakMap;
function swapText(n){
 const s=n.data,o=was.get(n);if(o&&o.out===s||!/[A-Za-z]/.test(s))return;const p=n.parentElement;if(!p||p.closest(HANDS))return;
 const t=s.trim(),b=t&&bangla(t.replace(/\s+/g," "));if(!b||b===t)return;if(p.tagName==="OPTION"&&!p.hasAttribute("value"))p.setAttribute("value",t);
 const out=s.replace(t,()=>b);was.set(n,{src:s,out});n.data=out;
}
function swapAttrs(e){for(const a of ATTRS){const s=e.getAttribute(a);if(!s||!/[A-Za-z]/.test(s))continue;const o=was.get(e)||{};if(o[a]?.out===s)continue;const b=bangla(s);if(b&&b!==s){o[a]={src:s,out:b};was.set(e,o);e.setAttribute(a,b)}}}
function swapAll(n){
 if(n.nodeType===3)return swapText(n);if(n.nodeType!==1)return;swapAttrs(n);
 n.querySelectorAll(ATTRS.map(a=>`[${a}]`).join()).forEach(swapAttrs);const w=document.createTreeWalker(n,4);while(w.nextNode())swapText(w.currentNode);
}
const watcher=new MutationObserver(l=>{for(const m of l)if(m.type==="childList")m.addedNodes.forEach(swapAll);else if(m.type==="characterData")swapText(m.target);else swapAttrs(m.target)});
function markLang(){
 document.documentElement.lang=lang;watcher.disconnect();if(lang!=="bn")return;
 watcher.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTRS});if(document.body)swapAll(document.body);
}
// Puts the English back into the parts that are not drawn again.
function swapBack(){
 const w=document.createTreeWalker(document.body,5);while(w.nextNode()){const n=w.currentNode,o=was.get(n);if(!o)continue;if(n.nodeType===3){if(o.out===n.data)n.data=o.src}else for(const a in o)if(n.getAttribute(a)===o[a].out)n.setAttribute(a,o[a].src)}was=new WeakMap;
}
async function setLang(l){
 if(l===lang)return;if(l==="bn"&&typeof BANGLA==="undefined")try{await loadScript("js/bangla.js")}catch(e){return toast("Bangla could not be loaded")}
 lang=l;try{localStorage.setItem("wisdomAtlasLang",l)}catch(e){}if(l==="en"){watcher.disconnect();swapBack()}markLang();
 if(document.body.classList.contains("ready"))render();
}
if(document.readyState==="loading")addEventListener("DOMContentLoaded",markLang);else markLang();
const langPick=()=>`<div class="seg lang" role="group" aria-label="Language" translate="no"><button type="button" data-lang="en" class="${lang==="en"?"on":""}" aria-pressed="${lang==="en"}">English</button><button type="button" data-lang="bn" class="${lang==="bn"?"on":""}" aria-pressed="${lang==="bn"}" lang="bn">বাংলা</button></div>`;
document.addEventListener("click",e=>{const b=e.target.closest?.("[data-lang]");if(b)setLang(b.dataset.lang).then(()=>document.querySelectorAll("[data-lang]").forEach(x=>{const on=x.dataset.lang===lang;x.classList.toggle("on",on);x.setAttribute("aria-pressed",on)}))});
