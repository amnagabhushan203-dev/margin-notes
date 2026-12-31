const h=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const btn=(x,f,c)=>{const b=h('button',c,x);b.onclick=f;return b};
const ls=(k,v)=>{try{if(v===undefined)return localStorage[k];localStorage[k]=v}catch{}};
const importPdf=$('#file').onchange;let view='home',all=false;
$('#library').innerHTML=`<div id="drawer" hidden></div><section class="content">
<div class="top"><button id="menu" aria-label="Menu">☰</button><h1>Note<em>’em</em><small>Capture • Organise • Study</small></h1><button id="theme" aria-label="Light or dark">☀︎ / ☾</button></div>
<h2 id="hello"></h2><input type="search" id="search" placeholder="Search your notes…">
<div id="quick"></div><div id="list"></div></section><details id="new" hidden></details>
<input type="file" id="file" accept="application/pdf" multiple hidden><input type="file" id="img" accept="image/*" hidden><nav id="nav"></nav>`;
$('#file').onchange=importPdf;$('#search').oninput=()=>list();
const nb=type=>create({name:'Note '+new Date().toLocaleDateString(),type,count:1});
for(const [t,f] of [['📝\nNew Note',()=>nb('ruled')],['📕\nImport PDF',()=>$('#file').click()],['🖼️\nImport Image',()=>pickImage(true)],['🗂️\nGrid Note',()=>nb('grid')]])$('#quick').append(btn(t,f));
const go2=v=>{view=v;$('#drawer').hidden=true;list()};
$('#menu').onclick=()=>$('#drawer').hidden=!$('#drawer').hidden;
for(const [t,v] of [['⌂ Home','home'],['▦ Browse','all'],['☑ To-Dos','todo'],['⚙ Settings','set']]){const b=btn(t,()=>go2(v));b.dataset.v=v;$('#nav').append(b)}
function theme(t){document.documentElement.dataset.theme=t;ls('theme',t)}
theme(ls('theme')||'dark');$('#theme').onclick=()=>theme(document.documentElement.dataset.theme==='dark'?'light':'dark');
const darkPage=on=>{document.body.classList.toggle('darkpage',on);ls('dp',on?'1':'')};darkPage(!!ls('dp'));
function card(d){
 const c=h('div','row'),o=btn('',()=>d.deleted?alert('Restore it first.'):open(d),'open'),img=h(d.thumb?'img':'div','cover');
 if(d.thumb)img.src=d.thumb;o.append(img,d.name);
 const m=h('details'),box=h('div','menu');m.append(h('summary',null,'⋮'),box);
 const save=async()=>{await put(d);list()};
 if(d.deleted)box.append(btn('Restore',()=>{d.deleted=false;save()}),btn('Delete forever',async()=>{if(confirm('Delete permanently?')){await req(store('readwrite').delete(d.id));await req(store('readwrite','files').delete(d.id));list()}}));
 else box.append(btn(d.fav?'Unstar':'Star',()=>{d.fav=!d.fav;save()}),btn('Rename',()=>{const n=prompt('New name',d.name);if(n){d.name=n;save()}}),btn('Move to folder',()=>{const n=prompt('Folder name',d.folder||'');if(n!==null){d.folder=n.trim();save()}}),btn('Move to Trash',()=>{d.deleted=true;tabs=tabs.filter(t=>t.id!==d.id);save()}));
 c.append(o,m);return c;
}
list=async function(){
 const every=(await req(store('readonly').getAll())).sort((a,b)=>b.id-a.id),live=every.filter(d=>!d.deleted),q=$('#search').value.toLowerCase();
 const folders=[...new Set(live.map(d=>d.folder).filter(Boolean))],dr=$('#drawer'),out=$('#list');dr.textContent='';out.textContent='';
 dr.append(btn('All notes',()=>go2('all')),btn('★ Favourites',()=>go2('fav')),...folders.map(f=>btn('📁 '+f,()=>go2('f:'+f))),btn('🗑 Trash',()=>go2('trash')),h('hr'),btn('Help & support',()=>alert('Tap a tool twice for its options. Use ⋯ to add images and tables. Export important notes as backup.')),btn('Settings',()=>go2('set')));
 document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===view));
 const hr=new Date().getHours();$('#hello').textContent='Good '+(hr<12?'Morning':hr<17?'Afternoon':'Evening')+'! 👋';
 $('#hello').hidden=$('#quick').hidden=view!=='home';
 const grid=(title,a)=>{const g=h('div','grid');a.forEach(d=>g.append(card(d)));out.append(h('h3',null,title),a.length?g:h('p',null,'Nothing here yet.'))};
 if(q)return grid('Results',live.filter(d=>d.name.toLowerCase().includes(q)));
 if(view==='set'){out.append(h('h3',null,'Settings'),btn('Light / dark theme',()=>$('#theme').click(),'wide'),btn('Toggle dark reading pages',()=>darkPage(!ls('dp')),'wide'));return}
 if(view==='todo'){let t=[];try{t=JSON.parse(ls('todo')||'[]')}catch{}const save=()=>{ls('todo',JSON.stringify(t));list()};
  out.append(h('h3',null,'To-Dos'),btn('+ Add task',()=>{const n=prompt('Task');if(n){t.push(n);save()}},'wide'),...t.map((x,i)=>btn('○ '+x,()=>{t.splice(i,1);save()},'wide')));return}
 if(view==='trash')return grid('Trash',every.filter(d=>d.deleted));
 if(view==='fav')return grid('Favourites',live.filter(d=>d.fav));
 if(view.startsWith('f:'))return grid(view.slice(2),live.filter(d=>d.folder===view.slice(2)));
 if(view==='home'){
  {const r=h('div','books');folders.forEach((f,i)=>{const b=btn('📁 '+f+' · '+live.filter(d=>d.folder===f).length,()=>go2('f:'+f));b.style.borderBottomColor=['#a080f8','#6c9cff','#86d993','#f5c46b'][i%4];r.append(b)});if(!folders.length)r.append(btn('📁 + New folder',()=>alert('Tap ⋮ on a note, then Move to folder.')));out.append(h('h3',null,'Your Notebooks'),r)}
  const rec=[...live].sort((a,b)=>(b.used||b.id)-(a.used||a.id));grid('Recent',rec.slice(0,all?12:3));
  if(rec.length>3)out.append(btn(all?'Show less':'Show more',()=>{all=!all;list()},'wide'));
 }
 grid('All notes',live);
};
function place2(s){const i=current(),p=pages[i],before=doc.strokes[i]||[];doc.strokes[i]=[...before,...s(p)];commit(p,before);paint(p)}
function pickImage(isNew){const f=$('#img');f.onchange=()=>{const file=f.files[0];f.value='';if(!file)return;const u=URL.createObjectURL(file),im=new Image();
 im.onload=async()=>{const k=Math.min(1,1400/im.width),c=h('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
  const src=c.toDataURL('image/jpeg',.85),mk=(W,H)=>{const w=Math.min(W*.8,c.width),hh=Math.min(w*c.height/c.width,H*.8),ww=hh*c.width/c.height,x=(W-ww)/2,y=60;return{img:src,c:'#000000',w:0,p:[[x,y],[x+ww,y],[x+ww,y+hh],[x,y+hh]]}};
  if(isNew)create({name:file.name,type:'blank',count:1,strokes:[[mk(...A4)]]});else place2(p=>[mk(p.w,p.h)])};im.src=u};f.click()}
function addTable(){const r=+prompt('Number of rows',3),c=+prompt('Number of columns',3);if(!(r>0&&c>0&&r<=30&&c<=12))return;
 place2(p=>{const W=p.w*.8,x=p.w*.1,y=60,H=r*28,L=(a,b)=>({c:'#222222',w:1,k:'pen',p:[a,b]});return[...Array.from({length:r+1},(_,i)=>L([x,y+i*28],[x+W,y+i*28])),...Array.from({length:c+1},(_,i)=>L([x+i*W/c,y],[x+i*W/c,y+H]))]})}
const leftBar=$('#tools .pill'),more=h('details'),mm=h('div','menu');
more.append(h('summary',null,'⋮'),mm);const act=(t,f)=>mm.append(btn(t,()=>{more.open=false;f()}));
act('Add image',()=>pickImage());act('Add table',addTable);act('Dark reading mode',()=>darkPage(!ls('dp')));act('Page strip',()=>{const s=$('#strip');s.hidden=!s.hidden;strip()});
leftBar.append(more);$('#tools .pill:last-child').append(btn('🖼️',()=>pickImage()));
const st=h('div');st.id='strip';st.hidden=true;new MutationObserver(()=>{st.hidden=$('#tools').hidden;if(!st.hidden)setTimeout(strip,700)}).observe($('#tools'),{attributes:true,attributeFilter:['hidden']});document.body.append(st);
function strip(){if(st.hidden)return;st.textContent='';const now=current(),from=Math.max(0,now-30);
 for(let i=from;i<Math.min(pages.length,now+31);i++){const b=btn('',()=>{go(i);st.querySelector('.on')?.classList.remove('on');b.classList.add('on')},i===now?'on':'');b.append(String(i+1));st.append(b);if(pdf)preview(b,i)}
 st.querySelector('.on')?.scrollIntoView({inline:'center'})}
let wait;viewer.addEventListener('scroll',()=>{clearTimeout(wait);wait=setTimeout(()=>{if(!st.querySelector('.on')||st.querySelector('.on').textContent!=current()+1)strip()},600)});
$('#back').addEventListener('click',()=>st.hidden=true);
const op=h('div');op.id='opts';$('#pop').append(op);
const O={ps:100,stab:20,flat:false,line:false,hlOnly:false,spot:false,dur:1};
function toggle(k,t){const b=btn(t+(O[k]?' ✓':''),()=>{O[k]=!O[k];options()},O[k]?'on':'');return b}
function range(k,t,max){const l=h('label',null,t+' '+O[k]),r=h('input');r.type='range';r.min=k==='dur'?1:0;r.max=max;r.value=O[k];r.oninput=()=>{O[k]=+r.value;l.firstChild.textContent=t+' '+r.value};l.append(r);return l}
function options(){op.textContent='';op.append(h('b',null,{pen:'Ballpoint',fountain:'Fountain',pencil:'Pencil',hl:'Highlighter',er:'Eraser',laser:'Laser'}[tool]||''));
 if(tool==='fountain')op.append(range('ps','Pressure %',100));
 if(tool==='fountain'||tool==='pen'||tool==='pencil')op.append(range('stab','Stability %',80));
 if(tool==='hl')op.append(toggle('flat','Flat tip'),toggle('line','Straight line'));
 if(tool==='er'){const m=$('#emode');for(const [v,t] of [['free','Pixel'],['stroke','Stroke']])op.append(btn(t,()=>{m.value=v;options()},m.value===v?'on':''));op.append(toggle('hlOnly','Highlighter only'),btn('Clear current page',()=>{if(!confirm('Clear all marks on this page?'))return;const i=current(),b=doc.strokes[i]||[];doc.strokes[i]=[];commit(pages[i],b);paint(pages[i])}))}
 if(tool==='laser')op.append(toggle('spot','Spot laser'),range('dur','Seconds',5));
}
new MutationObserver(()=>{if(!$('#pop').hidden)options()}).observe($('#pop'),{attributes:true,attributeFilter:['hidden']});
if(db)list();
