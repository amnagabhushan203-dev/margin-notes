const $=s=>document.querySelector(s), viewer=$('#viewer'), A4=[595,842];
pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
let db,doc,pdf,tool='pen',zoom=1,finger=true,undo=[],redo=[],io,pages=[];
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=(m,n='docs')=>db.transaction(n,m).objectStore(n);
const put=d=>req(store('readwrite').put(d));
const persist=()=>put(doc).catch(()=>alert('Could not save. Free up storage and export a copy.'));
const fileData=id=>req(store('readonly','files').get(id));
async function init(){
 const o=indexedDB.open('margin-notes',2);
 o.onupgradeneeded=e=>{
  const d=o.result;if(e.oldVersion<1)d.createObjectStore('docs',{keyPath:'id'});
  const files=d.createObjectStore('files');
  o.transaction.objectStore('docs').openCursor().onsuccess=ev=>{const c=ev.target.result;if(!c)return;const v=c.value;if(v.data){files.put(v.data,v.id);delete v.data;c.update(v)}c.continue()};
 };
 db=await req(o);navigator.storage?.persist?.();list();
}
let cat=null,tabs=[];try{tabs=JSON.parse(localStorage.tabs)||[]}catch{}
async function list(){
 const every=(await req(store('readonly').getAll())).sort((a,b)=>b.id-a.id),all=every.filter(d=>!d.deleted),bin=every.filter(d=>d.deleted),q=$('#search').value.toLowerCase();
 const side=$('#side'),el=$('#list'),folders=[...new Set(all.map(d=>d.folder).filter(Boolean))].sort();
 if(cat!==0&&!folders.includes(cat))cat=null;
 side.textContent='';
 for(const f of [null,...folders]){const b=document.createElement('button');b.textContent=f||'All books';b.className=f===cat?'on':'';
  const c=document.createElement('span');c.textContent=all.filter(d=>!f||d.folder===f).length;b.append(c);b.onclick=()=>{cat=f;list()};side.append(b)}
 const t=document.createElement('button'),tc=document.createElement('span');t.textContent='Trash';t.className=cat===0?'on':'';tc.textContent=bin.length;t.append(tc);t.onclick=()=>{cat=0;list()};side.append(t);
 $('#title').textContent=cat===0?'Trash':cat||'All books';
 const shown=(cat===0?bin:all).filter(d=>(!cat||d.folder===cat)&&d.name.toLowerCase().includes(q));
 el.textContent=shown.length?'':cat===0?'Trash is empty.':'Nothing here. Tap + to import a PDF or start a notebook.';
 for(const d of shown){
  const card=document.createElement('div');card.className='row';
  card.innerHTML='<button class="open"></button><div class="meta"><span></span><details><summary>⋯</summary><div class="menu"></div></details></div>';
  const o=card.querySelector('.open'),img=document.createElement(d.thumb?'img':'div');
  if(d.thumb){img.src=d.thumb;img.alt=''}else img.className='cover';
  o.append(img,d.name);o.onclick=()=>d.deleted?alert('Restore this book to open it.'):open(d);
  card.querySelector('span').textContent=new Date(d.id).toLocaleDateString();
  const mk=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=f;card.querySelector('.menu').append(b)};
  const trash=async v=>{d.deleted=v;await put(d);tabs=tabs.filter(t=>t.id!==d.id);list()};
  if(d.deleted){
   mk('Restore',()=>trash(false));
   mk('Delete forever',async()=>{if(confirm('Permanently delete "'+d.name+'" and its notes?')){await req(store('readwrite').delete(d.id));await req(store('readwrite','files').delete(d.id));list()}});
  }else{
  mk('Rename',async()=>{const n=prompt('New name',d.name);if(n){d.name=n;await put(d);tabs.forEach(t=>{if(t.id===d.id)t.name=n});list()}});
  mk('Move to folder',async()=>{const n=prompt('Folder name (empty for none)',d.folder||'');if(n!==null){d.folder=n.trim();await put(d);list()}});
  mk('Move to Trash',()=>trash(true));
  }
  el.append(card);
 }
}
function drawTabs(){
 closePanel();unselect();find='';setTimeout(fit);
 const n=$('#tabs');n.textContent='';
 for(const t of tabs){
  const w=document.createElement('div');w.className='tab'+(t.id===doc.id?' cur':'');
  const x=document.createElement('button'),b=document.createElement('button');x.textContent='×';x.ariaLabel='Close';b.textContent=t.name;
  b.onclick=()=>switchTo(t.id);
  x.onclick=()=>{const i=tabs.indexOf(t);tabs.splice(i,1);if(t.id!==doc.id)return drawTabs();tabs.length?switchTo(tabs[Math.max(0,i-1)].id):$('#back').click()};
  w.append(x,b);n.append(w);
 }
 const more=document.createElement('button');more.textContent='+';more.ariaLabel='Open another book';more.onclick=()=>$('#back').click();n.append(more);
 try{localStorage.tabs=JSON.stringify(tabs)}catch{}
}
async function switchTo(id){if(id!==doc.id)open(await req(store('readonly').get(id)))}
$('#search').oninput=list;
async function create(o){doc={id:Date.now(),strokes:[],...o};await persist();open(doc)}
$('#file').onchange=async e=>{
 $('#new').open=false;
 const files=[...e.target.files];e.target.value='';
 for(const [n,f] of files.entries()){
  $('#list').textContent='Importing '+(n+1)+' of '+files.length+'…';
  try{
   const data=await f.arrayBuffer(),t=await pdfjsLib.getDocument({data:data.slice(0)}).promise;
   const pg=await t.getPage(1),v=pg.getViewport({scale:240/pg.getViewport({scale:1}).width}),c=document.createElement('canvas');
   c.width=v.width;c.height=v.height;await pg.render({canvasContext:c.getContext('2d'),viewport:v}).promise;
   const id=Date.now();await req(store('readwrite','files').put(data,id));
   await put({id,name:f.name.replace(/\.pdf$/i,''),type:'pdf',strokes:[],thumb:c.toDataURL('image/jpeg',.7)});t.destroy();
  }catch{alert(f.name+' could not be imported. It may be damaged, password-protected or too big for the free space.')}
 }
 list();
};
document.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>($('#new').open=false)||create({name:'Notebook '+new Date().toLocaleDateString(),type:b.dataset.new,count:1}));
function show(v){$('#viewer').hidden=$('#tools').hidden=!v;$('#library').hidden=$('#home').hidden=v}
let busy=false;
async function open(d){
 if(busy)return;busy=true;clearTimeout(timer);
 if(!viewer.hidden&&pages.length){doc.last=current();await persist()}
 pages=[];doc=d;d.used=Date.now();if(!tabs.some(t=>t.id===d.id))tabs.push({id:d.id,name:d.name});drawTabs();undo=[];redo=[];zoom=1;show(true);$('#add').hidden=d.type==='pdf';
 pdf?.destroy();pdf=d.type==='pdf'?await pdfjsLib.getDocument({data:await fileData(d.id)}).promise:null;
 await layout();go(d.last||0);busy=false;
}
$('#back').onclick=()=>{if(pages.length){clearTimeout(timer);doc.last=current();persist()}pages=[];io?.disconnect();viewer.textContent='';show(false);list()};
const go=i=>{const p=pages[Math.max(0,Math.min(pages.length-1,i))];if(p)viewer.scrollTop=p.el.offsetTop-66};
const current=()=>Math.max(0,pages.findIndex(p=>p.el.offsetTop+p.el.offsetHeight>viewer.scrollTop+60));
let timer;
viewer.onscroll=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(viewer.hidden||!pages.length)return;const i=current();$('#goto').textContent=(i+1)+' / '+pages.length;if(doc.last!==i){doc.last=i;persist()}},400)};
$('#goto').onclick=()=>{const n=parseInt(prompt('Go to page (1 to '+pages.length+')'));if(n)go(n-1)};
async function layout(){
 io?.disconnect();viewer.textContent='';pages=[];
 io=new IntersectionObserver(es=>es.forEach(e=>{const p=pages[e.target.dataset.i];if(p)e.isIntersecting?render(p):clear(p)}),{root:viewer,rootMargin:'600px'});
 const n=pdf?pdf.numPages:doc.count, width=Math.min(viewer.clientWidth-24,900)*zoom;
 const v=pdf?(await pdf.getPage(1)).getViewport({scale:1}):{width:A4[0],height:A4[1]};
 for(let i=0;i<n;i++){
  const el=document.createElement('div');el.className='page';el.dataset.i=i;
  el.style.width=width+'px';el.style.height=width*v.height/v.width+'px';
  const bg=document.createElement('canvas'),ink=document.createElement('canvas');ink.className='ink';
  el.append(bg,ink);viewer.append(el);
  const p={i,el,bg,ink,s:width/v.width,w:v.width,h:v.height};pages.push(p);bind(p);io.observe(el);
 }
 $('#goto').textContent='1 / '+n;
}
function clear(p){p.live=p.ready=false;p.task?.cancel();p.bg.width=p.ink.width=0}
function rules(type,w,h){const L=[];if(type==='ruled'||type==='grid')for(let y=48;y<h;y+=24)L.push([0,y,w,y]);if(type==='grid')for(let x=24;x<w;x+=24)L.push([x,0,x,h]);return L}
async function render(p){
 if(p.live)return;p.live=true;const turn=p.turn=(p.turn||0)+1;
 const pg=pdf?await pdf.getPage(p.i+1):null;
 if(!p.live||turn!==p.turn)return;
 if(pg){const v=pg.getViewport({scale:1});p.w=v.width;p.h=v.height;p.s=parseFloat(p.el.style.width)/v.width;p.el.style.height=p.h*p.s+'px'}
 const k=p.s*Math.min(devicePixelRatio,2),bg=document.createElement('canvas');p.bg.replaceWith(bg);p.bg=bg;
 for(const c of [p.bg,p.ink]){c.width=p.w*k;c.height=p.h*k}
 const g=bg.getContext('2d');
 if(pg){p.task=pg.render({canvasContext:g,viewport:pg.getViewport({scale:k})});p.task.promise.then(()=>mark(pg,g,k)).catch(()=>{})}
 else{g.scale(k,k);g.strokeStyle='#c5d3e6';g.beginPath();for(const [a,b,c,d] of rules(doc.type,p.w,p.h)){g.moveTo(a,b);g.lineTo(c,d)}g.stroke()}
 p.ready=true;paint(p);
}
let sel=null,find='';const imgs={};
function paint(p){
 if(!p.live)return;const g=p.ink.getContext('2d'),k=p.ink.width/p.w;
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,p.ink.width,p.ink.height);g.setTransform(k,0,0,k,0,0);g.lineCap=g.lineJoin='round';
 for(const s of doc.strokes[p.i]||[]){
  if(s.img){const m=imgs[s.img]||(imgs[s.img]=Object.assign(new Image(),{src:s.img}));const draw=()=>g.drawImage(m,s.p[0][0],s.p[0][1],s.p[1][0]-s.p[0][0],s.p[3][1]-s.p[0][1]);if(m.complete)draw();else m.addEventListener('load',()=>paint(p),{once:true});continue}
  g.lineCap=s.flat?'butt':'round';g.globalAlpha=s.hl?.35:s.k==='pencil'?.65:1;g.strokeStyle=s.c;g.lineWidth=s.w;
  const q=s.p.length<2?[s.p[0],[s.p[0][0]+.1,s.p[0][1]]]:s.p;
  if(s.k==='fountain')for(let n=1;n<q.length;n++){g.lineWidth=s.w*(1+(s.ps??1)*1.4*((q[n][2]??.5)-.43));g.beginPath();g.moveTo(q[n-1][0],q[n-1][1]);g.lineTo(q[n][0],q[n][1]);g.stroke()}
  else{g.beginPath();q.forEach(([x,y],n)=>n?g.lineTo(x,y):g.moveTo(x,y));g.stroke()}
 }
 g.globalAlpha=1;g.strokeStyle='#0a7cff';g.lineWidth=1.2;g.setLineDash([5,4]);
 if(p.loop){g.beginPath();p.loop.forEach(([x,y],n)=>n?g.lineTo(x,y):g.moveTo(x,y));g.stroke()}
 if(sel?.p===p){const [a,b,c,d]=box(sel.set);g.strokeRect(a,b,c-a,d-b)}
 g.setLineDash([]);
}
const box=set=>{const a=set.flatMap(s=>s.p),x=a.map(v=>v[0]),y=a.map(v=>v[1]);return[Math.min(...x)-5,Math.min(...y)-5,Math.max(...x)+5,Math.max(...y)+5]};
const inside=([x,y],P)=>P.reduce((c,[ax,ay],i)=>{const [bx,by]=P[(i+1)%P.length];return (ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax?!c:c},false);
function commit(p,before){const after=doc.strokes[p.i];if(after.length!==before.length||after.some((s,n)=>s!==before[n])){undo.push({i:p.i,before,after});redo=[];persist()}}
function unselect(){const o=sel;sel=null;$('#del').hidden=true;if(o)paint(o.p)}
function cutOut(s,q,r){
 const pts=[s.p[0]];
 for(let n=1;n<s.p.length;n++){const a=s.p[n-1],b=s.p[n],m=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2)||1;for(let j=1;j<=m;j++)pts.push(a.map((v,c)=>v+(b[c]-v)*j/m))}
 const keep=v=>Math.hypot(v[0]-q[0],v[1]-q[1])>r+s.w/2;
 if(pts.every(keep))return[s];
 const out=[];let run=[];for(const v of [...pts,null]){if(v&&keep(v))run.push(v);else{if(run.length>1)out.push({...s,p:run});run=[]}}return out;
}
function segDist([x,y],[ax,ay],[bx,by]){const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-ax-t*dx,y-ay-t*dy)}
let sbtn=false,chosen=false,trail=[],anim=0;
const held=e=>e.pointerType==='pen'&&(sbtn||!!(e.buttons&34));
for(const t of ['pointerdown','pointermove','pointerup','pointercancel'])addEventListener(t,e=>{
 if(e.pointerType!=='pen')return;const was=sbtn,on=!!(e.buttons&34)||(t==='pointerdown'&&(e.button===2||e.button===5));
 if(t==='pointerdown'){sbtn=on;if(!chosen){finger=false;$('#finger').classList.remove('on')}}else if(t!=='pointermove')sbtn=false;else if(on)sbtn=true;else if(!e.buttons)sbtn=false;
 if(sbtn&&!was){const m=$('#toast');m.hidden=false;clearTimeout(m.t);m.t=setTimeout(()=>m.hidden=true,900)}
},true);
const sizes={laser:40,pen:25,fountain:30,pencil:20,hl:30,er:30},sz=()=>Math.max(.3,$('#size').value*.08);
function laser(e,first){trail.push({x:e.clientX,y:e.clientY,t:performance.now(),first});if(!anim)anim=requestAnimationFrame(glow)}
function glow(now){
 const c=$('#laser');c.width=innerWidth;c.height=innerHeight;const g=c.getContext('2d');trail=trail.filter(v=>now-v.t<O.dur*1000);
 g.lineCap='round';g.strokeStyle='#ff2d2d';g.shadowColor='#f00';g.shadowBlur=12;g.lineWidth=5;
 trail.forEach((v,n)=>{const a=n&&!v.first?trail[n-1]:v;g.globalAlpha=Math.max(0,1-(now-v.t)/(O.dur*1000));if(O.spot&&n<trail.length-1)return;g.lineWidth=O.spot?16:sz()*2+1;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(v.x+.1,v.y);g.stroke()});
 anim=trail.length?requestAnimationFrame(glow):0;
}
const showEr=on=>document.querySelectorAll('[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===(on?'er':tool)));
viewer.oncontextmenu=e=>e.preventDefault();
function bind(p){
 let id=null,before,stroke,pan,move,last,lz;
 const pt=e=>{const r=p.ink.getBoundingClientRect();return[(e.clientX-r.left)/p.s,(e.clientY-r.top)/p.s,e.pressure||.5]};
 const erase=q=>{const a=doc.strokes[p.i],r=4+sz()*4;
  const b=$('#emode').value==='free'?a.flatMap(s=>s.img||(O.hlOnly&&!s.hl)?[s]:cutOut(s,q,r)):a.filter(s=>s.img||(O.hlOnly&&!s.hl)||!s.p.some((v,n)=>segDist(q,v,s.p[n+1]||v)<r+s.w/2));
  if(b.length!==a.length||b.some((s,n)=>s!==a[n])){doc.strokes[p.i]=b;paint(p)}};
 p.abort=()=>{if(id===null)return;if(!pan&&before)doc.strokes[p.i]=before;id=pan=stroke=move=p.loop=null;lz=false;showEr(false);paint(p)};
 const start=q=>{stroke={c:$('#color').value,w:sz()*(tool==='hl'?7:1),hl:tool==='hl',k:tool,p:[q],ps:O.ps/100,flat:tool==='hl'&&O.flat};doc.strokes[p.i].push(stroke);paint(p)};
 p.ink.onpointerdown=e=>{
  if(!p.ready)return;
  $('#pop').hidden=$('#colors').hidden=true;
  if(id!==null){if(e.pointerType==='touch'&&finger&&!pan){doc.strokes[p.i]=before;stroke=move=p.loop=null;lz=false;paint(p);pan=last;return}if(e.pointerType!=='pen')return;pan=null}
  last=[e.clientX,e.clientY];lz=false;
  id=e.pointerId;p.ink.setPointerCapture(id);
  if(e.pointerType==='touch'&&!finger){pan=[e.clientX,e.clientY];return}
  pan=null;stroke=move=null;before=(doc.strokes[p.i]||[]).slice();doc.strokes[p.i]=before.slice();
  const q=pt(e);
  if(tool==='laser'&&!held(e)){lz=true;return laser(e,true)}
  if(tool==='lasso'&&!held(e)){
   if(sel?.p===p){const [a,b,c,d]=box(sel.set);if(q[0]>=a&&q[0]<=c&&q[1]>=b&&q[1]<=d){move=q;return}}
   unselect();p.loop=[q];return;
  }
  unselect();if(tool==='er'||held(e)){showEr(true);return erase(q)}
  start(q);
 };
 p.ink.onpointermove=e=>{
  if(e.pointerType==='pen')showEr(held(e));
  if(e.pointerId!==id)return;
  if(pan){viewer.scrollBy(pan[0]-e.clientX,pan[1]-e.clientY);pan=[e.clientX,e.clientY];return}
  last=[e.clientX,e.clientY];if(lz)return laser(e);
  const q=pt(e);
  if(move){const dx=q[0]-move[0],dy=q[1]-move[1];move=q;const map=new Map(sel.set.map(s=>[s,{...s,p:s.p.map(([x,y,f])=>[x+dx,y+dy,f])}]));doc.strokes[p.i]=doc.strokes[p.i].map(s=>map.get(s)||s);sel.set=[...map.values()]}
  else if(p.loop)p.loop.push(q);
  else if(tool==='er'||held(e)){stroke=null;return erase(q)}
  else if(!stroke){if(tool!=='lasso'&&tool!=='laser')start(q)}
  else for(const c of (e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e])){const n=pt(c),l=stroke.p.at(-1),f=tool==='hl'?0:O.stab/100;if(tool==='hl'&&O.line)stroke.p=[stroke.p[0],n];else stroke.p.push([l[0]*f+n[0]*(1-f),l[1]*f+n[1]*(1-f),n[2]])}
  paint(p);
 };
 p.ink.onpointerup=p.ink.onpointercancel=p.ink.onlostpointercapture=e=>{
  if(e.pointerId!==id)return;id=null;showEr(false);if(pan){pan=null;return}
  if(p.loop){const set=doc.strokes[p.i].filter(s=>s.p.filter(v=>inside(v,p.loop)).length>s.p.length/2);p.loop=null;if(set.length){sel={p,set};$('#del').hidden=false}paint(p)}
  commit(p,before);
 };
}
function step(from,to,key){unselect();const a=from.pop();if(!a)return;to.push(a);doc.strokes[a.i]=a[key];paint(pages[a.i]);persist()}
$('#undo').onclick=()=>step(undo,redo,'before');$('#redo').onclick=()=>step(redo,undo,'after');
const cols={pen:'#1446a0',fountain:'#111111',pencil:'#555555',hl:'#ffd400'};
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{
 if(b.dataset.t===tool){$('#colors').hidden=true;if(tool in sizes){$('#pop').hidden=!$('#pop').hidden;dot();place($('#pop'),b)}return}
 if(cols[tool])cols[tool]=$('#color').value;unselect();
 tool=b.dataset.t;document.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b));
 if(cols[tool])$('#color').value=cols[tool];
 $('#colors').hidden=true;$('#pop').hidden=true;$('#emode').hidden=tool!=='er';
 if(tool in sizes){$('#size').value=sizes[tool];$('#pct').textContent=sizes[tool]+'%'}swatch();fit();
});
$('#finger').onclick=e=>{chosen=true;finger=!finger;e.currentTarget.classList.toggle('on',finger)};
const rezoom=async z=>{const i=current();zoom=z;await layout();go(i)};
$('#in').onclick=()=>rezoom(Math.min(3,zoom*1.25));$('#out').onclick=()=>rezoom(Math.max(.5,zoom/1.25));
$('#add').onclick=async()=>{doc.count++;await persist();await layout();viewer.scrollTop=viewer.scrollHeight};
$('#save').onclick=async()=>{
 const {PDFDocument,rgb,degrees}=PDFLib;
 try{
  const out=pdf?await PDFDocument.load(await fileData(doc.id)):await PDFDocument.create();
  if(!pdf)for(let i=0;i<doc.count;i++){const pg=out.addPage(A4);for(const [a,b,c,d] of rules(doc.type,...A4))pg.drawLine({start:{x:a,y:842-b},end:{x:c,y:842-d},thickness:.5,color:rgb(.77,.83,.9)})}
  for(let i=0;i<out.getPageCount();i++){
   if(!doc.strokes[i]?.length)continue;
   const pics=doc.strokes[i].filter(s=>s.img);
   const v=pdf?(await pdf.getPage(i+1)).getViewport({scale:1}):null;
   for(const s of pics){const m=await out.embedJpg(s.img),[x,y]=s.p[3],[X,Y]=v?v.convertToPdfPoint(x,y):[x,842-y];out.getPage(i).drawImage(m,{x:X,y:Y,width:s.p[1][0]-s.p[0][0],height:s.p[3][1]-s.p[0][1]})}
   for(const s of doc.strokes[i].filter(s=>!s.img)){
    const q=s.p.length<2?[s.p[0],[s.p[0][0]+.1,s.p[0][1]]]:s.p;
    const d=q.map(([x,y],n)=>{const [X,Y]=v?v.convertToPdfPoint(x,y):[x,842-y];return(n?'L':'M')+X.toFixed(2)+' '+(-Y).toFixed(2)}).join(' ');
    const n=parseInt(s.c.slice(1),16);
    out.getPage(i).drawSvgPath(d,{x:0,y:0,borderColor:rgb((n>>16)/255,(n>>8&255)/255,(n&255)/255),borderWidth:s.w,borderOpacity:s.hl?.35:s.k==='pencil'?.65:1,borderLineCap:1});
   }
  }
  const file=new File([await out.save()],doc.name+'.pdf',{type:'application/pdf'});
  if(/iPad|iPhone|Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1&&navigator.canShare?.({files:[file]}))return await navigator.share({files:[file]});
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }catch(e){if(e.name!=='AbortError')alert('Export failed. Encrypted PDFs cannot be exported. '+e.message)}
};
init();if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');

const ICONS={back:'M15 5l-7 7 7 7',undo:'M9 7L4 12l5 5M4 12h11a5 5 0 010 10',redo:'M15 7l5 5-5 5M20 12H9a5 5 0 000 10',plus:'M12 5v14M5 12h14',minus:'M11 4a7 7 0 100 14 7 7 0 000-14M16 16l5 5M8 11h6',zoom:'M11 4a7 7 0 100 14 7 7 0 000-14M16 16l5 5M8 11h6M11 8v6',share:'M12 15V3M7 8l5-5 5 5M5 13v8h14v-8',pen:'M4 20l4-1L20 7l-3-3L5 16z',hl:'M9 15l-3 3h5l1-1M9 15l8-11 4 3-9 10zM4 21h16',er:'M8 19l-5-5L14 3l7 7-9 9zM8 19h13',finger:'M9 12V4a2 2 0 014 0v7l6 2v4l-2 5h-7l-5-7 2-2z'};
document.querySelectorAll('[data-i]').forEach(b=>b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+ICONS[b.dataset.i]+'"/></svg>');

const flush=()=>{if(!viewer.hidden&&pages.length){doc.last=current();persist()}};
addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});

function fit(){if(!viewer.hidden)viewer.style.paddingTop=$('.bars').offsetHeight+16+'px'}
addEventListener('resize',fit);
$('#del').onclick=()=>{if(!sel)return;const {p,set}=sel,before=doc.strokes[p.i];doc.strokes[p.i]=before.filter(s=>!set.includes(s));unselect();commit(p,before)};
const panel=$('#panel');let thumbs,job=0;
function closePanel(){panel.hidden=true;panel.textContent='';thumbs?.disconnect();job++}
$('#back').addEventListener('click',()=>{closePanel();unselect()});
function openPanel(kind){const same=!panel.hidden&&panel.dataset.k===kind;closePanel();if(same)return false;panel.dataset.k=kind;panel.hidden=false;panel.style.top=viewer.getBoundingClientRect().top+viewer.clientTop+parseFloat(viewer.style.paddingTop)+'px';return true}
$('#pages').onclick=()=>{
 if(!openPanel('pages'))return;const mine=job;
 thumbs=new IntersectionObserver(es=>es.forEach(async e=>{const el=e.target;if(!e.isIntersecting||el.done||!pdf)return;el.done=true;const pg=await pdf.getPage(+el.dataset.n),v=pg.getViewport({scale:110/pg.getViewport({scale:1}).width}),c=document.createElement('canvas');if(mine!==job)return;c.width=v.width;c.height=v.height;el.prepend(c);pg.render({canvasContext:c.getContext('2d'),viewport:v})}),{root:panel,rootMargin:'300px'});
 const now=current();
 for(let i=0;i<pages.length;i++){const b=document.createElement('button');b.className='mini'+(i===now?' on':'');b.dataset.n=i+1;b.append(String(i+1));b.onclick=()=>{go(i);closePanel()};const w=document.createElement('div');w.className='thumb';w.append(b,ribbon(i));panel.append(w);thumbs.observe(b)}
 panel.children[now]?.scrollIntoView({block:'center'});
};
function mark(pg,g,k){
 if(!find)return;const v=pg.getViewport({scale:k});
 pg.getTextContent().then(t=>{g.save();g.setTransform(1,0,0,1,0,0);g.fillStyle='rgba(255,210,0,.35)';for(const i of t.items)if(i.str.toLowerCase().includes(find)){const m=pdfjsLib.Util.transform(v.transform,i.transform);g.fillRect(m[4],m[5]-i.height*k,i.width*k,i.height*k*1.2)}g.restore()});
}
$('#find').onclick=()=>{
 if(!openPanel('find'))return;
 const q=document.createElement('input'),info=document.createElement('p'),out=document.createElement('div');q.type='search';q.placeholder='Search this book';panel.append(q,info,out);q.focus();
 if(!pdf){info.textContent='Search works in PDF books only.';return}
 q.onchange=async()=>{
  const term=q.value.trim().toLowerCase(),mine=++job;out.textContent='';find=term;if(!term)return;
  let hits=0,text=0;
  for(let n=1;n<=pdf.numPages&&hits<200;n++){
   const t=(await (await pdf.getPage(n)).getTextContent()).items.map(i=>i.str).join(' ').replace(/\s+/g,' ');if(mine!==job)return;
   text+=t.length;const at=t.toLowerCase().indexOf(term);info.textContent='Searching page '+n+' of '+pdf.numPages;
   if(at<0)continue;hits++;const b=document.createElement('button');b.className='hit';b.textContent='Page '+n+': '+t.slice(Math.max(0,at-25),at+45);
   b.onclick=()=>{pages.forEach(clear);go(n-1);pages.forEach(p=>{const r=p.el.getBoundingClientRect();if(r.bottom>-600&&r.top<innerHeight+600)render(p)})};out.append(b);
  }
  info.textContent=hits?hits+(hits>=200?'+':'')+' matching pages':text?'No matches.':'This book has no searchable text. It is probably a scan.';
 };
};
const sb=$('#sb');let hide,drag=false;
function bar(){const r=viewer.getBoundingClientRect(),m=viewer.scrollHeight-viewer.clientHeight;if(viewer.hidden||m<=0)return;sb.hidden=false;sb.style.top=r.top+(r.height-56)*viewer.scrollTop/m+'px';clearTimeout(hide);if(!drag)hide=setTimeout(()=>sb.hidden=true,2000)}
viewer.addEventListener('scroll',bar);
sb.onpointerdown=e=>{drag=true;sb.setPointerCapture(e.pointerId);bar()};
sb.onpointermove=e=>{if(!drag)return;const r=viewer.getBoundingClientRect();viewer.scrollTop=(e.clientY-r.top-28)/(r.height-56)*(viewer.scrollHeight-viewer.clientHeight)};
sb.onpointerup=sb.onpointercancel=()=>{drag=false;bar()};
$('#back').addEventListener('click',()=>sb.hidden=true);
Object.assign(ICONS,{pages:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',find:'M11 4a7 7 0 100 14 7 7 0 000-14M16 16l5 5',fountain:'M12 3l6 9-4 8h-4l-4-8zM12 3v9',pencil:'M4 20l2-6L16 4l4 4-10 10zM14 6l4 4',lasso:'M12 4c5 0 9 2 9 6s-4 6-9 6-9-2-9-6 4-6 9-6M7 15c-2 2 0 4-2 6',trash:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14'});
document.querySelectorAll('[data-i]').forEach(b=>b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+ICONS[b.dataset.i]+'"/></svg>');

function ribbon(i,after){const r=document.createElement('button'),set=()=>{const on=(doc.marks||[]).includes(i);r.className='mark'+(on?' lit':'');r.ariaLabel=on?'Bookmarked. Tap to remove':'Bookmark page'};
 r.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';set();
 r.onclick=()=>{const m=doc.marks||[];doc.marks=m.includes(i)?m.filter(x=>x!==i):[...m,i].sort((a,b)=>a-b);persist();set();after?.()};return r}
function showMarks(){panel.textContent='';const m=doc.marks||[];if(!m.length)panel.textContent='No bookmarks yet. Open page previews and tap a ribbon.';
 for(const i of m){const w=document.createElement('div'),b=document.createElement('button');w.className='thumb';b.className='mini';b.append('Page '+(i+1));b.onclick=()=>{go(i);closePanel()};w.append(b,ribbon(i,showMarks));panel.append(w);if(pdf)preview(b,i)}}
async function preview(el,i){const mine=job,pg=await pdf.getPage(i+1),v=pg.getViewport({scale:180/pg.getViewport({scale:1}).width}),c=document.createElement('canvas');if(mine!==job||!el.isConnected)return;c.width=v.width;c.height=v.height;el.prepend(c);pg.render({canvasContext:c.getContext('2d'),viewport:v})}
$('#marks').onclick=()=>{if(openPanel('marks'))showMarks()};
function swatch(){$('#sw').style.background=$('#color').value}
for(const c of ['#111111','#1446a0','#0a7cff','#00a67e','#e5243b','#ff7a00','#8b3fd9','#ff4fa3','#ffd400','#7ee081','#7fdcff','#ffffff']){const b=document.createElement('button');b.style.background=c;b.ariaLabel=c;b.onclick=()=>{$('#color').value=c;swatch();$('#colors').hidden=true};$('#colors').prepend(b)}
$('#color').oninput=swatch;swatch();
$('#sw').onclick=()=>{$('#pop').hidden=true;$('#colors').hidden=!$('#colors').hidden;place($('#colors'),$('#sw'))};
function place(el,btn){if(el.hidden)return;const r=btn.getBoundingClientRect(),w=el.offsetWidth;el.style.top=r.bottom+10+'px';el.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px'}
$('#size').oninput=e=>{sizes[tool]=+e.target.value;$('#pct').textContent=e.target.value+'%';dot()};
function dot(){const d=$('#dot'),v=+$('#size').value;d.style.width=d.style.height=v+'%';d.style.background=tool==='er'?'#bbb':$('#color').value}
viewer.addEventListener('pointerdown',e=>{if($('#pop').hidden&&$('#colors').hidden)return;$('#pop').hidden=$('#colors').hidden=true;e.stopPropagation();e.preventDefault()},true);
const num=$('#sbn');
new MutationObserver(()=>num.hidden=sb.hidden).observe(sb,{attributes:true,attributeFilter:['hidden']});
viewer.addEventListener('scroll',()=>{num.style.top=parseFloat(sb.style.top)+14+'px';num.textContent=(current()+1)+' / '+pages.length});
$('#back').addEventListener('click',()=>$('#pop').hidden=$('#colors').hidden=true);
Object.assign(ICONS,{marks:'M6 3h12v18l-6-4-6 4z',laser:'M4 20L14 10M17 3v3M21 7h-3M20 3l-2 2M13 9l2 2'});
document.querySelectorAll('[data-i]').forEach(b=>b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+ICONS[b.dataset.i]+'"/></svg>');

let pinch=null,penDown=false;
for(const t of ['pointerdown','pointerup','pointercancel'])addEventListener(t,e=>{if(e.pointerType==='pen')penDown=t==='pointerdown'},true);
const spread=t=>({d:Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY),x:(t[0].clientX+t[1].clientX)/2,y:(t[0].clientY+t[1].clientY)/2});
viewer.addEventListener('touchstart',e=>{
 if(e.touches.length!==2||penDown||!pages.length)return;
 pages.forEach(p=>p.abort());const a=spread(e.touches);
 const i=pages.findIndex(p=>p.el.getBoundingClientRect().bottom>a.y),n=i<0?pages.length-1:i,r=pages[n].el.getBoundingClientRect();
 const near=pages.slice(Math.max(0,n-3),n+4);
 for(const p of near){const q=p.el.getBoundingClientRect();p.el.style.transformOrigin=(a.x-q.left)+'px '+(a.y-q.top)+'px'}
 pinch={d:a.d,x:a.x,y:a.y,f:1,n,fx:(a.x-r.left)/r.width,fy:(a.y-r.top)/r.height,near};
},{passive:true});
viewer.addEventListener('touchmove',e=>{
 if(!pinch||e.touches.length<2)return;e.preventDefault();const a=spread(e.touches);
 pinch.f=Math.max(.5/zoom,Math.min(4/zoom,a.d/pinch.d));pinch.mx=a.x;pinch.my=a.y;
 for(const p of pinch.near)p.el.style.transform='translate('+(a.x-pinch.x)+'px,'+(a.y-pinch.y)+'px) scale('+pinch.f+')';
},{passive:false});
async function pinchEnd(e){
 if(!pinch||e.touches.length>1)return;const g=pinch;pinch=null;
 zoom*=g.f;await layout();const el=pages[g.n].el,r=viewer.getBoundingClientRect();
 viewer.scrollTop=el.offsetTop+g.fy*el.offsetHeight-((g.my??g.y)-r.top);
 viewer.scrollLeft=el.offsetLeft+g.fx*el.offsetWidth-((g.mx??g.x)-r.left);
}
viewer.addEventListener('touchend',pinchEnd);viewer.addEventListener('touchcancel',pinchEnd);
