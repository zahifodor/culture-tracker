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
let editing=null,pboxOpen=false;
let view=['show','partner'].includes(localStorage.getItem('crm.view'))?localStorage.getItem('crm.view'):'contact';
const expanded=new Set();
let leads=[],filterStage=null,openId=null,dueOnly=false;
let deleted={};try{deleted=JSON.parse(localStorage.getItem(LSD))||{}}catch{}
let showsUpdated=+localStorage.getItem(LSU)||0;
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
function addLog(l,text){l.log=[{t:Date.now(),text},...(l.log||[])].slice(0,60)}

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
    const list=tasksAll?all:all.slice(0,5);
    h+=list.map(({l,k})=>`<div class="tk"><input type="checkbox" class="tcb" data-l="${l.id}" data-t="${k.id}" aria-label="סימון כבוצע"><div class="tx" data-openlead="${l.id}"><div class="tt">${esc(k.text)}</div><div class="tm">${esc(l.name||'ללא שם')}${k.show?' · '+esc(k.show):''} ${dueChip(k.due,t)}</div></div></div>`).join('');
    if(all.length>5)h+=`<button type="button" class="btn sm tkmore" id="tkMore">${tasksAll?'הצג פחות':'הצג את כל '+all.length}</button>`;
  }
  box.innerHTML=h;
}
function toggleTask(lid,tid,done){
  const l=leads.find(x=>x.id===lid);if(!l)return;
  const prev=clone(l),k=(l.tasks||[]).find(x=>x.id===tid);if(!k)return;
  k.done=done;k.doneAt=done?Date.now():0;
  addLog(l,(done?'משימה הושלמה: ':'משימה נפתחה מחדש: ')+k.text);
  persist(l);
  if(done)toast('המשימה סומנה כבוצעה',()=>persist(prev));
}
function tasksEditHtml(l){
  const t=today(),opts=[...new Set([...shows,...Object.keys(shOf(l))])];
  const list=(l.tasks||[]).map(k=>`<div class="etk"><label><input type="checkbox" class="etc" data-t="${k.id}"${k.done?' checked':''}> <span class="${k.done?'dn':''}">${esc(k.text)}${k.show?' · '+esc(k.show):''}</span></label>${k.due&&!k.done?dueChip(k.due,t):''}<button type="button" class="btn sm danger" data-deltask="${k.id}" aria-label="מחיקה">✕</button></div>`).join('');
  return `<h3 style="margin:6px 0">משימות</h3><div id="tkBox">${list||'<div class="sub">אין משימות</div>'}</div>
  <div class="addtk"><input id="tkText" class="login" placeholder="משימה חדשה, למשל: לשלוח וידאו של הכל זהב">
  <div class="addtk2"><select id="tkShow" class="login"><option value="">כל המופעים</option>${opts.map(n=>`<option>${esc(n)}</option>`).join('')}</select><input id="tkDue" type="date" class="login"><button type="button" class="btn pri" id="tkAdd">הוסף</button></div></div>`;
}

function partnerBox(){
  const names=showNames(),miss=names.filter(n=>!splitP(partners[n]).length).length;
  return `<details class="pbox" id="pbox"${pboxOpen||miss===names.length?' open':''}><summary>שותפים למופעים${miss?` <small>(${miss} ללא שותף)</small>`:''}</summary>${names.map(n=>`<label class="pbr"><span>${esc(n)}</span><input class="login" data-pshow="${esc(n)}" value="${esc(partners[n]||'')}" placeholder="שם השותף" aria-label="שותף למופע ${esc(n)}"></label>`).join('')}<div class="sub">אפשר כמה שותפים, מופרדים בפסיק.</div></details>`;
}
function partnerHtml(rows,t){return partnerBox()+'<div id="pgroups">'+partnerGroups(rows,t)+'</div>'}
function partnerGroups(rows,t){
  const names=showNames(),byP=new Map();
  names.forEach(n=>{const ps=splitP(partners[n]);(ps.length?ps:['']).forEach(p=>{if(!byP.has(p))byP.set(p,[]);byP.get(p).push(n)})});
  const order=[...byP.keys()].filter(Boolean).concat(byP.has('')?['']:[]);
  const anyP=order.some(Boolean);
  const dateOf=ts=>new Date(ts).toLocaleDateString('he-IL',{day:'numeric',month:'numeric'});
  const shPre=e=>names.find(n=>e.text.startsWith(n+': '));
  let out=anyP?'':`<div class="empty"><b>עדיין לא הוגדרו שותפים</b>כתוב למעלה ליד כל מופע את שם השותף, והמופעים יתקבצו כאן.</div>`;
  order.forEach(p=>{
    const seenT=new Set(),seenL=new Set();let blocks='',openN=0;
    byP.get(p).forEach(n=>{
      const mem=rows.filter(l=>shOf(l)[n]||(l.tasks||[]).some(k=>!k.done&&k.show===n));
      if(!mem.length)return;
      let inner='';
      mem.forEach(l=>{
        const o=shOf(l)[n];
        const line=o?shLine(n,o).parts:[];
        const tk=(l.tasks||[]).filter(k=>!k.done&&(k.show===n||(!k.show&&!seenT.has(k.id)))).filter(k=>{if(seenT.has(k.id))return false;seenT.add(k.id);return true});
        openN+=tk.length;
        const ups=(l.log||[]).map((e,i)=>({e,i})).filter(({e,i})=>{const pre=shPre(e);if(pre)return pre===n;if(seenL.has(l.id+':'+i))return false;return true}).slice(0,3);
        ups.forEach(({e,i})=>{if(!shPre(e))seenL.add(l.id+':'+i)});
        inner+=`<div class="pl" style="--c:${stageOf(l.stage).c}"><div class="pln" data-openlead="${l.id}"><b>${esc(l.name||'ללא שם')}</b><span class="pstg">${esc(stageOf(l.stage).n)}</span></div>`+
          `<div class="meta">${[l.role,l.org,l.city].filter(Boolean).map(esc).join(' · ')}</div>`+
          (line.length?`<div class="pls">${line.map(x=>'<span class="pt">'+esc(x)+'</span>').join(' ')}</div>`:'')+
          (tk.length?`<div class="rtks">${tk.map(k=>`<label class="rtk"><input type="checkbox" class="tcb" data-l="${l.id}" data-t="${k.id}"><span>${esc(k.text)}</span>${dueChip(k.due,t)}</label>`).join('')}</div>`:'')+
          (ups.length?`<ul class="pup">${ups.map(({e})=>`<li><time>${dateOf(e.t)}</time>${esc(e.text)}</li>`).join('')}</ul>`:'')+`</div>`;
      });
      blocks+=`<div class="psh"><h3>${esc(n)} <small>${mem.length} ${mem.length===1?'ליד':'לידים'}</small></h3>${inner}</div>`;
    });
    if(!blocks)return;
    out+=`<h2 class="sec"><span>${esc(p||'ללא שותף')}</span><i>${openN?openN+(openN===1?' משימה':' משימות'):'אין משימות'}</i></h2>`+blocks;
  });
  return out||'<div class="empty">אין לידים להצגה.</div>';
}
function render(){
  const t=today();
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
    $('#list').innerHTML=partnerHtml(rows,t);
  }else{
    $('#list').innerHTML=rows.map(l=>expanded.has(l.id)?rowHtml(l,undefined):crowHtml(l)).join('');
  }
  document.documentElement.style.setProperty('--th',$('#tools').offsetHeight+'px');
}

/* ---------- חלונות ---------- */
function openOv(html){$('#toast').classList.remove('on');$('#dlg').innerHTML=html;$('#dlg').scrollTop=0;$('#ov').classList.add('on');document.body.classList.add('lock')}
function closeOv(){$('#ov').classList.remove('on');document.body.classList.remove('lock');openId=null;$('#dlg').innerHTML=''}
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
    <label class="f full">הערות <small>(שורה שמתחילה ב- - הופכת למשימה)</small><textarea id="f-notes" rows="3">${esc(l.notes)}</textarea></label>
    <div class="full">${tasksEditHtml(l)}</div>
  </div>
  ${isNew?'':`<h3>יומן</h3>
  <div style="display:flex;gap:6px"><input id="f-log" class="login" style="flex:1" placeholder="מה קרה? למשל: דיברנו, ביקשה קליפים"><button class="btn" id="logAdd">הוסף</button></div>
  <ul class="log" id="logUl">${(l.log||[]).map((e,i)=>`<li><time>${new Date(e.t).toLocaleDateString('he-IL')}</time>${esc(e.text)}<button type="button" class="lgx" data-dellog="${i}" aria-label="מחיקת רישום">✕</button></li>`).join('')||'<li style="color:var(--mute)">אין רישומים עדיין</li>'}</ul>
  <h3>תבניות הודעה</h3>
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
  if(t.id==='tkMore'){tasksAll=!tasksAll;renderTasks();return}
  if(t.closest('[data-openlead]')){const l=leads.find(x=>x.id===t.closest('[data-openlead]').dataset.openlead);if(l)editor(l,false);return}
  if(t.id==='tkAdd'){
    const tx=$('#tkText').value.trim();if(!tx){$('#tkText').focus();return}
    readForm(editing.l);
    (editing.l.tasks=editing.l.tasks||[]).push(newTask(tx,$('#tkShow').value,$('#tkDue').value));
    editor(editing.l,editing.isNew,true);return;
  }
  if(t.dataset.deltask){readForm(editing.l);editing.l.tasks=(editing.l.tasks||[]).filter(k=>k.id!==t.dataset.deltask);editor(editing.l,editing.isNew,true);return}
  if(t.closest('.rtk'))return;
  {const cr=t.closest('.crow');if(cr){expanded.add(cr.dataset.ex);render();return}
   if(view==='contact'&&t.closest('.row .nm')){const r=t.closest('.row');expanded.delete(r.dataset.id);render();return}}
  if(t.closest('#seg button')){view=t.closest('#seg button').dataset.v;try{localStorage.setItem('crm.view',view)}catch{}render();return}
  if(t.closest('#status')||t.id==='syncBtn'){App.syncPanel();return}
  if(t.id==='addShowP'){addShowName($('#newShowP').value);showsPanel();return}
  if(t.dataset.rmshow!==undefined){shows.splice(+t.dataset.rmshow,1);saveShows();showsPanel();return}
  if(t.id==='del'){if(t.dataset.sure){remove(openId);closeOv()}else{t.dataset.sure=1;t.textContent='לחץ שוב למחיקה סופית'}return}
  if(t.id==='logAdd'){
    const v=$('#f-log').value.trim();if(!v)return;
    const l=editing.l;readForm(l);addLog(l,v);persist(l);editor(l,false,true);return;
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
  if(e.target.dataset&&e.target.dataset.pshow!==undefined){const n=e.target.dataset.pshow,v=e.target.value.trim();if(v)partners[n]=v;else delete partners[n];saveShows();if(e.target.closest('#pbox')){const g=$('#pgroups');if(g)g.innerHTML=partnerGroups(visible(),today());const b=$('#pbox'),m=showNames().filter(x=>!splitP(partners[x]).length).length;if(b)b.querySelector('summary').innerHTML='שותפים למופעים'+(m?` <small>(${m} ללא שותף)</small>`:'')}else render();return}
  const c=e.target.classList;
  if(c&&c.contains('tcb')){toggleTask(e.target.dataset.l,e.target.dataset.t,e.target.checked);return}
  if(c&&c.contains('etc')){const k=(editing.l.tasks||[]).find(x=>x.id===e.target.dataset.t);if(k){k.done=e.target.checked;k.doneAt=k.done?Date.now():0;e.target.nextElementSibling.classList.toggle('dn',k.done)}return}
  if(e.target.classList?.contains('s-on')){const sh=e.target.closest('.sh');sh.querySelector('.shb').hidden=!e.target.checked;
    const tg=sh.querySelector('.tog');tg.hidden=!e.target.checked;sh.classList.remove('collapsed');tg.textContent='צמצום ▴';return}
  const id=e.target.dataset?.stage;
  if(id){const l=leads.find(x=>x.id===id);if(!l)return;l.stage=e.target.value;addLog(l,'שלב שונה ל: '+stageOf(l.stage).n);persist(l)}
});
document.addEventListener('toggle',e=>{if(e.target.id==='pbox')pboxOpen=e.target.open},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeOv()});
$('#q').addEventListener('input',render);
addEventListener('scroll',()=>{const y=scrollY;$('#tools').classList.toggle('stuck',y>90);$('#up').classList.toggle('on',y>500)},{passive:true});

/* ---------- אתחול ---------- */
window.App={
  getData:()=>({leads:JSON.parse(JSON.stringify(leads)),deleted:Object.assign({},deleted),shows:shows.slice(),partners:Object.assign({},partners),showsUpdated}),
  replaceData:d=>{leads=d.leads;deleted=d.deleted;if(d.showsUpdated>showsUpdated){shows=d.shows;partners=d.partners||partners;showsUpdated=d.showsUpdated;try{localStorage.setItem(LSS,JSON.stringify(shows));localStorage.setItem(LSP,JSON.stringify(partners));localStorage.setItem(LSU,String(showsUpdated))}catch{}}saveLocal();render()},
  onChange:f=>listeners.push(f),
  toast:m=>toast(m,null),
  canSync:()=>true,
  syncPanel:()=>{panel('סנכרון והגדרות','<h3 style="margin-top:0">Google Drive</h3><div id="syncBox"></div><h3>הצעות מאנשי הקשר</h3><div id="ctBox"></div>','');DriveSync.renderSettings($('#syncBox'));Contacts.renderSettings($('#ctBox'))}
};
leads=loadLocal();render();
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
