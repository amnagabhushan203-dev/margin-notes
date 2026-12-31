const $=s=>document.querySelector(s), viewer=$('#viewer'), A4=[595,842];
pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
let db,doc,pdf,tool='pen',zoom=1,finger=false,undo=[],redo=[],io,pages=[];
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
let cat=null,tabs=[];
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
 const n=$('#tabs');n.textContent='';
 for(const t of tabs){
  const w=document.createElement('div');w.className='tab'+(t.id===doc.id?' cur':'');
  const x=document.createElement('button'),b=document.createElement('button');x.textContent='×';x.ariaLabel='Close';b.textContent=t.name;
  b.onclick=()=>switchTo(t.id);
  x.onclick=()=>{const i=tabs.indexOf(t);tabs.splice(i,1);if(t.id!==doc.id)return drawTabs();tabs.length?switchTo(tabs[Math.max(0,i-1)].id):$('#back').onclick()};
  w.append(x,b);n.append(w);
 }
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
 pages=[];doc=d;if(!tabs.some(t=>t.id===d.id))tabs.push({id:d.id,name:d.name});drawTabs();undo=[];redo=[];zoom=1;show(true);$('#add').hidden=d.type==='pdf';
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
 if(pg){p.task=pg.render({canvasContext:g,viewport:pg.getViewport({scale:k})});p.task.promise.catch(()=>{})}
 else{g.scale(k,k);g.strokeStyle='#c5d3e6';g.beginPath();for(const [a,b,c,d] of rules(doc.type,p.w,p.h)){g.moveTo(a,b);g.lineTo(c,d)}g.stroke()}
 p.ready=true;paint(p);
}
function paint(p){
 if(!p.live)return;const g=p.ink.getContext('2d'),k=p.ink.width/p.w;
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,p.ink.width,p.ink.height);g.setTransform(k,0,0,k,0,0);g.lineCap=g.lineJoin='round';
 for(const s of doc.strokes[p.i]||[]){g.globalAlpha=s.hl?.35:1;g.strokeStyle=s.c;g.lineWidth=s.w;g.beginPath();s.p.forEach(([x,y],n)=>n?g.lineTo(x,y):g.moveTo(x,y));if(s.p.length<2)g.lineTo(s.p[0][0]+.1,s.p[0][1]);g.stroke()}
}
function segDist([x,y],[ax,ay],[bx,by]){const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-ax-t*dx,y-ay-t*dy)}
function bind(p){
 let id=null,before,stroke,pan;
 const pt=e=>{const r=p.ink.getBoundingClientRect();return[(e.clientX-r.left)/p.s,(e.clientY-r.top)/p.s]};
 const erase=q=>{const a=doc.strokes[p.i],b=a.filter(s=>!s.p.some((v,n)=>segDist(q,v,s.p[n+1]||v)<8+s.w/2));if(b.length<a.length){doc.strokes[p.i]=b;paint(p)}};
 p.ink.onpointerdown=e=>{
  if(!p.ready)return;
  if(id!==null){if(e.pointerType!=='pen')return;pan=null}
  id=e.pointerId;p.ink.setPointerCapture(id);
  if(e.pointerType==='touch'&&!finger){pan=[e.clientX,e.clientY];return}
  pan=null;before=(doc.strokes[p.i]||[]).slice();doc.strokes[p.i]=before.slice();
  if(tool==='er')return erase(pt(e));
  stroke={c:$('#color').value,w:$('#size').value*(tool==='hl'?7:1),hl:tool==='hl',p:[pt(e)]};
  doc.strokes[p.i].push(stroke);paint(p);
 };
 p.ink.onpointermove=e=>{
  if(e.pointerId!==id)return;
  if(pan){viewer.scrollBy(pan[0]-e.clientX,pan[1]-e.clientY);pan=[e.clientX,e.clientY];return}
  if(tool==='er')return erase(pt(e));
  for(const c of (e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]))stroke.p.push(pt(c));
  paint(p);
 };
 p.ink.onpointerup=p.ink.onpointercancel=p.ink.onlostpointercapture=e=>{
  if(e.pointerId!==id)return;id=null;if(pan){pan=null;return}
  const after=doc.strokes[p.i];
  if(after.length!==before.length){undo.push({i:p.i,before,after});redo=[];persist()}
 };
}
function step(from,to,key){const a=from.pop();if(!a)return;to.push(a);doc.strokes[a.i]=a[key];paint(pages[a.i]);persist()}
$('#undo').onclick=()=>step(undo,redo,'before');$('#redo').onclick=()=>step(redo,undo,'after');
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{
 tool=b.dataset.t;document.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b));
 if(tool!=='er')$('#color').value=tool==='hl'?'#ffd400':'#1446a0';
});
$('#finger').onclick=e=>{finger=!finger;e.target.classList.toggle('on',finger)};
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
   const v=pdf?(await pdf.getPage(i+1)).getViewport({scale:1}):null;
   for(const s of doc.strokes[i]||[]){
    const q=s.p.length<2?[s.p[0],[s.p[0][0]+.1,s.p[0][1]]]:s.p;
    const d=q.map(([x,y],n)=>{const [X,Y]=v?v.convertToPdfPoint(x,y):[x,842-y];return(n?'L':'M')+X.toFixed(2)+' '+(-Y).toFixed(2)}).join(' ');
    const n=parseInt(s.c.slice(1),16);
    out.getPage(i).drawSvgPath(d,{x:0,y:0,borderColor:rgb((n>>16)/255,(n>>8&255)/255,(n&255)/255),borderWidth:s.w,borderOpacity:s.hl?.35:1,borderLineCap:1});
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
