'use strict';
const STAGES=[
 {k:'new',n:'חדש',c:'#64748b'},
 {k:'sent',n:'נשלחה פנייה',c:'#2563eb'},
 {k:'talked',n:'שוחחנו',c:'#7c3aed'},
 {k:'offer',n:'נשלחו חומרים / הצעה',c:'#d97706'},
 {k:'won',n:'נסגרה הופעה',c:'#16a34a'},
 {k:'lost',n:'לא רלוונטי',c:'#9ca3af'}
];
const TYPES=['מתנ"ס','עירייה','מועצה אזורית','מועצה מקומית','קיבוץ / מושב','מרכז גמלאים','בית אבות / דיור מוגן','ספרייה','אחר'];
const SHOWS=['שירים אחרי הגשם','הכל זהב','שירה בציבור'];
const FOLLOW_DAYS=10;
const LS='crm.leads',LSD='crm.deleted',LSU='crm.showsUpdated';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>dstr(new Date());
const plus=n=>{const d=new Date();d.setDate(d.getDate()+n);return dstr(d)};
const fmt=s=>s?s.split('-').reverse().slice(0,2).join('.'):'';
const stageOf=k=>STAGES.find(s=>s.k===k)||STAGES[0];
const closed=l=>l.stage==='won'||l.stage==='lost';

const LSS='crm.shows';
const SENT={none:'לא נשלחו חומרים',text:'חומר כתוב',video:'וידאו',both:'וידאו + חומר כתוב'};
function loadShows(){try{const v=JSON.parse(localStorage.getItem(LSS));if(Array.isArray(v)&&v.length)return v}catch{}return SHOWS.slice()}
let shows=loadShows();
const LSP='crm.partners';
function loadPartners(){try{const v=JSON.parse(localStorage.getItem(LSP));if(v&&typeof v==='object'&&!Array.isArray(v))return v}catch{}return {}}
let partners=loadPartners();
const LSD2='crm.sdata';
function loadS(){try{const v=JSON.parse(localStorage.getItem(LSD2));if(v&&typeof v==='object'&&!Array.isArray(v))return v}catch{}return {}}
let sdata=loadS();
const uid=()=>'e'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
function sd(n){if(!sdata[n])sdata[n]={u:0,log:[],tasks:[]};if(!sdata[n].qs)sdata[n].qs=[];return sdata[n]}
function saveSLocal(){try{localStorage.setItem(LSD2,JSON.stringify(sdata))}catch{}}
function migrateQs(){
  let ch=false;
  Object.keys(sdata).forEach(k=>{const d=sdata[k];if(k[0]!=='@'||!d||!Array.isArray(d.qs)||!d.qs.length)return;
    const lines=d.qs.slice().reverse().map(q=>'• '+q.text+(q.done?(q.answer?' — תשובה: '+q.answer:' (נשאלה)'):' (טרם נשאלה)'));
    d.notes=((d.notes?d.notes+'\n\n':'')+'שאלות:\n'+lines.join('\n')).trim();d.qs=[];d.u=Date.now();ch=true});
  if(ch)saveSLocal();return ch;
}
function saveS(n){sd(n).u=Date.now();saveSLocal();notify()}
const allPartners=()=>[...new Set(Object.values(partners).flatMap(splitP))];
const ideaNote=()=>sd('#ideas').note||'';
const isDoneLine=x=>/^\s*(✓|✔|\[x\])/i.test(x);
function ideaLines(){return ideaNote().split('\n').map((text,i)=>({i,text})).filter(x=>x.text.trim())}
function ideasFor(p){return ideaLines().filter(x=>x.text.includes('@'+p)&&cleanLine(x.text))}
const cleanLine=t=>allPartners().reduce((a,p)=>a.split('@'+p).join(''),t).replace(/\s{2,}/g,' ').trim();
const stripTag=(x,p)=>x.replace('@'+p,'').replace(/\s{2,}/g,' ').trim();
let ideaT=0;
function flushIdea(){if(ideaT){clearTimeout(ideaT);ideaT=0;saveS('#ideas')}}
function migrateIdeas(){
  const d=sd('#ideas');if(!d.items||!d.items.length)return false;
  const lines=d.items.slice().reverse().map(i=>(i.done?'✓ ':'')+i.text+(i.partner?' @'+i.partner:''));
  d.note=((d.note?d.note.replace(/\s+$/,'')+'\n':'')+lines.join('\n'));d.items=[];d.u=Date.now();saveSLocal();return true;
}
function ideasStore(){const d=sd('#ideas');if(!d.items)d.items=[];return d.items}
const splitP=x=>String(x||'').split(/[,،]/).map(y=>y.trim()).filter(Boolean);
function showNames(){const a=[...shows];leads.forEach(l=>Object.keys(shOf(l)).forEach(n=>{if(!a.includes(n))a.push(n)}));return a}
function saveShows(){showsUpdated=Date.now();try{localStorage.setItem(LSS,JSON.stringify(shows));localStorage.setItem(LSP,JSON.stringify(partners));localStorage.setItem(LSU,String(showsUpdated))}catch{}notify()}
const blankSh=()=>({talked:false,sent:'none',date:'',price:'',pnote:''});
function shOf(l){if(l.shows)return l.shows;const o={};(l.interest||[]).forEach(n=>o[n]=blankSh());return o}
const money=p=>p===''||p==null||isNaN(+p)?'':(+p).toLocaleString('he-IL')+' ₪ + מע״מ';
function shLine(n,o){
  const parts=[];
  if(o.talked)parts.push('שוחחנו');
  if(o.sent&&o.sent!=='none')parts.push('נשלח: '+SENT[o.sent]+(o.date?' ('+fmt(o.date)+')':''));
  const m=money(o.price);if(m)parts.push('מחיר: '+m+(o.pnote?' ('+o.pnote+')':''));
  return {n,parts};
}
let editing=null,pboxOpen=false;const expandedP=new Set(),jAll=new Set(),ldOpen=new Set();
let view=['show','partner','dir'].includes(localStorage.getItem('crm.view'))?localStorage.getItem('crm.view'):'contact';
const expanded=new Set();
let leads=[],filterStage=null,openId=null,dueOnly=false;
let deleted={};try{deleted=JSON.parse(localStorage.getItem(LSD))||{}}catch{}
let showsUpdated=+localStorage.getItem(LSU)||0;
let dir=[];try{dir=JSON.parse(localStorage.getItem('crm.dir'))||[]}catch{}
let dirSort={k:'city',d:1};try{dirSort=JSON.parse(localStorage.getItem('crm.dirsort'))||dirSort}catch{}
let hideIrr=localStorage.getItem('crm.dirhide')==='1';
const saveDir=()=>{try{localStorage.setItem('crm.dir',JSON.stringify(dir))}catch{}};
const listeners=[];const notify=()=>listeners.forEach(f=>{try{f()}catch{}});

function loadLocal(){try{return JSON.parse(localStorage.getItem(LS)||'[]')}catch{return[]}}
function saveLocal(){try{localStorage.setItem(LS,JSON.stringify(leads));localStorage.setItem(LSD,JSON.stringify(deleted))}catch{}}
function setStatus(){}
function persist(l){
  l.updated=Date.now();
  const i=leads.findIndex(x=>x.id===l.id);
  if(i>=0)leads[i]=l;else leads.push(l);
  delete deleted[l.id];
  saveLocal();render();notify();
}
function remove(id){
  leads=leads.filter(x=>x.id!==id);deleted[id]=Date.now();
  saveLocal();render();notify();
}
function newLead(o){
  return Object.assign({id:'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:'',org:'',city:'',type:'מתנ"ס',role:'רכז/ת תרבות',phone:'',email:'',stage:'new',interest:[],next:'',notes:'',log:[],created:Date.now()},o||{});
}
function addLog(l,text,show){const e={t:Date.now(),text};if(show)e.show=show;l.log=[e,...(l.log||[])].slice(0,80)}

function visible(){
  const q=$('#q').value.trim().toLowerCase(),due=dueOnly,t=today();
  return leads.filter(l=>{
    if(filterStage&&l.stage!==filterStage)return false;
    if(due&&!(l.next&&l.next<=t&&!closed(l)))return false;
    if(q&&![l.name,l.org,l.city,l.notes,l.phone,l.type,Object.keys(shOf(l)).join(' ')].join(' ').toLowerCase().includes(q))return false;
    return true;
  }).sort((a,b)=>{
    const da=a.next&&!closed(a)?a.next:'9999',db_=b.next&&!closed(b)?b.next:'9999';
    return da<db_?-1:da>db_?1:(b.updated||0)-(a.updated||0);
  });
}

const clone=o=>JSON.parse(JSON.stringify(o));
const newTask=(text,show,due)=>({id:'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),text,show:show||'',due:due||'',done:false,created:Date.now()});
function dueChip(d,t){
  if(!d)return '';
  const cls=d<t?'late':d===t?'due':'';
  return `<span class="chip ${cls}">${d<t?'באיחור · ':d===t?'היום · ':''}${fmt(d)}</span>`;
}
function openTasks(){
  const out=[];
  leads.forEach(l=>{if(l.stage==='lost')return;(l.tasks||[]).forEach(k=>{if(!k.done)out.push({l,k})})});
  Object.keys(sdata).forEach(n=>(sdata[n].tasks||[]).forEach(k=>{if(!k.done)out.push({l:null,s:n,k})}));
  const key=x=>x.k.due||'9999-99';
  out.sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:(a.k.created||0)-(b.k.created||0));
  return out;
}
let tasksAll=false;
function renderTasks(){
  const box=$('#tasks'),t=today(),all=openTasks();
  if(!leads.length){box.innerHTML='';return}
  const late=all.filter(x=>x.k.due&&x.k.due<t).length,todayN=all.filter(x=>x.k.due===t).length;
  let h=`<div class="tkh"><b>משימות פתוחות · ${all.length}</b>${late?`<span class="chip late">${late} באיחור</span>`:''}${todayN?`<span class="chip due">${todayN} להיום</span>`:''}</div>`;
  if(!all.length){h+='<div class="tkempty">אין משימות פתוחות. אפשר להוסיף בכרטיס ליד, או לכתוב בהערות שורה שמתחילה במקף, למשל: - לשלוח וידאו</div>'}
  else{
    const list=tasksAll?all:all.slice(0,3);
    h+=list.map(({l,s,k})=>l?`<div class="tk"><input type="checkbox" class="tcb" data-l="${l.id}" data-t="${k.id}" aria-label="סימון כבוצע"><div class="tx" data-openlead="${l.id}"><div class="tt">${esc(k.text)}</div><div class="tm">${esc(l.name||'ללא שם')}${k.show?' · '+esc(k.show):''} ${dueChip(k.due,t)}</div></div></div>`:`<div class="tk"><input type="checkbox" class="tcb" data-s="${esc(s)}" data-t="${k.id}" aria-label="סימון כבוצע"><div class="tx" data-openshow="${esc(s)}"><div class="tt">${esc(k.text)}</div><div class="tm">שותף: ${esc(splitP(partners[s]).join(', ')||'ללא')} · ${esc(s)} ${dueChip(k.due,t)}</div></div></div>`).join('');
    if(all.length>3)h+=`<button type="button" class="btn sm tkmore" id="tkMore">${tasksAll?'הצג פחות':'הצג את כל '+all.length}</button>`;
  }
  box.innerHTML=h;
}
function toggleShowTask(n,tid,done){
  const d=sd(n),k=d.tasks.find(x=>x.id===tid);if(!k)return;
  const prev=clone(d);k.done=done;k.doneAt=done?Date.now():0;
  d.log.unshift({id:uid(),t:Date.now(),text:(done?'משימה הושלמה: ':'משימה נפתחה מחדש: ')+k.text});
  saveS(n);render();
  if(done)toast('המשימה סומנה כבוצעה',()=>{sdata[n]=prev;saveS(n);render()});
}
function toggleTask(lid,tid,done){
  const l=leads.find(x=>x.id===lid);if(!l)return;
  const prev=clone(l),k=(l.tasks||[]).find(x=>x.id===tid);if(!k)return;
  k.done=done;k.doneAt=done?Date.now():0;
  addLog(l,(done?'משימה הושלמה: ':'משימה נפתחה מחדש: ')+k.text);
  persist(l);
  if(done)toast('המשימה סומנה כבוצעה',()=>persist(prev));
}
function tasksEditHtml(l,isNew){
  const t=today(),opts=[...new Set([...shows,...Object.keys(shOf(l))])];
  const list=(l.tasks||[]).map(k=>`<div class="etk"><label><input type="checkbox" class="etc" data-t="${k.id}"${k.done?' checked':''}> <span class="${k.done?'dn':''}">${esc(k.text)}${k.show?' · '+esc(k.show):''}</span></label>${k.due&&!k.done?dueChip(k.due,t):''}<button type="button" class="btn sm danger" data-deltask="${k.id}" aria-label="מחיקה">✕</button></div>`).join('');
  return `<div class="qa"><div class="qrow"><input id="qaText" class="login" placeholder="משימה חדשה" aria-label="משימה חדשה"><button type="button" class="btn pri qplus" id="qaTask" aria-label="הוספת משימה">+</button></div>
  <div class="addtk2"><select id="qaShow" class="login" aria-label="על איזה מופע"><option value="">כל המופעים</option>${opts.map(n=>`<option>${esc(n)}</option>`).join('')}</select><input id="qaDue" type="date" class="login" aria-label="תאריך ליעד"></div></div>
  <h3 style="margin:12px 0 4px">משימות</h3><div id="tkBox">${list||'<div class="sub">אין משימות</div>'}</div>`;
}

function partnerBox(){
  const names=showNames(),miss=names.filter(n=>!splitP(partners[n]).length).length;
  return `<details class="pbox" id="pbox"${pboxOpen||miss===names.length?' open':''}><summary>שיוך מופעים לשותפים${miss?` <small>(${miss} ללא שותף)</small>`:''}</summary>${names.map(n=>`<label class="pbr"><span>${esc(n)}</span><input class="login" data-pshow="${esc(n)}" value="${esc(partners[n]||'')}" placeholder="שם השותף" aria-label="שותף למופע ${esc(n)}"></label>`).join('')}<div class="sub">אפשר כמה שותפים, מופרדים בפסיק.</div><button type="button" class="btn pri" data-act="pclose" style="margin-top:8px">סיום</button></details>`;
}
function partnerHtml(rows,t){return partnerBox()+'<div id="pgroups">'+partnerGroups(rows,t)+'</div>'}
function partnerGroups(rows,t){
  const names=showNames(),byP=new Map();
  names.forEach(n=>{const ps=splitP(partners[n]);(ps.length?ps:['']).forEach(p=>{if(!byP.has(p))byP.set(p,[]);byP.get(p).push(n)})});
  const order=[...byP.keys()].filter(Boolean).concat(byP.has('')?['']:[]);
  const anyP=order.some(Boolean);
  const dateOf=ts=>new Date(ts).toLocaleDateString('he-IL',{day:'numeric',month:'numeric'});
  const eShow=e=>e.show||names.find(n=>e.text.startsWith(n+': '));
  let out=anyP?'':`<div class="empty"><b>עדיין לא הוגדרו שותפים</b>כתוב למעלה ליד כל מופע את שם השותף, והמופעים יתקבצו כאן.</div>`;
  order.forEach(p=>{
    const key='p:'+p,open=expandedP.has(key);
    const seenT=new Set(),leadSet=new Set(),pshows=byP.get(p),multi=pshows.length>1;let openN=0;
    const words=p.split(/\s+/).filter(w=>w.length>=3);
    const mine=k=>k.show?pshows.includes(k.show):(words.length&&words.some(w=>k.text.includes(w)));
    const lg=new Map(),sg=[];
    pshows.forEach(n=>{
      const sT=(sd(n).tasks||[]).filter(k=>!k.done);openN+=sT.length;if(sT.length)sg.push({n,tasks:sT});
    });
    rows.forEach(l=>{
      const sh=shOf(l),mn=pshows.filter(n=>sh[n]);
      const tk=(l.tasks||[]).filter(k=>!k.done&&mine(k)).filter(k=>{if(seenT.has(k.id))return false;seenT.add(k.id);return true});
      if(!mn.length&&!tk.length)return;
      leadSet.add(l.id);openN+=tk.length;
      const st=mn.map(n=>{const x=shLine(n,sh[n]);return x.parts.length?(multi?n+': ':'')+x.parts.join(' · '):''}).filter(Boolean).join(' | ');
      lg.set(l.id,{l,tks:tk,st,mn});
    });
    let qsHtml='';
    if(open){
      const K='@'+p,Ik=p?ideasFor(p):[];
      const tag=k=>multi&&k.show?`<small class="tgs">${esc(k.show)}</small>`:'';
      const tasksHtml=[...lg.values()].map(({l,tks,st,mn})=>`<div class="tgl"><div class="tgn" data-openlead="${l.id}">${esc(l.name||'ללא שם')}${st?` <small class="tgst">${esc(st)}</small>`:''}${mn&&mn.length?` <small class="tgsh">(${esc(mn.join(', '))})</small>`:''}</div>${tks.map(k=>`<label class="rtk"><input type="checkbox" class="tcb" data-l="${l.id}" data-t="${k.id}"><span>${esc(k.text)}</span>${tag(k)}${dueChip(k.due,t)}</label>`).join('')}</div>`).join('')+
        sg.map(({n,tasks})=>`<div class="tgl"><div class="tgn">כללי${multi?' · '+esc(n):''}</div>${tasks.map(k=>`<label class="rtk"><input type="checkbox" class="tcb" data-s="${esc(n)}" data-t="${k.id}"><span>${esc(k.text)}</span>${dueChip(k.due,t)}<button type="button" class="lgx" data-dst="${k.id}" data-s="${esc(n)}" aria-label="מחיקת משימה">✕</button></label>`).join('')}</div>`).join('');
      const secs={
        notes:p?`<textarea class="pnotes" rows="2" data-k="${esc(K)}" placeholder="הערות לפגישה עם ${esc(p)}" aria-label="הערות על ${esc(p)}">${esc(sd(K).notes||'')}</textarea>`:'',
        tasks:tasksHtml,
        ideas:Ik.length?`<div class="nbi" data-ideaopen="${esc(p)}" role="button" tabindex="0">${Ik.map(x=>`<div class="pidea${isDoneLine(x.text)?' dn':''}">💡 ${esc(stripTag(x.text,p))}</div>`).join('')}</div>`:''};
      const base=['notes','tasks','ideas'],sv=(sd(K).order||[]).filter(x=>base.includes(x));
      const ord=[...sv,...base.filter(x=>!sv.includes(x))].filter(x=>secs[x]);
      
      const secHtml=ord.map((x,i)=>`<div class="sec" data-sec="${x}" data-k="${esc(K)}"><button type="button" class="dh" aria-label="לחיצה ממושכת וגרירה לשינוי סדר" title="לחיצה ממושכת וגרירה"></button><div class="secb">${secs[x]}</div></div>`).join('');
      qsHtml=`<div class="pqs"><div class="nbox">
        ${secHtml}
        <div class="pq nbq"><div class="qrow"><input class="login pqi" data-qin="${esc(pshows[0])}" placeholder="משימה חדשה" aria-label="משימה חדשה"><button type="button" class="btn pri qplus" data-qadd="task" aria-label="הוספת משימה">+</button>${p?`<button type="button" class="btn qplus" data-ideanew="${esc(p)}" aria-label="רעיון חדש" title="רעיון חדש">💡</button>`:''}</div>${multi?`<div class="pqb"><select class="login pqsel" aria-label="למופע">${pshows.map(x=>`<option>${esc(x)}</option>`).join('')}</select><input type="date" class="login pqd" aria-label="תאריך ליעד"></div>`:`<input type="date" class="login pqd" hidden>`}</div></div></div>`;
    }
    const nm=esc(p||'ללא שותף'),ns=byP.get(p).length;
    const badge=openN?`<span class="tbadge">${openN===1?'משימה אחת':openN+' משימות'}</span>`:'';
    if(!open){
      out+=`<div class="crow" data-xp="${esc(key)}" role="button" tabindex="0" aria-expanded="false"><div class="cn"><div class="nm">${nm}</div><div class="meta">${ns} ${ns===1?'מופע':'מופעים'} · ${leadSet.size} לידים</div></div>${badge}<span class="cx" aria-hidden="true">▾</span></div>`;
    }else{
      out+=`<div class="pcard"><div class="pch" data-xp="${esc(key)}" role="button" tabindex="0" aria-expanded="true"><div class="cn"><div class="nm">${nm}</div><div class="meta">${byP.get(p).map(esc).join(' · ')}</div></div>${badge}<span class="cx" aria-hidden="true">▴</span></div>${qsHtml}</div>`;
    }
  });
  return out||'<div class="empty">אין לידים להצגה.</div>';
}
function renderIdeasBadge(){const b=$('#ideasBtn');if(!b)return;const n=ideaLines().filter(x=>!isDoneLine(x.text)&&cleanLine(x.text)).length;b.textContent='💡 רעיונות'+(n?' · '+n:'')}
function parseCsv(t){const rows=[];let r=[],c='',q=false;t=t.replace(/^\uFEFF/,'');for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}else if(ch==='"')q=true;else if(ch===','||ch==='\t'){r.push(c);c=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;r.push(c);c='';if(r.some(x=>x.trim()))rows.push(r);r=[]}else c+=ch}r.push(c);if(r.some(x=>x.trim()))rows.push(r);return rows}
function importDir(text){
  const rows=parseCsv(text);if(rows.length<2)return 0;
  const h=rows[0].map(x=>x.trim()),ix=n=>h.findIndex(x=>x.includes(n));
  const iC=ix('רשות')>=0?ix('רשות'):ix('ישוב'),iN=ix('מנהל')>=0?ix('מנהל'):ix('רכז'),iE=ix('דוא'),iS=ix('מקור'),iK=ix('מכיר'),iI=ix('רלוונטי'),iP=ix('טלפון אישי'),iPn=ix('הערות לנייד'),iO=ix('טלפון משרד'),iOn=ix('הערות למשרד');
  if(iC<0||iN<0)return 0;
  let n=0,up=0;const now=Date.now(),mark=v=>!!String(v||'').trim(),g=(r,i)=>i>=0?(r[i]||'').trim():'';
  rows.slice(1).forEach(r=>{
    const city=g(r,iC),name=g(r,iN);if(!city&&!name)return;
    const id='d:'+city+'|'+name,f={email:g(r,iE),src:g(r,iS),phone:g(r,iP),pnote:g(r,iPn),phoneOffice:g(r,iO),onote:g(r,iOn)},k=iK>=0&&mark(r[iK]),ir=iI>=0&&mark(r[iI]);
    const ex=dir.find(x=>x.id===id);
    if(ex){let ch=false;Object.entries(f).forEach(([a,v])=>{if(v&&!ex[a]){ex[a]=v;ch=true}});if(k&&!ex.known){ex.known=true;ch=true}if(ir&&!ex.irr){ex.irr=true;ch=true}if(ch){ex.u=now;up++}return}
    dir.push({id,city,name,...f,known:k,irr:ir,u:now});n++;
  });
  if(up)n+=up;
  if(n){saveDir();notify()}
  return n;
}
const nrm=x=>String(x||'').replace(/["'׳״\-–.,()]/g,' ').replace(/\s+/g,' ').trim();
const dg=x=>String(x||'').replace(/\D/g,'').replace(/^972/,'0');
function leadMatch(r){
  const rn=nrm(r.name),rt=rn.split(' ').filter(Boolean),re=(r.email||'').toLowerCase(),rp=dg(r.phone);
  return leads.find(l=>{
    if(re&&(l.email||'').toLowerCase()===re)return true;
    if(rp.length>=7&&dg(l.phone)===rp)return true;
    const ln=nrm(l.name),lt=ln.split(' ').filter(Boolean);if(!ln||!rn)return false;
    if(ln===rn)return rt.length>=2||nrm((l.city||'')+' '+(l.org||'')).includes(nrm(r.city));
    const [a,b]=lt.length<=rt.length?[lt,rt]:[rt,lt];
    return a.length>=2&&a.every(w=>b.includes(w));
  });
}
function autoKnown(){
  let ch=false;
  dir.forEach(r=>{const l=leadMatch(r);if(!l)return;
    if(!r.known&&!r.noauto){r.known=true;r.u=Date.now();ch=true}
    if(!r.phone&&l.phone){r.phone=l.phone;r.u=Date.now();ch=true}
    if(!r.email&&l.email){r.email=l.email;r.u=Date.now();ch=true}});
  if(ch){saveDir();notify()}
}
let cxList=[];
function ctxMatches(){
  const cs=Contacts.all(),out=[];
  dir.forEach(r=>{
    if(r.irr||r.known)return;
    const rn=nrm(r.name),rt=rn.split(' ').filter(Boolean),re=(r.email||'').toLowerCase(),ps=[dg(r.phone),dg(r.phoneOffice)].filter(x=>x.length>=7);
    let best=null;
    cs.forEach(c=>{
      let why='',strong=false;const cn=nrm(c.n),ct=cn.split(' ').filter(Boolean);
      if(re&&c.e&&c.e.toLowerCase()===re){why='מייל';strong=true}
      else if(c.t&&ps.includes(dg(c.t))){why='טלפון';strong=true}
      else if(cn&&cn===rn&&rt.length>=2){why='שם זהה';strong=true}
      else{const [a,b]=ct.length<=rt.length?[ct,rt]:[rt,ct];if(a.length>=2&&a.every(w=>b.includes(w)))why='שם דומה'}
      if(why&&(!best||(strong&&!best.strong)))best={r,c,why,strong};
    });
    if(best)out.push(best);
  });
  return out.sort((a,b)=>(b.strong-a.strong)||a.r.city.localeCompare(b.r.city,'he'));
}
function showCtx(){
  cxList=ctxMatches();
  const done=dir.filter(r=>r.known).length;
  if(!cxList.length){panel('בדיקה מול אנשי הקשר','<p class="sub">לא נמצאו רכזים נוספים באנשי הקשר שלך ('+Contacts.all().length+' אנשי קשר נבדקו).</p>','');return}
  panel('בדיקה מול אנשי הקשר',`<p class="sub">נמצאו ${cxList.length} התאמות אפשריות מתוך ${Contacts.all().length} אנשי קשר. התאמות חזקות (מייל, טלפון, שם זהה) מסומנות מראש. עבור על הרשימה וסמן רק את מי שבאמת מכיר.</p><div class="cxl">${cxList.map((m,i)=>`<label class="cxr"><input type="checkbox" class="cxck" data-i="${i}"${m.strong?' checked':''}><span><b>${esc(m.r.name)}</b> · ${esc(m.r.city)}<br><small>באנשי קשר: ${esc(m.c.n)}${m.c.t?' · <bdi dir="ltr">'+esc(m.c.t)+'</bdi>':''} · התאמה לפי ${m.why}</small></span></label>`).join('')}</div>`,'<button class="btn pri" id="cxApply">סמן "מכיר אישית" לנבחרים</button>');
}
function renderDir(){
  autoKnown();
  try{Contacts.ready()}catch{}
  const q=($('#q').value||'').trim();
  if(!dir.length){$('#list').innerHTML='<div class="empty"><b>עדיין אין רשימת רכזי תרבות</b>ייבא קובץ CSV או הדבק טבלה (עמודות: שם הרשות, מנהל/ת תרבות, דוא"ל, מקור, מכיר אישית, לא רלוונטי).<div style="margin-top:12px"><button class="btn pri" type="button" data-dirimp>ייבוא רשימה</button></div></div>';return}
  const {k,d}=dirSort,chk=k==='known'||k==='irr',key={name:'name',city:'city',src:'src',known:'known',irr:'irr'}[k]||'city';
  const rows=dir.filter(r=>!(hideIrr&&r.irr)&&(!q||(r.name+' '+r.city+' '+r.src).includes(q)));
  rows.sort((a,b)=>chk?(((b[key]?1:0)-(a[key]?1:0))*d||a.city.localeCompare(b.city,'he')):(String(a[key]||'').localeCompare(String(b[key]||''),'he',{numeric:true})*d||a.name.localeCompare(b.name,'he')));
  const cols=[['name','רכז'],['city','ישוב'],['src','מקור'],['known','מכיר אישית'],['irr','לא רלוונטי']];
  const kn=dir.filter(r=>r.known).length,ir=dir.filter(r=>r.irr).length;
  $('#list').innerHTML=`<div class="dsum"><span>${dir.length} רכזים · ${kn} מכיר אישית · ${ir} לא רלוונטי</span><label class="dhide"><input type="checkbox" id="dirHide"${hideIrr?' checked':''}> הסתר לא רלוונטיים</label><button class="btn sm" type="button" data-dctx>בדיקה מול אנשי קשר</button><button class="btn sm" type="button" data-dirimp>ייבוא</button></div>
  <table class="dtbl"><thead><tr>${cols.map(([c,n])=>`<th class="dc-${c}"><button type="button" data-dsort="${c}" aria-label="מיון לפי ${n}">${n}<span class="ar">${dirSort.k===c?(d>0?'▲':'▼'):''}</span></button></th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr${r.irr?' class="irr"':''}><td><button type="button" class="dnm" data-dopen="${esc(r.id)}">${esc(r.name)}</button></td><td>${esc(r.city)}</td><td class="src">${esc(r.src)}</td><td class="ck"><input type="checkbox" class="dck" data-did="${esc(r.id)}" data-f="known"${r.known?' checked':''} aria-label="מכיר אישית: ${esc(r.name)}"></td><td class="ck"><input type="checkbox" class="dck" data-did="${esc(r.id)}" data-f="irr"${r.irr?' checked':''} aria-label="לא רלוונטי: ${esc(r.name)}"></td></tr>`).join('')}</tbody></table>${rows.length?'':'<div class="empty">אין תוצאות.</div>'}`;
}
function render(){
  document.body.classList.toggle('v-dir',view==='dir');
  if(view==='dir'){renderIdeasBadge();renderDir();return}
  const t=today();renderIdeasBadge();
  $('#pipe').innerHTML=STAGES.map(s=>{
    const n=leads.filter(l=>l.stage===s.k).length;
    return `<button class="stage" style="--c:${s.c}" data-s="${s.k}" aria-pressed="${filterStage===s.k}"><b>${n}</b><span>${esc(s.n)}</span></button>`;
  }).join('');
  const dueN=leads.filter(l=>l.next&&l.next<=t&&!closed(l)).length;
  if(!dueN)dueOnly=false;
  const tb=$('#today');tb.classList.toggle('on',dueN>0);
  tb.textContent=dueN?(dueOnly?'מוצגים רק לידים שמחכים למעקב · הצג הכול':`${dueN} ${dueN===1?'ליד מחכה':'לידים מחכים'} למעקב היום · הצג`):'';
  renderTasks();
  const rows=visible();
  if(!leads.length){
    $('#list').innerHTML=`<div class="empty"><b>עדיין אין לידים</b>הוסף רכז ראשון עם הכפתור למטה, או הדבק רשימה שלמה דרך "ייבוא רשימה".</div>`;
    return;
  }
  if(!rows.length){$('#list').innerHTML=`<div class="empty">אין תוצאות לסינון הנוכחי.</div>`;return}
  const crowHtml=l=>{
    const open=(l.tasks||[]).filter(k=>!k.done).length;
    const sub=l.role||l.org||'';
    return `<div class="crow" data-ex="${l.id}" role="button" tabindex="0" aria-expanded="false" style="--c:${stageOf(l.stage).c}"><div class="cn"><div class="nm">${esc(l.name||'ללא שם')}</div>${sub?'<div class="meta">'+esc(sub)+'</div>':''}</div>${open?`<span class="tbadge">${open===1?'משימה אחת':open+' משימות'}</span>`:''}<span class="cx" aria-hidden="true">▾</span></div>`;
  };
  const rowHtml=(l,only)=>{
    let chip='';
    if(l.next&&!closed(l)){
      const cls=l.next<t?'late':l.next===t?'due':'';
      chip=`<span class="chip ${cls}">${l.next<t?'באיחור · ':l.next===t?'היום · ':'מעקב · '}${fmt(l.next)}</span>`;
    }
    const meta=[l.role,l.org,l.city,l.type].filter(Boolean).map(esc).join(' · ');
    const ents=Object.entries(shOf(l)).filter(([n])=>!only||n===only);
    const ints=ents.map(([n,o])=>{const x=shLine(n,o);const pts=x.parts.length?x.parts.map(p=>'<span class="pt">'+esc(p)+'</span>').join(' '):'<span class="dim">ללא עדכון</span>';return `<div class="shl">${only?'':'<b>'+esc(n)+'</b> '}${pts}</div>`}).join('');
    const ot=(l.tasks||[]).filter(k=>!k.done&&(!only||!k.show||k.show===only));
    const rt=ot.slice(0,3).map(k=>`<label class="rtk"><input type="checkbox" class="tcb" data-l="${l.id}" data-t="${k.id}"><span>${esc(k.text)}</span>${dueChip(k.due,t)}</label>`).join('')+(ot.length>3?`<div class="meta">ועוד ${ot.length-3} משימות</div>`:'');
    return `<div class="row" data-id="${l.id}" style="--c:${stageOf(l.stage).c}">
      <div><div class="nm">${esc(l.name||'ללא שם')}${only===undefined?' <span class="cx" aria-hidden="true">▴</span>':''}</div><div class="meta">${meta}</div>${l.phone?'<div class="meta"><bdi style="white-space:nowrap">'+esc(l.phone)+'</bdi></div>':''}<div class="act" style="margin-top:6px">${chip}</div>${ints}${rt?'<div class="rtks">'+rt+'</div>':''}</div>
      <div class="act">
        <select class="sel" data-stage="${l.id}" aria-label="שלב">${STAGES.map(s=>`<option value="${s.k}"${s.k===l.stage?' selected':''}>${esc(s.n)}</option>`).join('')}</select>
        <button class="btn sm" data-done="${l.id}">פניתי היום</button>
      </div></div>`;
  };
  document.querySelectorAll('#seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));
  if(view==='show'){
    const names=[...shows];
    rows.forEach(l=>Object.keys(shOf(l)).forEach(n=>{if(!names.includes(n))names.push(n)}));
    let out='';
    names.forEach(n=>{
      const m=rows.filter(l=>shOf(l)[n]);
      if(!m.length)return;
      out+=`<h2 class="sec"><span>${esc(n)}</span><i>${m.length}</i></h2>`+m.map(l=>rowHtml(l,n)).join('');
    });
    const none=rows.filter(l=>!Object.keys(shOf(l)).length);
    if(none.length)out+=`<h2 class="sec"><span>ללא מופע</span><i>${none.length}</i></h2>`+none.map(l=>rowHtml(l,null)).join('');
    $('#list').innerHTML=out;
  }else if(view==='partner'){
    const keepQ={};document.querySelectorAll('.pqi,.qsin').forEach(i=>{if(i.value)keepQ[i.dataset.qin]=i.value});
    $('#list').innerHTML=partnerHtml(rows,t);
    document.querySelectorAll('.pqi,.qsin').forEach(i=>{if(keepQ[i.dataset.qin])i.value=keepQ[i.dataset.qin]});
  }else{
    $('#list').innerHTML=rows.map(l=>expanded.has(l.id)?rowHtml(l,undefined):crowHtml(l)).join('');
  }
  document.documentElement.style.setProperty('--th',$('#tools').offsetHeight+'px');
}

/* ---------- חלונות ---------- */
function openOv(html){$('#toast').classList.remove('on');$('#dlg').innerHTML=html;$('#dlg').scrollTop=0;$('#ov').classList.add('on');document.body.classList.add('lock')}
function closeOv(){flushIdea();$('#ov').classList.remove('on');document.body.classList.remove('lock');openId=null;$('#dlg').innerHTML=''}
let undoFn=null,toastT=0;
function toast(msg,undo){
  $('#toastTx').textContent=msg;undoFn=undo;$('#toastUndo').style.display=undo?'':'none';
  $('#toast').classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>$('#toast').classList.remove('on'),6000);
}

function templates(l){
  const nm=(l.name||'').split(' ')[0]||'שלום';
  const ks=Object.keys(shOf(l));const ints=ks.length?ks:SHOWS;
  const desc={
    'שירים אחרי הגשם':'"שירים אחרי הגשם", מופע סביב שיריו של יעקב גלעד',
    'הכל זהב':'"הכל זהב", מחווה לחיים חפר, דובי זלצר וסשה ארגוב',
    'שירה בציבור':'ערב שירה בציבור בשירים עבריים מהשנים 50 עד 90'
  };
  const list=ints.map(i=>desc[i]||('"'+i+'"')).join('\n• ');
  return [
   {t:'פנייה ראשונה',x:`שלום ${nm},\nשמי צחי פודור, מוזיקאי ומפיק מוזיקלי.\nאני מופיע במופעים שמתאימים לקהל קהילתי:\n• ${list}\nאשמח לשלוח קליפים וחומר על המופעים. מתי נוח לך לשיחה קצרה?\nצחי`},
   {t:'מעקב אחרי פנייה',x:`שלום ${nm}, חוזר אליך בעקבות ההודעה הקודמת שלי לגבי מופעים לתוכנית התרבות. אשמח לשלוח חומרים או לקבוע שיחה קצרה. מתי מתאים?\nצחי פודור`},
   {t:'אחרי שיחה',x:`שלום ${nm}, תודה על השיחה. מצורפים קישורים לקליפים ופרטי המופע. אשמח לדעת אם יש תאריך או אירוע שאפשר לבנות סביבו, ואחזור אליך בקרוב.\nצחי פודור`}
  ];
}

function sumText(o){
  const p=[];
  if(o.talked)p.push('שוחחנו');
  if(o.sent&&o.sent!=='none')p.push('נשלח: '+SENT[o.sent]);
  const m=money(o.price);if(m)p.push(m);
  return p.join(' · ')||'ללא עדכון';
}
function domSh(el){return {talked:el.querySelector('.s-talk').checked,sent:el.querySelector('.s-sent').value,price:el.querySelector('.s-price').value.trim()}}
function showsHtml(l){
  const cur=shOf(l);
  const names=[...shows,...Object.keys(cur).filter(n=>!shows.includes(n))];
  return names.map(n=>{
    const o=Object.assign(blankSh(),cur[n]||{}),on=!!cur[n];
    const has=on&&(o.talked||o.sent!=='none'||o.price!=='');
    return `<div class="sh${has?' collapsed':''}" data-show="${esc(n)}"><div class="shhd"><label class="shh"><input type="checkbox" class="s-on"${on?' checked':''}> ${esc(n)}</label><button type="button" class="btn sm tog"${on?'':' hidden'}>${has?'פתיחה ▾':'צמצום ▴'}</button></div>
    <div class="sum">${esc(sumText(o))}</div>
    <div class="shb"${on?'':' hidden'}>
      <label class="chk2"><input type="checkbox" class="s-talk"${o.talked?' checked':''}> שוחחנו על המופע הזה</label>
      <div class="grid">
        <label class="f">חומרים שנשלחו<select class="s-sent">${Object.entries(SENT).map(([k,v])=>`<option value="${k}"${o.sent===k?' selected':''}>${esc(v)}</option>`).join('')}</select></label>
        <label class="f">תאריך שליחה<input type="date" class="s-date" value="${esc(o.date)}"></label>
        <label class="f">מחיר שנדון, ₪ לפני מע״מ<input type="number" inputmode="numeric" min="0" step="50" class="s-price" value="${esc(o.price)}" placeholder="למשל 3500"></label>
        <label class="f">הערה למחיר<input class="s-pnote" value="${esc(o.pnote)}" placeholder="למשל כולל נגנים / ללא הסעות"></label>
      </div></div></div>`}).join('');
}
const CONTACTS=!!(navigator.contacts&&navigator.contacts.select);
function editor(l,isNew,keep){
  const st=keep?$('#dlg').scrollTop:0;
  l=JSON.parse(JSON.stringify(l));editing={l,isNew};
  openId=l.id;
  const tpl=templates(l);
  openOv(`<h2>${isNew?'ליד חדש':esc(l.name||'עריכת ליד')}</h2>
  <div class="grid">
    ${CONTACTS?'<div class="full"><button class="btn" id="pick" type="button">📇 בחירה מאנשי הקשר בטלפון</button></div>':''}
    <label class="f">שם איש הקשר<input id="f-name" value="${esc(l.name)}"></label>
    <label class="f">תפקיד<input id="f-role" value="${esc(l.role)}"></label>
    <label class="f">גוף / מקום<input id="f-org" value="${esc(l.org)}" placeholder="למשל מתנ&quot;ס רמת השרון"></label>
    <label class="f">עיר / יישוב<input id="f-city" value="${esc(l.city)}"></label>
    <label class="f">סוג גוף<select id="f-type">${TYPES.map(t=>`<option${t===l.type?' selected':''}>${esc(t)}</option>`).join('')}</select></label>
    <label class="f">שלב<select id="f-stage">${STAGES.map(s=>`<option value="${s.k}"${s.k===l.stage?' selected':''}>${esc(s.n)}</option>`).join('')}</select></label>
    <label class="f">טלפון<input id="f-phone" type="tel" dir="ltr" value="${esc(l.phone)}"></label>
    <label class="f">אימייל<input id="f-email" type="email" dir="ltr" value="${esc(l.email)}"></label>
    <label class="f">תאריך מעקב הבא<input id="f-next" type="date" value="${esc(l.next)}"></label>
    <div class="full"><h3 style="margin:6px 0">מופעים ושיחות</h3><div id="shBox">${showsHtml(l)}</div>
      <div class="addsh"><input id="newShow" class="login" placeholder="מופע חדש, למשל: ערב שירי נעמי שמר"><button class="btn" id="addShow" type="button">הוסף מופע</button></div></div>
    <div class="full">${tasksEditHtml(l,isNew)}</div>
    <label class="f full">הערות <small>(שורה שמתחילה ב- - הופכת למשימה)</small><textarea id="f-notes" rows="3">${esc(l.notes)}</textarea></label>
  </div>
  ${isNew?'':`<h3>תבניות הודעה</h3>
  ${tpl.map((p,i)=>`<div><b style="font-size:13px">${esc(p.t)}</b><div class="tpl">${esc(p.x)}</div><button class="btn sm" data-copy="${i}">העתק</button></div>`).join('')}`}
  <div class="bar">
    <div><button class="btn pri" id="save">שמירה</button> <button class="btn" id="cancel">סגירה</button></div>
    ${isNew?'':'<button class="btn danger" id="del">מחיקה</button>'}
  </div>`);
  $('#dlg').dataset.tpl=JSON.stringify(tpl.map(p=>p.x));
  if(keep)$('#dlg').scrollTop=st;else if(isNew)setTimeout(()=>$('#f-name')?.focus(),30);
}
function readForm(l){
  const g=i=>$('#'+i).value.trim();
  Object.assign(l,{name:g('f-name'),role:g('f-role'),org:g('f-org'),city:g('f-city'),type:$('#f-type').value,stage:$('#f-stage').value,phone:g('f-phone'),email:g('f-email'),next:$('#f-next').value,notes:g('f-notes')});
  {const keep=[];l.notes.split('\n').forEach(x=>{const m=x.match(/^\s*(?:(?:\[\s*\]|☐)\s*|[-–—•]\s*(?=[^\d\s-]))(.+)$/);if(m){(l.tasks=l.tasks||[]).push(newTask(m[1].trim()))}else keep.push(x)});l.notes=keep.join('\n').trim()}
  const o={};
  document.querySelectorAll('#shBox .sh').forEach(el=>{
    if(!el.querySelector('.s-on').checked)return;
    o[el.dataset.show]={talked:el.querySelector('.s-talk').checked,sent:el.querySelector('.s-sent').value,date:el.querySelector('.s-date').value,price:el.querySelector('.s-price').value.trim(),pnote:el.querySelector('.s-pnote').value.trim()};
  });
  l.shows=o;l.interest=Object.keys(o);
  return l;
}

function ideasPanel(){
  const P=allPartners();
  panel('💡 רעיונות',`<textarea id="ideaNote" class="login ideanote" placeholder="כתוב כאן חופשי, שורה לכל רעיון.&#10;כדי לשייך רעיון לשותף, הוסף בשורה @ ושם השותף." aria-label="רשימת רעיונות">${esc(ideaNote())}</textarea>
  ${P.length?`<div class="idchips"><span class="sub">שיוך לשותף:</span>${P.map(p=>`<button type="button" class="btn sm" data-chip="${esc(p)}">@${esc(p)}</button>`).join('')}</div>`:''}
  <div class="sub" style="margin-top:6px">שורה עם @שם-שותף מופיעה גם בכרטיס של השותף. שורה שמתחילה ב-✓ נחשבת כסגורה.</div>`,'');
  setTimeout(()=>{const i=$('#ideaNote');if(i){i.focus({preventScroll:true});i.setSelectionRange(i.value.length,i.value.length)}},30);
}
function showsPanel(){
  panel('ניהול מופעים',`<p class="sub">הרשימה שמופיעה בכל ליד. בשדה "שותף" כותבים עם מי המופע, כדי לראות בתצוגה "לפי שותף" את כל המשימות והעדכונים מול אותו שותף. הסרת מופע מכאן לא מוחקת אותו מלידים שכבר סומנו עליו.</p>
  <div id="shList">${showNames().map(n=>{const i=shows.indexOf(n);return `<div class="shm"><span class="shn">${esc(n)}</span><input class="login pin" data-pshow="${esc(n)}" value="${esc(partners[n]||'')}" placeholder="שותף (אפשר כמה, עם פסיק)" aria-label="שותף למופע ${esc(n)}">${i>=0?`<button class="btn sm danger" data-rmshow="${i}">הסר</button>`:''}</div>`}).join('')||'<div class="sub">אין מופעים</div>'}</div>
  <div class="addsh"><input id="newShowP" class="login" placeholder="שם מופע חדש"><button class="btn pri" id="addShowP" type="button">הוסף</button></div>`,'');
}
function addShowName(n){n=(n||'').trim();if(!n||shows.includes(n))return false;shows.push(n);saveShows();return true}

async function pickContact(many){
  try{
    const r=await navigator.contacts.select(['name','tel','email'],{multiple:many});
    if(!r||!r.length)return;
    if(many){
      r.forEach(c=>persist(newLead({name:(c.name&&c.name[0])||'',phone:(c.tel&&c.tel[0])||'',email:(c.email&&c.email[0])||''})));
      closeOv();toast('נוספו '+r.length+' לידים מאנשי הקשר',null);return;
    }
    const c=r[0];
    if(c.name&&c.name[0])$('#f-name').value=c.name[0];
    if(c.tel&&c.tel[0])$('#f-phone').value=c.tel[0];
    if(c.email&&c.email[0])$('#f-email').value=c.email[0];
  }catch{toast('לא הצלחתי לגשת לאנשי הקשר',null)}
}

function panel(title,body,btns){
  openOv(`<h2>${title}</h2>${body}<div class="bar"><div>${btns}</div><button class="btn" id="cancel">סגירה</button></div>`);
}
function csvCell(v){v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}
function exportCsv(){
  const head=['שם','תפקיד','גוף','עיר','סוג','שלב','טלפון','אימייל','מעקב הבא','מופעים','משימות פתוחות','הערות'];
  const rows=leads.map(l=>[l.name,l.role,l.org,l.city,l.type,stageOf(l.stage).n,l.phone,l.email,l.next,Object.entries(shOf(l)).map(([n,o])=>{const x=shLine(n,o);return n+(x.parts.length?' ('+x.parts.join(', ')+')':'')}).join(' | '),(l.tasks||[]).filter(k=>!k.done).map(k=>k.text+(k.show?' ['+k.show+']':'')+(k.due?' ('+k.due+')':'')).join(' | '),l.notes].map(csvCell).join(','));
  return [head.join(','),...rows].join('\n');
}
function copyText(txt,btn){
  const done=()=>{if(btn){const o=btn.textContent;btn.textContent='הועתק';setTimeout(()=>btn.textContent=o,1200)}};
  try{navigator.clipboard.writeText(txt).then(done,()=>{})}catch{}
}

/* ---------- אירועים ---------- */
document.addEventListener('click',e=>{
  const t=e.target;
  if(t.closest('.stage')){const k=t.closest('.stage').dataset.s;filterStage=filterStage===k?null:k;render();return}
  if(t.id==='add'){editor(newLead(),true);return}
  if(t.id==='imp'){
    panel('ייבוא רשימה',`<p class="sub">שורה לכל איש קשר. עמודות מופרדות בפסיק או בטאב: שם, גוף, עיר, טלפון, אימייל. רק השם חובה.</p><textarea id="impTa" rows="9" placeholder="דנה כהן, מתנ&quot;ס הוד השרון, הוד השרון, 050-0000000, dana@example.com"></textarea>`,`<button class="btn pri" id="impGo">הוסף לרשימה</button>${CONTACTS?' <button class="btn" id="impPick">בחירה מאנשי הקשר</button>':''}`);
    return;
  }
  if(t.closest('#pick')){pickContact(false);return}
  if(t.closest('#impPick')){pickContact(true);return}
  if(t.id==='impGo'){
    const lines=$('#impTa').value.split('\n').map(s=>s.trim()).filter(Boolean);
    lines.forEach(s=>{const p=s.split(/\t|,/).map(x=>x.trim());persist(newLead({name:p[0]||'',org:p[1]||'',city:p[2]||'',phone:p[3]||'',email:p[4]||''}))});
    closeOv();return;
  }
  if(t.id==='exp'){
    panel('ייצוא',`<p class="sub">העתק והדבק ל-Google Sheets או לאקסל.</p><textarea id="expTa" rows="10" readonly dir="auto"></textarea>`,`<button class="btn pri" id="expCp">העתק הכול</button>`);
    $('#expTa').value=exportCsv();return;
  }
  if(t.id==='expCp'){$('#expTa').select();copyText($('#expTa').value,t);return}
  if(t.id==='toastUndo'){if(undoFn)undoFn();$('#toast').classList.remove('on');return}
  if(t.id==='up'){window.scrollTo({top:0,behavior:'smooth'});return}
  if(t.closest('#today')){dueOnly=!dueOnly;filterStage=null;render();return}
  if(t.id==='cancel'||t.id==='ov'){closeOv();return}
  if(t.id==='save'){
    const cur=editing.l;const prevS=JSON.parse(JSON.stringify(shOf(cur)));const prevL=leads.find(x=>x.id===cur.id)||{};const wasStage=prevL.stage;const prevT=Object.fromEntries((prevL.tasks||[]).map(k=>[k.id,!!k.done]));
    readForm(cur);
    if(wasStage&&wasStage!==cur.stage)addLog(cur,'שלב שונה ל: '+stageOf(cur.stage).n);
    Object.entries(cur.shows).forEach(([n,o])=>{
      const p=prevS[n]||blankSh();
      if(o.talked&&!p.talked)addLog(cur,n+': שוחחנו');
      if(o.sent!==p.sent&&o.sent!=='none')addLog(cur,n+': נשלח '+SENT[o.sent]);
      if(o.price!==p.price&&o.price!=='')addLog(cur,n+': נדון מחיר '+money(o.price));
    });
    (cur.tasks||[]).forEach(k=>{
      if(k.id in prevT&&prevT[k.id]!==!!k.done)addLog(cur,(k.done?'משימה הושלמה: ':'משימה נפתחה מחדש: ')+k.text);
      else if(!(k.id in prevT)&&k.done)addLog(cur,'משימה הושלמה: '+k.text);
    });
    persist(cur);closeOv();return;
  }
  if(t.dataset.dellog!==undefined){readForm(editing.l);editing.l.log.splice(+t.dataset.dellog,1);editor(editing.l,editing.isNew,true);return}
  if(t.id==='addShow'){
    const v=$('#newShow').value;readForm(editing.l);
    if(addShowName(v)){editing.l.shows[v.trim()]=blankSh();editing.l.interest=Object.keys(editing.l.shows)}
    editor(editing.l,editing.isNew,true);
    const nm=v.trim();const el=[...document.querySelectorAll('#shBox .sh')].find(x=>x.dataset.show===nm);
    if(el)el.scrollIntoView({block:'center'});
    return;
  }
  if(t.id==='shopen'||t.dataset.act==='shows'){showsPanel();return}
  if(t.classList&&t.classList.contains('tog')){
    const el=t.closest('.sh');const c=el.classList.toggle('collapsed');
    if(c)el.querySelector('.sum').textContent=sumText(domSh(el));
    t.textContent=c?'פתיחה ▾':'צמצום ▴';return;
  }
  {const xp=t.closest('[data-xp]');if(xp){const k=xp.dataset.xp;if(expandedP.has(k))expandedP.delete(k);else expandedP.add(k);render();if(expandedP.has(k)){const el=[...document.querySelectorAll('.pch')].find(x=>x.dataset.xp===k);if(el)el.scrollIntoView({block:'start'})}return}}
  if(t.dataset.reord!==undefined){const p=t.dataset.reord;reorderP=reorderP===p?null:p;render();return}
  if(t.dataset.mv){const k=t.dataset.k,d=sd(k),base=['notes','tasks','ideas'],sv=(d.order||[]).filter(x=>base.includes(x)),o=[...sv,...base.filter(x=>!sv.includes(x))],i=o.indexOf(t.dataset.sec),j=i+Number(t.dataset.mv);if(i>=0&&j>=0&&j<o.length){[o[i],o[j]]=[o[j],o[i]];d.order=o;saveS(k);render()}return}
  if(t.dataset.act==='pclose'){const b=$('#pbox');if(b)b.open=false;return}
  {const q=t.closest('[data-qadd]');if(q){const box=q.closest('.pq'),inp=box.querySelector('.pqi'),sel=box.querySelector('.pqsel'),n=sel?sel.value:inp.dataset.qin,v=inp.value.trim();if(!v){inp.focus();return}
    const d=sd(n);
    if(q.dataset.qadd==='task')d.tasks.unshift(newTask(v,n,box.querySelector('.pqd').value));
    else d.log.unshift({id:uid(),t:Date.now(),text:v});
    inp.value='';saveS(n);render();
    setTimeout(()=>{const i=document.querySelector('.pqi');if(i)i.focus({preventScroll:true})},0);return}}
  if(t.dataset.qsadd){const K=t.dataset.qsadd,inp=[...document.querySelectorAll('.qsin')].find(x=>x.dataset.qin===K),v=inp.value.trim();if(!v){inp.focus();return}
    sd(K).qs.unshift({id:uid(),text:v,done:false,answer:''});inp.value='';saveS(K);render();
    setTimeout(()=>{const i=[...document.querySelectorAll('.qsin')].find(x=>x.dataset.qin===K);if(i)i.focus({preventScroll:true})},0);return}
  if(t.id==='ideasBtn'){ideasPanel();return}
  if(t.dataset.act==='ideas'){ideasPanel();return}
  {const io=t.closest('[data-ideaopen]');if(io){ideasPanel();return}}
  if(t.dataset.ideanew){ideasPanel();const ta=$('#ideaNote');const cur=ta.value;ta.value=(cur&&!cur.endsWith('\n')?cur+'\n':cur)+'@'+t.dataset.ideanew+' ';ta.dispatchEvent(new Event('input',{bubbles:true}));setTimeout(()=>{ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length)},60);return}
  if(t.dataset.chip){const ta=$('#ideaNote');ta.setRangeText('@'+t.dataset.chip+' ',ta.selectionStart,ta.selectionEnd,'end');ta.focus();ta.dispatchEvent(new Event('input',{bubbles:true}));return}
  if(t.dataset.togd!==undefined){const d=t.closest('.pqb').querySelector('.pqd');d.hidden=!d.hidden;if(!d.hidden)d.focus();return}
  if(t.dataset.dqs){const d=sd(t.dataset.k);d.qs=d.qs.filter(q=>q.id!==t.dataset.dqs);saveS(t.dataset.k);render();return}
  if(t.dataset.dsj){const d=sd(t.dataset.s);d.log=d.log.filter(e=>e.id!==t.dataset.dsj);saveS(t.dataset.s);render();return}
  if(t.dataset.dst){const d=sd(t.dataset.s);d.tasks=d.tasks.filter(k=>k.id!==t.dataset.dst);saveS(t.dataset.s);render();return}
  if(t.dataset.jall){const n=t.dataset.jall;if(jAll.has(n))jAll.delete(n);else jAll.add(n);render();return}
  {const os=t.closest('[data-openshow]');if(os){const n=os.dataset.openshow;view='partner';try{localStorage.setItem('crm.view',view)}catch{}expandedP.add('p:'+(splitP(partners[n])[0]||''));render();const el=[...document.querySelectorAll('.psh')].find(x=>x.dataset.sh===n);if(el)el.scrollIntoView({block:'start'});return}}
  if(t.id==='tkMore'){tasksAll=!tasksAll;renderTasks();return}
  if(t.closest('[data-openlead]')){const l=leads.find(x=>x.id===t.closest('[data-openlead]').dataset.openlead);if(l)editor(l,false);return}
  if(t.id==='qaTask'){
    const tx=$('#qaText').value.trim();if(!tx){$('#qaText').focus();return}
    readForm(editing.l);
    (editing.l.tasks=editing.l.tasks||[]).push(newTask(tx,$('#qaShow').value,$('#qaDue').value));
    editor(editing.l,editing.isNew,true);return;
  }
  if(t.dataset.deltask){readForm(editing.l);editing.l.tasks=(editing.l.tasks||[]).filter(k=>k.id!==t.dataset.deltask);editor(editing.l,editing.isNew,true);return}
  if(t.closest('.rtk'))return;
  {const cr=t.closest('.crow');if(cr){expanded.add(cr.dataset.ex);render();return}
   if(view==='contact'&&t.closest('.row .nm')){const r=t.closest('.row');expanded.delete(r.dataset.id);render();return}}
  {const o=t.closest('[data-dopen]');if(o){const r=dir.find(x=>x.id===o.dataset.dopen);if(!r)return;const l=leadMatch(r);
    panel(esc(r.name),`<p class="sub">${esc(r.city)}${r.src?' · '+esc(r.src):''}${l?' · קיים במעקב הלידים':''}</p>
      <label class="f">מייל<input id="dEmail" type="email" dir="ltr" value="${esc(r.email||'')}" autocomplete="off"></label>
      <label class="f">טלפון אישי<input id="dPhone" type="tel" dir="ltr" value="${esc(r.phone||'')}" autocomplete="off"></label>${r.pnote?`<p class="dn">${esc(r.pnote)}</p>`:''}
      <label class="f">טלפון משרד<input id="dPhoneO" type="tel" dir="ltr" value="${esc(r.phoneOffice||'')}" autocomplete="off"></label>${r.onote?`<p class="dn">${esc(r.onote)}</p>`:''}
      <div class="dlnk"><a class="btn" id="dMail" href="${r.email?'mailto:'+esc(r.email):'#'}"${r.email?'':' hidden'}>✉ מייל</a><a class="btn" id="dTel" href="${r.phone?'tel:'+esc(dg(r.phone)):'#'}"${r.phone?'':' hidden'}>📞 אישי</a><a class="btn" id="dTelO" href="${r.phoneOffice?'tel:'+esc(r.phoneOffice.replace(/[^\d*+]/g,'')):'#'}"${r.phoneOffice?'':' hidden'}>☎ משרד</a></div>`,
      `<button class="btn pri" id="dSave" data-did="${esc(r.id)}">שמירה</button>`);return}}
  if(t.id==='dSave'){const r=dir.find(x=>x.id===t.dataset.did);if(r){r.email=$('#dEmail').value.trim();r.phone=$('#dPhone').value.trim();r.phoneOffice=$('#dPhoneO').value.trim();r.u=Date.now();saveDir();notify()}closeOv();render();return}
  if(t.closest('[data-dctx]')){
    if(Contacts.all().length){showCtx();return}
    (Contacts.hasToken()?Promise.resolve():Contacts.connect()).then(()=>Contacts.refresh()).then(ok=>{if(ok)showCtx();else toast(Contacts.lastError()||'טעינת אנשי הקשר נכשלה',null)}).catch(()=>toast('החיבור לגוגל לא הושלם',null));return}
  if(t.id==='cxApply'){let n=0;document.querySelectorAll('.cxck:checked').forEach(k=>{const m=cxList[+k.dataset.i];if(!m)return;m.r.known=true;m.r.noauto=false;if(!m.r.phone&&m.c.t)m.r.phone=m.c.t;m.r.u=Date.now();n++});if(n){saveDir();notify()}closeOv();render();toast(n?`סומנו ${n} רכזים כ"מכיר אישית"`:'לא סומן אף אחד',null);return}
  if(t.closest('[data-dirimp]')){panel('ייבוא רכזי תרבות','<p class="sub">בחר קובץ CSV, או הדבק טבלה. רשומות שכבר קיימות לא יוחלפו.</p><input type="file" id="dirFile" accept=".csv,.tsv,.txt,text/csv,text/plain"><textarea id="dirTa" rows="6" dir="auto" placeholder="או הדבק כאן"></textarea>','<button class="btn pri" id="dirGo">ייבא</button>');return}
  if(t.id==='dirGo'){const f=$('#dirFile').files[0],run=tx=>{const n=importDir(tx);closeOv();render();toast(n?`יובאו ${n} רכזים`:'לא נמצאו רשומות חדשות',null)};if(f)f.text().then(run);else run($('#dirTa').value);return}
  {const ds=t.closest('[data-dsort]');if(ds){const c=ds.dataset.dsort;dirSort=dirSort.k===c?{k:c,d:-dirSort.d}:{k:c,d:1};try{localStorage.setItem('crm.dirsort',JSON.stringify(dirSort))}catch{}render();return}}
  if(t.closest('#seg button')){view=t.closest('#seg button').dataset.v;try{localStorage.setItem('crm.view',view)}catch{}render();return}
  if(t.closest('#status')||t.id==='syncBtn'){App.syncPanel();return}
  if(t.id==='addShowP'){addShowName($('#newShowP').value);showsPanel();return}
  if(t.dataset.rmshow!==undefined){shows.splice(+t.dataset.rmshow,1);saveShows();showsPanel();return}
  if(t.id==='del'){if(t.dataset.sure){remove(openId);closeOv()}else{t.dataset.sure=1;t.textContent='לחץ שוב למחיקה סופית'}return}
  if(t.id==='qaLog'){
    const v=$('#qaText').value.trim();if(!v){$('#qaText').focus();return}
    const l=editing.l;readForm(l);addLog(l,v,$('#qaShow').value);persist(l);editor(l,false,true);return;
  }
  if(t.dataset.copy!==undefined){copyText(JSON.parse($('#dlg').dataset.tpl)[+t.dataset.copy],t);return}
  if(t.dataset.done){
    const l=leads.find(x=>x.id===t.dataset.done);if(!l)return;
    const prev=JSON.parse(JSON.stringify(l));
    addLog(l,'פנייה / מעקב');
    if(l.stage==='new')l.stage='sent';
    l.next=plus(FOLLOW_DAYS);persist(l);
    toast('נרשם. מעקב הבא ב-'+fmt(l.next),()=>persist(prev));return;
  }
  if(t.closest('.sel')||t.tagName==='SELECT')return;
  const row=t.closest('.row');
  if(row){const l=leads.find(x=>x.id===row.dataset.id);if(l)editor(l,false)}
});
document.addEventListener('change',e=>{
  if(e.target.dataset&&e.target.dataset.pshow!==undefined){const n=e.target.dataset.pshow,v=e.target.value.trim();if(v)partners[n]=v;else delete partners[n];saveShows();if(!e.target.closest('#pbox'))render();return}
  const c=e.target.classList;
  if(c&&c.contains('pnotes')){sd(e.target.dataset.k).notes=e.target.value.trim();saveS(e.target.dataset.k);return}
  if(c&&c.contains('qck')){const d=sd(e.target.dataset.k),q=d.qs.find(x=>x.id===e.target.dataset.id);if(q){q.done=e.target.checked;saveS(e.target.dataset.k);render()}return}
  if(c&&c.contains('qans')){const d=sd(e.target.dataset.k),q=d.qs.find(x=>x.id===e.target.dataset.id);if(q){q.answer=e.target.value.trim();saveS(e.target.dataset.k)}return}
  if(c&&c.contains('tcb')){if(e.target.dataset.s!==undefined)toggleShowTask(e.target.dataset.s,e.target.dataset.t,e.target.checked);else toggleTask(e.target.dataset.l,e.target.dataset.t,e.target.checked);return}
  if(c&&c.contains('etc')){const k=(editing.l.tasks||[]).find(x=>x.id===e.target.dataset.t);if(k){k.done=e.target.checked;k.doneAt=k.done?Date.now():0;e.target.nextElementSibling.classList.toggle('dn',k.done)}return}
  if(e.target.classList?.contains('s-on')){const sh=e.target.closest('.sh');sh.querySelector('.shb').hidden=!e.target.checked;
    const tg=sh.querySelector('.tog');tg.hidden=!e.target.checked;sh.classList.remove('collapsed');tg.textContent='צמצום ▴';return}
  const id=e.target.dataset?.stage;
  if(id){const l=leads.find(x=>x.id===id);if(!l)return;l.stage=e.target.value;addLog(l,'שלב שונה ל: '+stageOf(l.stage).n);persist(l)}
});
document.addEventListener('toggle',e=>{if(e.target.id==='pbox'){pboxOpen=e.target.open;if(!e.target.open)render()}
  if(e.target.classList&&e.target.classList.contains('pld')){if(e.target.open)ldOpen.add(e.target.dataset.sh);else ldOpen.delete(e.target.dataset.sh)}},true);
document.addEventListener('input',e=>{
  const c=e.target.classList;
  if(c&&c.contains('pnotes')){autosize(e.target);const k=e.target.dataset.k,d=sd(k);d.notes=e.target.value;d.u=Date.now();clearTimeout(pnT);pnT=setTimeout(()=>saveS(k),600)}
  if(e.target.id==='ideaNote'){sd('#ideas').u=Date.now();sd('#ideas').note=e.target.value;clearTimeout(ideaT);ideaT=setTimeout(()=>{ideaT=0;saveS('#ideas');renderIdeasBadge()},500)}});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')closeOv();
  if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('pqi')){e.preventDefault();const b=e.target.closest('.pq').querySelector('[data-qadd=log]');if(b)b.click()}
  if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('qsin')){e.preventDefault();const b=e.target.closest('.pq').querySelector('[data-qsadd]');if(b)b.click()}
  if(e.key==='Enter'&&e.target.id==='qaText'){e.preventDefault();$('#qaTask').click()}
});
$('#q').addEventListener('input',render);
addEventListener('scroll',()=>{const y=scrollY;$('#tools').classList.toggle('stuck',y>90);$('#up').classList.toggle('on',y>500)},{passive:true});

/* ---------- אתחול ---------- */
let deferR=false,pnT=0;
let reorderP=null,drag=null;
document.addEventListener('pointerdown',e=>{const h=e.target.closest&&e.target.closest('.dh');if(!h)return;const el=h.closest('.sec');e.preventDefault();drag={el,h,y0:e.clientY,id:e.pointerId,box:el.parentElement,on:false};drag.tm=setTimeout(()=>{if(!drag)return;drag.on=true;try{h.setPointerCapture(drag.id)}catch{}el.classList.add('dragging');if(navigator.vibrate)navigator.vibrate(15)},250)});
document.addEventListener('pointermove',e=>{if(!drag||!drag.on)return;const{el,y0,box}=drag,dy=e.clientY-y0;el.style.transform='translateY('+dy+'px)';const others=[...box.querySelectorAll(':scope>.sec')].filter(x=>x!==el);others.forEach(x=>x.classList.remove('ins','insb'));let t=null;for(const o of others){const r=o.getBoundingClientRect();if(e.clientY<r.top+r.height/2){t=o;break}}drag.t=t;(t||others[others.length-1]||el).classList.add(t?'ins':'insb')});
function endDrag(e,ok){if(!drag)return;clearTimeout(drag.tm);const{el,box,t,h,id,on}=drag;drag=null;if(!on)return;try{h.releasePointerCapture(id)}catch{}el.style.transform='';el.classList.remove('dragging');box.querySelectorAll('.ins,.insb').forEach(x=>x.classList.remove('ins','insb'));if(!ok)return;const secs=[...box.querySelectorAll(':scope>.sec')].filter(x=>x!==el),ord=secs.map(x=>x.dataset.sec);const i=t?secs.indexOf(t):ord.length;ord.splice(i,0,el.dataset.sec);const k=el.dataset.k,d=sd(k);d.order=ord;saveS(k);render()}
document.addEventListener('pointerup',e=>endDrag(e,true));document.addEventListener('pointercancel',e=>endDrag(e,false));
function autosize(el){el.style.height='auto';el.style.height=Math.max(el.scrollHeight+2,84)+'px'}
function autosizeAll(){document.querySelectorAll('textarea.pnotes').forEach(autosize)}
new MutationObserver(()=>requestAnimationFrame(autosizeAll)).observe(document.getElementById('list'),{childList:true,subtree:true});
window.addEventListener('resize',autosizeAll);
function softRender(){const a=document.activeElement;if(a&&a.matches&&a.matches('#list textarea,#list input:not([type=checkbox]):not([type=date])')){deferR=true;return}render()}
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='dirHide'){hideIrr=t.checked;try{localStorage.setItem('crm.dirhide',hideIrr?'1':'0')}catch{}render();return}
  if(t.classList&&t.classList.contains('dck')){const r=dir.find(x=>x.id===t.dataset.did);if(r){r[t.dataset.f]=t.checked;if(t.dataset.f==='known')r.noauto=!t.checked;r.u=Date.now();saveDir();notify();render()}}
});
document.addEventListener('focusout',()=>{if(deferR){deferR=false;setTimeout(render,80)}});
window.App={
  getData:()=>({leads:JSON.parse(JSON.stringify(leads)),deleted:Object.assign({},deleted),shows:shows.slice(),partners:Object.assign({},partners),sdata:JSON.parse(JSON.stringify(sdata)),dir:JSON.parse(JSON.stringify(dir)),showsUpdated}),
  replaceData:d=>{if(d.dir){dir=d.dir;saveDir()}if(d.sdata){sdata=d.sdata;saveSLocal();migrateQs();migrateIdeas()}leads=d.leads;deleted=d.deleted;if(d.showsUpdated>showsUpdated){shows=d.shows;partners=d.partners||partners;showsUpdated=d.showsUpdated;try{localStorage.setItem(LSS,JSON.stringify(shows));localStorage.setItem(LSP,JSON.stringify(partners));localStorage.setItem(LSU,String(showsUpdated))}catch{}}saveLocal();softRender()},
  onChange:f=>listeners.push(f),
  toast:m=>toast(m,null),
  canSync:()=>true,
  syncPanel:()=>{panel('סנכרון והגדרות','<h3 style="margin-top:0">Google Drive</h3><div id="syncBox"></div><h3>הצעות מאנשי הקשר</h3><div id="ctBox"></div>','');DriveSync.renderSettings($('#syncBox'));Contacts.renderSettings($('#ctBox'))}
};
leads=loadLocal();migrateQs();migrateIdeas();render();
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
