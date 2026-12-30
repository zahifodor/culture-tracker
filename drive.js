'use strict';
/* סנכרון לגוגל דרייב: קובץ גלוי בדרייב של המשתמש, הרשאת drive.file בלבד */
const DriveSync = (() => {
  const CLIENT_ID = window.PROMPTER_GOOGLE_CLIENT_ID || '';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FILE_NAME = 'מעקב רכזי תרבות - גיבוי אוטומטי.json';
  const K = { on: 'crm.drive.on', last: 'crm.drive.last', tok: 'crm.drive.tok', email: 'crm.drive.email' };
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(K.tok)) || {}; } catch {}
  let token = saved.t || null, tokenExp = saved.e || 0, tokenClient = null, pendingResolve = null, pendingReject = null;
  let busy = false, pushTimer = 0, lastErr = '', listening = false, dirty = true, again = false, lastSilent = 0;
  const enabled = () => localStorage.getItem(K.on) === '1';
  const configured = () => !!CLIENT_ID;
  const hasToken = () => token && Date.now() < tokenExp - 60000;

  function loadGis() {
    return new Promise((res, rej) => {
      if (window.google && google.accounts && google.accounts.oauth2) return res();
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(); s.onerror = () => rej(new Error('gis')); document.head.appendChild(s);
    });
  }
  function listen() { if (listening) return; listening = true; App.onChange(() => { dirty = true; schedulePush(); }); }
  async function init() {
    refreshBadge();
    if (!configured()) return;
    try {
      await loadGis();
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: SCOPE,
        callback: r => {
          if (r.error) { pendingReject && pendingReject(r); }
          else { token = r.access_token; tokenExp = Date.now() + (r.expires_in || 3600) * 1000; localStorage.setItem(K.tok, JSON.stringify({ t: token, e: tokenExp })); pendingResolve && pendingResolve(token); rememberEmail(); }
          pendingResolve = pendingReject = null; refreshBadge();
        },
        error_callback: e => { pendingReject && pendingReject(e); pendingResolve = pendingReject = null; refreshBadge(); },
      });
    } catch { lastErr = 'אין חיבור לגוגל'; }
    refreshBadge();
    if (enabled()) { listen(); setTimeout(pull, 300); }
  }
  // חייב להיקרא ישירות מלחיצה של המשתמש
  function connect(consent) {
    if (!tokenClient) { App.toast('החיבור לגוגל עדיין נטען, נסו שוב בעוד רגע'); return Promise.reject(); }
    return new Promise((res, rej) => {
      pendingResolve = res; pendingReject = rej;
      const hint = localStorage.getItem(K.email);
      tokenClient.requestAccessToken(consent ? { prompt: 'consent' } : Object.assign({ prompt: '' }, hint ? { login_hint: hint } : {}));
    });
  }
  async function api(path, opts = {}) {
    const r = await fetch('https://www.googleapis.com' + path, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {}) }));
    if (r.status === 401) { token = null; localStorage.removeItem(K.tok); refreshBadge(); throw new Error('auth'); }
    if (!r.ok) throw new Error('http ' + r.status);
    return r;
  }
  async function rememberEmail() {
    try { const j = await api('/drive/v3/about?fields=user(emailAddress)').then(r => r.json()); if (j.user && j.user.emailAddress) localStorage.setItem(K.email, j.user.emailAddress); } catch {}
  }
  // חידוש חיבור אוטומטי בנגיעה הראשונה (גוגל דורש פעולה של המשתמש)
  let lastAuto = 0;
  document.addEventListener('pointerup', () => {
    if (!enabled() || hasToken() || !tokenClient || !navigator.onLine) return;
    if (document.getElementById('ov').classList.contains('on')) return;
    if (Date.now() - lastAuto < 60000) return;
    lastAuto = Date.now();
    connect(false).then(sync).catch(() => {});
  }, true);
  async function listFiles() {
    const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
    const j = await api(`/drive/v3/files?q=${q}&spaces=drive&fields=files(id,createdTime)&orderBy=createdTime`).then(r => r.json());
    return (j.files || []).map(f => f.id);
  }
  async function upload(id, body) {
    if (id) {
      await api(`/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
      return id;
    }
    const meta = { name: FILE_NAME, mimeType: 'application/json' };
    const b = 'crmboundary' + Date.now();
    const multipart = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
    const j = await api('/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: multipart }).then(r => r.json());
    return j.id;
  }
  // איחוד: הרשומה העדכנית ביותר מנצחת; מחיקה מנצחת אם היא חדשה מהעדכון האחרון
  function merge(local, remote) {
    const deleted = Object.assign({}, remote.deleted || {});
    Object.keys(local.deleted || {}).forEach(k => { deleted[k] = Math.max(deleted[k] || 0, local.deleted[k]); });
    const byId = new Map();
    [...(remote.leads || []), ...(local.leads || [])].forEach(s => {
      const cur = byId.get(s.id);
      if (!cur || (s.updated || 0) >= (cur.updated || 0)) byId.set(s.id, s);
    });
    const leads = [...byId.values()].filter(s => !(deleted[s.id] && deleted[s.id] >= (s.updated || 0)));
    const rNewer = (remote.showsUpdated || 0) > (local.showsUpdated || 0);
    const sdata = {}, sa = local.sdata || {}, sb = remote.sdata || {};
    new Set([...Object.keys(sa), ...Object.keys(sb)]).forEach(k => { const a = sa[k], b = sb[k]; sdata[k] = !a ? b : !b ? a : ((b.u || 0) > (a.u || 0) ? b : a); });
    const dm = new Map(); [...(remote.dir || []), ...(local.dir || [])].forEach(r => { const c = dm.get(r.id); if (!c || (r.u || 0) >= (c.u || 0)) dm.set(r.id, r); });
    return { leads, deleted, sdata, dir: [...dm.values()], shows: rNewer ? remote.shows : local.shows, partners: rNewer ? (remote.partners || local.partners || {}) : (local.partners || remote.partners || {}), showsUpdated: Math.max(remote.showsUpdated || 0, local.showsUpdated || 0) };
  }
  // חידוש שקט של ההרשאה (בלי לחיצה), כדי שהסנכרון ימשיך לבד גם אחרי שעה
  function trySilent() {
    if (!enabled() || !tokenClient || !navigator.onLine) return Promise.resolve(false);
    if (Date.now() - lastSilent < 90000) return Promise.resolve(hasToken());
    lastSilent = Date.now();
    return new Promise(res => {
      const t = setTimeout(() => res(hasToken()), 12000);
      pendingResolve = () => { clearTimeout(t); res(true); };
      pendingReject = () => { clearTimeout(t); res(false); };
      try {
        const hint = localStorage.getItem(K.email);
        tokenClient.requestAccessToken(Object.assign({ prompt: '' }, hint ? { login_hint: hint } : {}));
      } catch { clearTimeout(t); res(false); }
    });
  }
  async function sync() {
    if (busy) { again = true; return; }
    if (!hasToken() || Date.now() > tokenExp - 300000) { busy = true; refreshBadge(); await trySilent(); busy = false; if (!hasToken()) { refreshBadge(); return; } }
    busy = true; again = false; lastErr = ''; refreshBadge();
    try {
      const ids = await listFiles();
      let merged = App.getData();
      for (const id of ids) {
        try {
          const remote = await api(`/drive/v3/files/${id}?alt=media`).then(r => r.json());
          if (remote && Array.isArray(remote.leads)) merged = merge(merged, remote);
        } catch (e) { if (e.message === 'auth') throw e; }
      }
      App.replaceData(merged);
      const body = JSON.stringify({ app: 'culture-tracker', version: 1, saved: Date.now(), leads: merged.leads, deleted: merged.deleted, shows: merged.shows, partners: merged.partners, sdata: merged.sdata, dir: merged.dir, showsUpdated: merged.showsUpdated });
      if (dirty || !ids.length) { dirty = false; await upload(ids[0] || null, body); }
      for (const extra of ids.slice(1)) {
        try { await api(`/drive/v3/files/${extra}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }); } catch {}
      }
      localStorage.setItem(K.last, Date.now());
    } catch (e) { lastErr = e.message === 'auth' ? 'צריך להתחבר מחדש' : 'הסנכרון נכשל, ננסה שוב'; }
    busy = false; refreshBadge();
    if (again) { again = false; setTimeout(sync, 300); }
  }
  function pull() { if (enabled() && App.canSync() && navigator.onLine) sync(); }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pull();
    else if (pushTimer) { clearTimeout(pushTimer); pushTimer = 0; sync(); }
  });
  window.addEventListener('online', pull);
  window.addEventListener('focus', pull);
  setInterval(() => { if (document.visibilityState === 'visible') pull(); }, 20000);
  function schedulePush() {
    if (!enabled()) { refreshBadge(); return; }
    clearTimeout(pushTimer); pushTimer = setTimeout(() => { pushTimer = 0; sync(); }, 1200);
  }
  function ago(t) {
    if (!t) return 'עוד לא סונכרן';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'סונכרן עכשיו'; if (m < 60) return `סונכרן לפני ${m} דק׳`;
    const h = Math.round(m / 60); if (h < 24) return `סונכרן לפני ${h} שע׳`;
    return `סונכרן לפני ${Math.round(h / 24)} ימים`;
  }
  function refreshBadge() {
    const el = document.getElementById('status'); if (!el) return;
    el.classList.remove('ok');
    if (!configured() || !enabled()) { el.textContent = '☁ שמירה במכשיר בלבד'; return; }
    if (busy) { el.textContent = '☁ מסנכרן…'; return; }
    if (!hasToken()) { el.textContent = '☁ לחצו לחיבור מחדש'; return; }
    el.textContent = '☁ ' + (lastErr || ago(+localStorage.getItem(K.last)));
    if (!lastErr) el.classList.add('ok');
  }
  function renderSettings(box) {
    if (!configured()) { box.innerHTML = '<p class="hint">הסנכרון לגוגל דרייב עוד לא הופעל באפליקציה הזו.</p>'; return; }
    if (!enabled()) {
      box.innerHTML = `<p class="hint">כל השינויים יישמרו אוטומטית לקובץ בגוגל דרייב שלכם, ויופיעו גם בטלפון, במחשב ובכל מכשיר אחר שתתחברו בו.</p><div class="syncrow"><button class="btn pri" id="dConnect">חיבור לגוגל דרייב</button></div>`;
      box.querySelector('#dConnect').onclick = () => connect(true).then(() => { localStorage.setItem(K.on, '1'); listen(); return sync(); }).then(() => { renderSettings(box); App.toast('מחובר לגוגל דרייב'); }).catch(() => App.toast('החיבור בוטל'));
      return;
    }
    box.innerHTML = `<p class="hint" id="dState">${lastErr || ago(+localStorage.getItem(K.last))}</p><div class="syncrow"><button class="btn" id="dNow">סנכרון עכשיו</button><button class="btn danger" id="dOff">ניתוק</button></div>`;
    box.querySelector('#dNow').onclick = () => (hasToken() ? Promise.resolve() : connect(false)).then(sync).then(() => renderSettings(box)).catch(() => {});
    box.querySelector('#dOff').onclick = () => {
      const t = token; localStorage.removeItem(K.on); localStorage.removeItem(K.tok); localStorage.removeItem(K.email); token = null;
      try { if (t && window.google) google.accounts.oauth2.revoke(t); } catch {}
      renderSettings(box); refreshBadge();
    };
  }
  setInterval(refreshBadge, 60000);
  return { init, renderSettings, sync, merge };
})();
DriveSync.init();
