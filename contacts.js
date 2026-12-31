'use strict';
/* הצעות מאנשי הקשר של גוגל בזמן הקלדת שם. הרשאת קריאה בלבד (contacts.readonly) */
const Contacts = (() => {
  const CLIENT_ID = window.PROMPTER_GOOGLE_CLIENT_ID || '';
  const SCOPE = 'https://www.googleapis.com/auth/contacts.readonly';
  const KC = 'crm.contacts', KT = 'crm.contacts.tok', KU = 'crm.contacts.updated';
  let list = []; try { list = JSON.parse(localStorage.getItem(KC)) || []; } catch {}
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KT)) || {}; } catch {}
  let token = saved.t || null, exp = saved.e || 0, client = null, pendRes = null, pendRej = null, lastErr = '', busy = false;
  const hasToken = () => token && Date.now() < exp - 60000;

  function loadGis() {
    return new Promise((res, rej) => {
      if (window.google && google.accounts && google.accounts.oauth2) return res();
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error('gis')); document.head.appendChild(s);
    });
  }
  async function ready() {
    if (client || !CLIENT_ID) return !!client;
    try {
      await loadGis();
      client = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: SCOPE,
        callback: r => {
          if (r.error) { pendRej && pendRej(r); }
          else { token = r.access_token; exp = Date.now() + (r.expires_in || 3600) * 1000; try { localStorage.setItem(KT, JSON.stringify({ t: token, e: exp })); } catch {} pendRes && pendRes(token); }
          pendRes = pendRej = null;
        },
        error_callback: e => { pendRej && pendRej(e); pendRes = pendRej = null; },
      });
    } catch { lastErr = 'אין חיבור לגוגל'; }
    return !!client;
  }
  // חייב להיקרא ישירות מלחיצה של המשתמש
  function connect() {
    if (!client) { App.toast('החיבור לגוגל עדיין נטען, נסו שוב בעוד רגע'); return Promise.reject(); }
    return new Promise((res, rej) => { pendRes = res; pendRej = rej; client.requestAccessToken({ prompt: hasToken() ? '' : 'consent' }); });
  }
  async function refresh() {
    if (busy || !hasToken()) return false;
    busy = true; lastErr = '';
    try {
      const out = []; let pt = '';
      do {
        const url = 'https://people.googleapis.com/v1/people/me/connections?personFields=names,phoneNumbers,emailAddresses&pageSize=1000&sortOrder=FIRST_NAME_ASCENDING' + (pt ? '&pageToken=' + encodeURIComponent(pt) : '');
        const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
        if (r.status === 401) { token = null; throw new Error('auth'); }
        if (r.status === 403) throw new Error('api');
        if (!r.ok) throw new Error('http');
        const j = await r.json();
        (j.connections || []).forEach(p => {
          const n = p.names && p.names[0] && p.names[0].displayName;
          if (!n) return;
          out.push({ n, t: (p.phoneNumbers && p.phoneNumbers[0] && p.phoneNumbers[0].value) || '', e: (p.emailAddresses && p.emailAddresses[0] && p.emailAddresses[0].value) || '' });
        });
        pt = j.nextPageToken || '';
      } while (pt);
      list = out;
      try { localStorage.setItem(KC, JSON.stringify(list)); localStorage.setItem(KU, String(Date.now())); } catch {}
    } catch (e) {
      lastErr = e.message === 'api' ? 'גוגל סירבה. בדקו שההרשאה לאנשי קשר הופעלה בפרויקט (People API)' : e.message === 'auth' ? 'צריך להתחבר מחדש' : 'הטעינה נכשלה, נסו שוב';
    }
    busy = false; return !lastErr;
  }
  function clearAll() {
    const t = token; token = null; list = [];
    [KC, KT, KU].forEach(k => localStorage.removeItem(k));
    try { if (t && window.google) google.accounts.oauth2.revoke(t); } catch {}
  }

  /* ---------- הצעות בזמן הקלדה ---------- */
  function closeSugg() { document.querySelectorAll('.sugg').forEach(e => e.remove()); }
  function suggest(inp) {
    closeSugg();
    const q = inp.value.trim().toLowerCase();
    if (q.length < 2 || !list.length) return;
    const m = list.filter(c => c.n.toLowerCase().includes(q)).slice(0, 6);
    if (!m.length) return;
    const box = document.createElement('div'); box.className = 'sugg';
    m.forEach(c => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sg';
      const a = document.createElement('b'); a.textContent = c.n;
      const d = document.createElement('span'); d.textContent = c.t || c.e || 'ללא טלפון';
      if (c.t) d.dir = 'ltr';
      b.append(a, d);
      b.addEventListener('click', ev => { ev.preventDefault(); fill(c); });
      box.appendChild(b);
    });
    inp.closest('label').appendChild(box);
  }
  function fill(c) {
    const set = (id, v, force) => { const el = document.getElementById(id); if (el && v && (force || !el.value.trim())) el.value = v; };
    set('f-name', c.n, true); set('f-phone', c.t); set('f-email', c.e);
    closeSugg();
    App.toast(c.t ? 'נוסף הטלפון של ' + c.n : 'לאיש הקשר הזה אין טלפון בגוגל');
  }
  document.addEventListener('input', e => { if (e.target && e.target.id === 'f-name') suggest(e.target); });
  document.addEventListener('focusout', e => { if (e.target && e.target.id === 'f-name') setTimeout(closeSugg, 250); });

  function renderSettings(box) {
    if (!CLIENT_ID) { box.innerHTML = '<p class="hint">לא הוגדר מזהה לקוח של גוגל.</p>'; return; }
    const n = list.length;
    box.innerHTML = (n
      ? `<p class="hint">${n} אנשי קשר טעונים. כשתתחילו להקליד שם בכרטיס ליד, יופיעו הצעות.${lastErr ? ' ' + lastErr : ''}</p><div class="syncrow"><button class="btn" id="cRef">רענון</button><button class="btn danger" id="cOff">ניתוק</button></div>`
      : `<p class="hint">כשתקלידו שם בכרטיס ליד, יופיעו הצעות מאנשי הקשר שלכם בגוגל, והטלפון יתמלא לבד. הרשאה לקריאה בלבד, והרשימה נשמרת רק במכשיר הזה.${lastErr ? '<br><b>' + lastErr + '</b>' : ''}</p><div class="syncrow"><button class="btn pri" id="cOn">חיבור לאנשי הקשר</button></div>`);
    ready();
    const on = box.querySelector('#cOn'), ref = box.querySelector('#cRef'), off = box.querySelector('#cOff');
    const run = () => (hasToken() ? Promise.resolve() : connect()).then(refresh).then(ok => { renderSettings(box); App.toast(ok ? 'אנשי הקשר נטענו' : (lastErr || 'נכשל')); }).catch(() => App.toast('החיבור בוטל'));
    if (on) on.onclick = run;
    if (ref) ref.onclick = run;
    if (off) off.onclick = () => { clearAll(); renderSettings(box); };
  }
  return { renderSettings, ready, all: () => list, hasToken, connect, refresh, lastError: () => lastErr };
})();
