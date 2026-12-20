// =====================================================================
// TugasKu — daftar tugas harian tim
// Dibuat oleh Anri (@dcknr)
// ---------------------------------------------------------------------
// Data model
//   member: { id, name, role, order, active, createdAt }
//   task:   { id, memberId, title, note, createdDate:'YYYY-MM-DD',
//             doneDate:'YYYY-MM-DD'|null, createdAt }
// Aturan:
//   - Tugas tampil di hari D jika createdDate <= D dan (belum selesai
//     atau doneDate >= D). Jadi tugas yang belum dicentang otomatis
//     "terbawa" ke hari kerja berikutnya.
//   - Lama pengerjaan = jumlah hari kerja (Sen–Jum) dari createdDate
//     sampai doneDate, inklusif. Selesai di hari yang sama = 1 hari.
// =====================================================================
import { firebaseConfig } from './firebase-config.js';

/* ---------------- utilitas ---------------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const dow = s => parse(s).getDay();
const isWeekend = s => { const w = dow(s); return w === 0 || w === 6; };
const today = () => iso(new Date());
const toWorkday = (s, dir = -1) => { while (isWeekend(s)) s = addDays(s, dir); return s; };
const nextWorkday = s => toWorkday(addDays(s, 1), 1);
const prevWorkday = s => toWorkday(addDays(s, -1), -1);
const weekMonday = s => { const w = dow(s); return addDays(s, w === 0 ? -6 : 1 - w); };

// jumlah hari kerja a..b inklusif
function workdays(a, b) {
  if (!a || !b || b < a) return 0;
  const days = Math.round((parse(b) - parse(a)) / 864e5) + 1;
  let n = Math.floor(days / 7) * 5;
  const w0 = parse(a).getDay();
  for (let i = 0; i < days % 7; i++) { const x = (w0 + i) % 7; if (x !== 0 && x !== 6) n++; }
  return n;
}
const fmt = (s, o) => parse(s).toLocaleDateString('id-ID', o);
const fmtLong = s => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtMid = s => fmt(s, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = s => fmt(s, { day: 'numeric', month: 'short' });
const fmtWeek = mon => {
  const fri = addDays(mon, 4), a = parse(mon), b = parse(fri);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${fmt(fri, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  return `${fmtShort(mon)} – ${fmt(fri, { day: 'numeric', month: 'short', year: 'numeric' })}`;
};
function isoWeek(s) {
  const d = parse(s); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7);
}
const dec = n => n.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const initials = n => { const w = String(n || '?').trim().split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase(); };
const COLORS = ['#4f46e5', '#0e7490', '#be185d', '#c2410c', '#15803d', '#7c3aed', '#a16207', '#b91c1c', '#0369a1', '#4d7c0f'];
const colorOf = m => m?.color || COLORS[Math.abs([...(m?.id || 'x')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % COLORS.length];
const safeName = s => String(s).replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '_') || 'TugasKu';

/* ---------------- ikon ---------------- */
const svg = (d, w = 18, sw = 2) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  check: (w = 13, c = '#fff') => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  share: svg('<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
  left: svg('<path d="M15 6l-6 6 6 6"/>', 18, 2.2),
  right: svg('<path d="M9 6l6 6-6 6"/>', 18, 2.2),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18, 2.4),
  up: svg('<path d="M6 15l6-6 6 6"/>', 18, 2.2),
  down: svg('<path d="M6 9l6 6 6-6"/>', 18, 2.2),
  dots: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>',
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 18, 2.2),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 20),
  tHarian: svg('<rect x="4" y="4" width="16" height="17" rx="3"/><path d="M8 11l2.5 2.5L16 8M8 17h8"/>', 22),
  tRingkasan: svg('<path d="M5 20V11M12 20V5M19 20v-6"/>', 22),
  tTim: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>', 22),
  tSetelan: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>', 22),
};

/* ---------------- state ---------------- */
const S = {
  view: 'harian',
  date: toWorkday(today()),
  week: weekMonday(today()),
  members: [], tasks: [],
  mode: 'local', ready: false, authReady: false, user: null,
  expanded: new Set(), focus: null, installEvt: null,
};

function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
const run = p => Promise.resolve(p).catch(e => { console.error(e); toast('Gagal: ' + (e.message || e)); });

/* ---------------- penyimpanan ---------------- */
const LS_KEY = 'tugasku-v1';

function makeLocal() {
  let data;
  try { data = JSON.parse(localStorage.getItem(LS_KEY)); } catch { }
  if (!data || !Array.isArray(data.members)) data = { members: [], tasks: [] };
  const sync = () => { S.members = data.members; S.tasks = data.tasks; };
  const save = () => {
    try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch { toast('Penyimpanan penuh / diblokir browser'); }
    sync(); render();
  };
  return {
    start() { sync(); S.ready = true; S.authReady = true; render(); },
    async put(col, obj) { const a = data[col], i = a.findIndex(x => x.id === obj.id); if (i >= 0) a[i] = obj; else a.push(obj); save(); },
    async patch(col, id, p) { const o = data[col].find(x => x.id === id); if (o) Object.assign(o, p); save(); },
    async del(col, id) { data[col] = data[col].filter(x => x.id !== id); save(); },
    async delMany(col, ids) { const s = new Set(ids); data[col] = data[col].filter(x => !s.has(x.id)); save(); },
    async replaceAll(d) { data = { members: d.members || [], tasks: d.tasks || [] }; save(); },
  };
}

async function makeFirebase() {
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const [{ initializeApp }, A, F] = await Promise.all([
    import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch { db = F.getFirestore(app); }
  let unsubs = [];
  const col = name => F.collection(db, 'users', S.user.uid, name);
  const ref = (c, id) => F.doc(col(c), id);
  async function batchOps(ops) {
    for (let i = 0; i < ops.length; i += 400) {
      const b = F.writeBatch(db);
      for (const [k, c, x] of ops.slice(i, i + 400)) k === 'd' ? b.delete(ref(c, x)) : b.set(ref(c, x.id), x);
      await b.commit();
    }
  }
  return {
    start() {
      A.onAuthStateChanged(auth, u => {
        unsubs.forEach(f => f()); unsubs = [];
        S.user = u; S.members = []; S.tasks = []; S.ready = false; S.authReady = true;
        if (!u) { render(); return; }
        let got = 0;
        for (const name of ['members', 'tasks']) {
          let first = true;
          unsubs.push(F.onSnapshot(col(name), snap => {
            S[name] = snap.docs.map(d => d.data());
            if (first) { first = false; if (++got === 2) S.ready = true; }
            render();
          }, err => toast('Firestore: ' + err.message, 5000)));
        }
        render();
      });
    },
    login: (e, p) => A.signInWithEmailAndPassword(auth, e, p),
    logout: () => A.signOut(auth),
    // tidak di-await di UI: perubahan langsung tampil dari cache lokal, sinkron saat online
    put: (c, o) => F.setDoc(ref(c, o.id), o),
    patch: (c, id, p) => F.updateDoc(ref(c, id), p),
    del: (c, id) => F.deleteDoc(ref(c, id)),
    delMany: (c, ids) => batchOps(ids.map(id => ['d', c, id])),
    replaceAll: d => batchOps([
      ...S.members.map(m => ['d', 'members', m.id]), ...S.tasks.map(t => ['d', 'tasks', t.id]),
      ...(d.members || []).map(m => ['s', 'members', m]), ...(d.tasks || []).map(t => ['s', 'tasks', t]),
    ]),
  };
}

let DB;

/* ---------------- query ---------------- */
const activeMembers = () => allMembers().filter(m => m.active !== false);
const allMembers = () => [...S.members].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
const memberById = id => S.members.find(m => m.id === id);
const taskById = id => S.tasks.find(t => t.id === id);
const ageOn = (t, d) => Math.max(1, workdays(t.createdDate, d));
const doneDays = t => Math.max(1, workdays(t.createdDate, t.doneDate));

function tasksOn(memberId, d) {
  return S.tasks
    .filter(t => t.memberId === memberId && t.createdDate <= d && (!t.doneDate || t.doneDate >= d))
    .sort((a, b) => (a.doneDate === d) - (b.doneDate === d) || a.createdDate.localeCompare(b.createdDate) || (a.createdAt || 0) - (b.createdAt || 0));
}
function dayStats(memberId, d) {
  const ts = tasksOn(memberId, d);
  const done = ts.filter(t => t.doneDate === d).length;
  return { ts, total: ts.length, done, open: ts.length - done, carried: ts.filter(t => t.createdDate < d).length, fresh: ts.filter(t => t.createdDate === d).length };
}
function weekStats(memberId, mon) {
  const fri = addDays(mon, 4), t0 = today();
  const asOf = fri <= t0 ? fri : t0;
  const ts = S.tasks.filter(t => t.memberId === memberId);
  const done = ts.filter(t => t.doneDate && t.doneDate >= mon && t.doneDate <= fri)
    .map(t => ({ ...t, days: doneDays(t) })).sort((a, b) => a.doneDate.localeCompare(b.doneDate) || (a.createdAt || 0) - (b.createdAt || 0));
  const open = asOf < mon ? [] : ts.filter(t => t.createdDate <= asOf && (!t.doneDate || t.doneDate > asOf))
    .map(t => ({ ...t, days: ageOn(t, asOf) })).sort((a, b) => b.days - a.days);
  const created = ts.filter(t => t.createdDate >= mon && t.createdDate <= fri).length;
  const avg = done.length ? done.reduce((s, t) => s + t.days, 0) / done.length : 0;
  const perDay = [0, 1, 2, 3, 4].map(i => done.filter(t => t.doneDate === addDays(mon, i)).length);
  const rate = done.length + open.length ? Math.round(done.length / (done.length + open.length) * 100) : 0;
  return { done, open, created, avg, perDay, rate, asOf, future: asOf < mon };
}
function teamWeek(mon) {
  const per = activeMembers().map(m => ({ m, s: weekStats(m.id, mon) }));
  // anggota nonaktif tapi punya aktivitas di minggu itu tetap dihitung
  allMembers().filter(m => m.active === false).forEach(m => { const s = weekStats(m.id, mon); if (s.done.length) per.push({ m, s }); });
  const done = per.reduce((a, x) => a + x.s.done.length, 0);
  const open = per.reduce((a, x) => a + x.s.open.length, 0);
  const sumDays = per.reduce((a, x) => a + x.s.done.reduce((b, t) => b + t.days, 0), 0);
  return { per, done, open, avg: done ? sumDays / done : 0, rate: done + open ? Math.round(done / (done + open) * 100) : 0, created: per.reduce((a, x) => a + x.s.created, 0) };
}
const ageBadge = n => n >= 4 ? 'b-bad' : n >= 2 ? 'b-warn' : '';

/* ---------------- render ---------------- */
function render() {
  const app = $('#app');
  // simpan ketikan yang belum dikirim
  const keep = {};
  document.querySelectorAll('form[data-add] textarea').forEach(t => { if (t.value) keep[t.closest('form').dataset.add] = t.value; });
  const focused = document.activeElement?.closest?.('form[data-add]')?.dataset.add;
  const scrollY = window.scrollY;

  let html;
  if (S.mode === 'firebase' && S.authReady && !S.user) html = viewLogin();
  else if (!S.ready) html = `<div class="login"><div class="spin" aria-label="Memuat"></div></div>`;
  else html = ({ harian: viewHarian, ringkasan: viewRingkasan, tim: viewTim, setelan: viewSetelan }[S.view])() + viewNav();
  app.innerHTML = html;

  document.querySelectorAll('form[data-add]').forEach(f => {
    const ta = f.querySelector('textarea');
    if (keep[f.dataset.add]) { ta.value = keep[f.dataset.add]; grow(ta); }
  });
  const fid = S.focus || focused;
  if (fid) { const ta = document.querySelector(`form[data-add="${fid}"] textarea`); if (ta) ta.focus({ preventScroll: true }); }
  S.focus = null;
  window.scrollTo(0, scrollY);
}

function viewNav() {
  const b = (v, icon, label) => `<button data-act="tab" data-v="${v}" class="${S.view === v ? 'on' : ''}" ${S.view === v ? 'aria-current="page"' : ''}>${icon}${label}</button>`;
  return `<nav class="bnav" aria-label="Navigasi utama"><div>${b('harian', I.tHarian, 'Harian')}${b('ringkasan', I.tRingkasan, 'Ringkasan')}${b('tim', I.tTim, 'Tim')}${b('setelan', I.tSetelan, 'Pengaturan')}</div></nav>`;
}

function viewHarian() {
  const d = S.date, t0 = today();
  const label = d === t0 ? 'Hari ini' : d === prevWorkday(toWorkday(t0, 1)) && d < t0 ? 'Hari kerja sebelumnya' : d < t0 ? 'Sudah lewat' : 'Akan datang';
  const ms = activeMembers();
  const all = ms.map(m => dayStats(m.id, d));
  const tot = all.reduce((a, x) => a + x.total, 0), dn = all.reduce((a, x) => a + x.done, 0), car = all.reduce((a, x) => a + x.carried, 0);

  const head = `<header class="top">
    <div class="row between">
      <div class="brand"><div class="logo">${I.check(18)}</div><span class="brand-name">TugasKu</span></div>
      <button class="btn sm ghost" data-act="shareDayAll" ${tot ? '' : 'disabled'}>${I.share} Bagikan semua</button>
    </div>
    <div class="row">
      <button class="nav-btn" data-act="prevDay" aria-label="Hari kerja sebelumnya">${I.left}</button>
      <label class="datebox"><b>${esc(fmtMid(d))}</b><small>${label} · minggu ke-${isoWeek(d)}</small>
        <input type="date" value="${d}" data-act="pickDate" aria-label="Pilih tanggal"></label>
      <button class="nav-btn" data-act="nextDay" aria-label="Hari kerja berikutnya">${I.right}</button>
      ${d !== toWorkday(t0) ? `<button class="btn sm" data-act="today">Hari ini</button>` : ''}
    </div>
  </header>`;

  if (!ms.length) return head + `<main><div class="card empty"><b>Belum ada anggota tim</b><span>Tambahkan diri Anda dan anggota tim beserta jabatannya dulu.</span><button class="btn pri" data-act="tab" data-v="tim">Atur tim</button></div></main>`;

  const stats = `<div class="stats c3">
    <div class="stat"><div class="l">Total</div><div class="v num">${tot}</div></div>
    <div class="stat"><div class="l">Selesai</div><div class="v num c-ok">${dn}</div></div>
    <div class="stat"><div class="l">Bawaan</div><div class="v num c-warn">${car}</div></div></div>`;

  const cards = ms.map((m, i) => {
    const st = all[i], c = colorOf(m), pct = st.total ? Math.round(st.done / st.total * 100) : 0;
    const items = st.ts.map(t => {
      const done = t.doneDate === d, n = done ? doneDays(t) : ageOn(t, d);
      const badge = done ? (n > 1 ? `<span class="badge b-ok">${n} hari</span>` : '')
        : (n > 1 ? `<span class="badge ${ageBadge(n)}">Hari ke-${n}</span>` : '');
      return `<li class="task ${done ? 'done' : ''}">
        <button class="chk" data-act="toggle" data-id="${t.id}" role="checkbox" aria-checked="${done}" aria-label="${done ? 'Batalkan centang' : 'Tandai selesai'}: ${esc(t.title)}"><span>${done ? I.check() : ''}</span></button>
        <button class="ttext" data-act="editTask" data-id="${t.id}">${esc(t.title)}${t.note ? `<small>${esc(t.note)}</small>` : ''}</button>${badge}</li>`;
    }).join('');
    return `<section class="card">
      <div class="mhead"><div class="av" style="background:${c}">${esc(initials(m.name))}</div>
        <div class="mname"><b>${esc(m.name)}</b><span>${esc(m.role || '')}</span></div>
        <div class="score num">${st.done}<i>/${st.total}</i></div>
        <button class="share-btn" data-act="shareDay" data-id="${m.id}" aria-label="Bagikan PNG tugas ${esc(m.name)}" ${st.total ? '' : 'disabled'}>${I.share}</button></div>
      <div class="bar"><i style="width:${pct}%;background:${c}"></i></div>
      ${items ? `<ul class="tasks">${items}</ul>` : `<p class="hint">Belum ada tugas hari ini.</p>`}
      <form class="addrow" data-add="${m.id}">
        <label class="sr" for="add-${m.id}">Tambah tugas untuk ${esc(m.name)}</label>
        <textarea id="add-${m.id}" rows="1" enterkeyhint="done" placeholder="Tambah tugas… (Enter)"></textarea>
        <button class="btn pri icon" aria-label="Tambah tugas">${I.plus}</button>
      </form></section>`;
  }).join('');
  return head + stats + `<main>${cards}<p class="hint">Bisa tempel banyak baris sekaligus (1 baris = 1 tugas). Ketuk judul tugas untuk edit, pindah orang, atau hapus. Tugas yang belum dicentang otomatis muncul lagi di hari kerja berikutnya.</p></main>`;
}

function viewRingkasan() {
  const mon = S.week, tw = teamWeek(mon), thisMon = weekMonday(today());
  const label = mon === thisMon ? 'Minggu ini' : mon < thisMon ? 'Minggu lalu' : 'Akan datang';
  const head = `<header class="top">
    <div class="row between"><h1 style="margin:0;font-size:20px">Ringkasan</h1>
      <button class="btn sm pri" data-act="shareWeekAll" ${tw.per.length ? '' : 'disabled'}>${I.share} PNG tim</button></div>
    <div class="row">
      <button class="nav-btn" data-act="prevWeek" aria-label="Minggu sebelumnya">${I.left}</button>
      <div class="datebox"><b>${esc(fmtWeek(mon))}</b><small>${mon === thisMon || mon === addDays(thisMon, -7) ? label : 'Minggu ke-' + isoWeek(mon)} · Senin–Jumat</small></div>
      <button class="nav-btn" data-act="nextWeek" aria-label="Minggu berikutnya">${I.right}</button>
      ${mon !== thisMon ? `<button class="btn sm" data-act="thisWeek">Minggu ini</button>` : ''}
    </div></header>`;
  if (!tw.per.length) return head + `<main><div class="card empty"><b>Belum ada anggota tim</b><button class="btn pri" data-act="tab" data-v="tim">Atur tim</button></div></main>`;

  const stats = `<div class="stats c2">
    <div class="stat"><div class="l">Tugas selesai</div><div class="v num c-ok">${tw.done}</div></div>
    <div class="stat"><div class="l">Masih berjalan</div><div class="v num c-warn">${tw.open}</div></div>
    <div class="stat"><div class="l">Rata-rata / tugas</div><div class="v num">${tw.done ? dec(tw.avg) : '–'} <small>hari</small></div></div>
    <div class="stat"><div class="l">Tingkat selesai</div><div class="v num c-pri">${tw.done + tw.open ? tw.rate + '%' : '–'}</div></div></div>`;

  const DN = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'];
  const cards = tw.per.map(({ m, s }) => {
    const c = colorOf(m), max = Math.max(1, ...s.perDay), ex = S.expanded.has(m.id), LIM = 5;
    const doneList = (ex ? s.done : s.done.slice(0, LIM)).map(t => `<div class="li"><span>${esc(t.title)}</span><b class="c-ok">${t.days} hari</b></div>`).join('');
    const openList = (ex ? s.open : s.open.slice(0, LIM)).map(t => `<div class="li"><span>${esc(t.title)}</span><b class="${t.days >= 4 ? '' : 'c-warn'}" style="${t.days >= 4 ? 'color:var(--bad)' : ''}">${t.days} hari</b></div>`).join('');
    const hidden = Math.max(0, s.done.length - LIM) + Math.max(0, s.open.length - LIM);
    const bars = s.perDay.map((n, i) => {
      const day = addDays(mon, i), fut = day > today();
      return `<div><i style="height:${n ? Math.max(8, n / max * 40) : 4}px;background:${n ? c : 'var(--line)'}"></i><span>${DN[i]} ${fut ? '–' : n}</span></div>`;
    }).join('');
    return `<section class="card" style="gap:12px">
      <div class="mhead"><div class="av" style="background:${c}">${esc(initials(m.name))}</div>
        <div class="mname"><b>${esc(m.name)}</b><span>${esc(m.role || '')}${m.active === false ? ' · nonaktif' : ''}</span></div>
        <button class="share-btn" data-act="shareWeek" data-id="${m.id}" aria-label="Bagikan PNG ringkasan ${esc(m.name)}">${I.share}</button></div>
      <div class="mini">
        <div style="background:var(--ok-soft)"><span class="num c-ok">${s.done.length}</span><span>selesai</span></div>
        <div style="background:var(--warn-soft)"><span class="num c-warn">${s.open.length}</span><span>berjalan</span></div>
        <div style="background:var(--chip)"><span class="num">${s.done.length ? dec(s.avg) : '–'}</span><span>hari/tugas</span></div></div>
      <div class="days" aria-label="Tugas selesai per hari">${bars}</div>
      <div>
        <div class="sec">SELESAI MINGGU INI</div>${doneList || '<p class="hint" style="padding:4px 0">Belum ada.</p>'}
        ${s.open.length ? `<div class="sec" style="padding-top:12px">BELUM SELESAI${s.future ? '' : ' (per ' + esc(fmtShort(s.asOf)) + ')'}</div>${openList}` : ''}
        ${hidden || ex ? `<button class="more" data-act="expand" data-id="${m.id}">${ex ? 'Tampilkan lebih sedikit' : '+' + hidden + ' tugas lainnya'}</button>` : ''}
      </div></section>`;
  }).join('');
  return head + stats + `<main>${cards}</main>`;
}

function viewTim() {
  const ms = allMembers(), act = ms.filter(m => m.active !== false);
  const rows = ms.map(m => {
    const open = S.tasks.filter(t => t.memberId === m.id && !t.doneDate).length;
    const idx = act.findIndex(x => x.id === m.id), on = m.active !== false;
    return `<div class="mrow ${on ? '' : 'off'}">
      <div class="av" style="background:${on ? colorOf(m) : '#9a98b4'}">${esc(initials(m.name))}</div>
      <div class="mname" style="margin-left:4px"><b>${esc(m.name)}</b><span>${esc(m.role || '–')} · ${on ? open + ' tugas aktif' : 'nonaktif'}</span></div>
      ${on ? `<button class="ib" data-act="mUp" data-id="${m.id}" aria-label="Naikkan urutan ${esc(m.name)}" ${idx <= 0 ? 'disabled' : ''}>${I.up}</button>
      <button class="ib" data-act="mDown" data-id="${m.id}" aria-label="Turunkan urutan ${esc(m.name)}" ${idx >= act.length - 1 ? 'disabled' : ''}>${I.down}</button>`
        : `<button class="btn sm ghost" data-act="mToggle" data-id="${m.id}">Aktifkan</button>`}
      <button class="ib" data-act="mMenu" data-id="${m.id}" aria-label="Menu ${esc(m.name)}">${I.dots}</button></div>`;
  }).join('');
  return `<header class="top"><div><h1 style="margin:0;font-size:20px">Tim saya</h1>
      <div style="font-size:13px;color:var(--muted);margin-top:2px">${act.length} anggota aktif · urutan ini dipakai di halaman Harian</div></div></header>
    <main>
      <form class="card" id="addMember">
        <b style="font-size:14px">Tambah anggota</b>
        <label class="field">Nama<input name="name" required maxlength="60" placeholder="mis. Rina" autocomplete="off"></label>
        <label class="field">Jabatan<input name="role" maxlength="80" placeholder="mis. Programmer" autocomplete="off"></label>
        <button class="btn pri">Tambah ke tim</button>
      </form>
      ${ms.length ? `<div class="mlist">${rows}</div>` : ''}
      <p class="hint">Menu ⋯ berisi edit nama & jabatan, nonaktifkan (riwayat tetap tersimpan), dan hapus. Anggota nonaktif tidak muncul di Harian.</p>
    </main>`;
}

function viewSetelan() {
  const fb = S.mode === 'firebase';
  return `<header class="top"><h1 style="margin:0;font-size:20px">Pengaturan</h1></header>
  <main>
    <section class="card">
      <b>Penyimpanan</b>
      <p class="hint" style="padding:0">${fb ? `Tersinkron ke Firebase sebagai <b>${esc(S.user?.email || '')}</b>. Tetap bisa dipakai offline; perubahan dikirim saat online.`
      : `Mode lokal: data tersimpan di browser perangkat ini saja. Isi <code>firebase-config.js</code> untuk sinkron antar perangkat.`}</p>
      ${fb ? `<button class="btn" data-act="logout">Keluar</button>` : ''}
    </section>
    ${S.installEvt ? `<section class="card"><b>Instal aplikasi</b><p class="hint" style="padding:0">Pasang TugasKu di layar utama supaya terbuka seperti aplikasi.</p><button class="btn pri" data-act="install">Instal TugasKu</button></section>` : ''}
    <section class="card">
      <b>Cadangan data</b>
      <p class="hint" style="padding:0">${S.members.length} anggota · ${S.tasks.length} tugas tersimpan.</p>
      <div class="grid2"><button class="btn" data-act="export">Ekspor JSON</button><button class="btn" data-act="import">Impor JSON</button></div>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
    </section>
    <p class="hint" style="text-align:center;padding-top:8px">TugasKu v1.0 · Dibuat oleh Anri (@dcknr)</p>
  </main>`;
}

function viewLogin() {
  return `<div class="login"><form id="loginForm">
    <div class="brand" style="justify-content:center"><div class="logo">${I.check(18)}</div><span class="brand-name">TugasKu</span></div>
    <p class="hint" style="text-align:center">Masuk dengan akun yang dibuat di Firebase Authentication.</p>
    <label class="field">Email<input name="email" type="email" autocomplete="username" required></label>
    <label class="field">Password<input name="password" type="password" autocomplete="current-password" required></label>
    <button class="btn pri">Masuk</button>
  </form></div>`;
}

/* ---------------- dialog ---------------- */
function openDialog(title, body, buttons) {
  return new Promise(res => {
    const d = $('#dlg');
    d.innerHTML = `<form method="dialog"><div class="grab"></div>
      <div class="row between"><h2>${esc(title)}</h2><button value="" class="btn icon" style="border:none;background:var(--chip)" aria-label="Tutup" formnovalidate>${I.close}</button></div>
      ${body}<div class="dlg-actions">${buttons.map(b => `<button value="${b.value}" class="btn ${b.cls || ''}" ${b.novalidate ? 'formnovalidate' : ''}>${esc(b.label)}</button>`).join('')}</div></form>`;
    // tombol tutup harus bukan default submit → pindahkan ke akhir urutan DOM secara logika dengan type
    d.querySelector('button[aria-label="Tutup"]').type = 'button';
    d.querySelector('button[aria-label="Tutup"]').onclick = () => d.close('');
    d.returnValue = '';
    d.onclose = () => { const f = d.querySelector('form'); res({ value: d.returnValue, data: Object.fromEntries(new FormData(f)) }); };
    d.onclick = e => { if (e.target === d) d.close(''); };
    d.showModal();
    const first = d.querySelector('textarea,input');
    if (first && !matchMedia('(pointer:coarse)').matches) first.focus();
  });
}
const confirmDlg = (title, msg, okLabel = 'Hapus') =>
  openDialog(title, `<p style="margin:0;font-size:14px;line-height:1.5;color:var(--muted)">${msg}</p>`,
    [{ label: okLabel, value: 'ok', cls: 'pri', }, { label: 'Batal', value: '', novalidate: true }]).then(r => r.value === 'ok');

async function editTask(id) {
  const t = taskById(id); if (!t) return;
  const d = S.date, done = !!t.doneDate;
  const n = done ? doneDays(t) : ageOn(t, toWorkday(today()));
  const info = done
    ? `<div class="info" style="background:var(--ok-soft);color:var(--ok)">${I.clock}<div><b>Selesai</b> ${esc(fmtMid(t.doneDate))} · dikerjakan ${n} hari kerja</div></div>`
    : `<div class="info" style="background:${n >= 4 ? 'var(--bad-soft)' : n >= 2 ? 'var(--warn-soft)' : 'var(--chip)'};color:${n >= 4 ? 'var(--bad)' : n >= 2 ? 'var(--warn)' : 'var(--muted)'}">${I.clock}<div><b>Hari ke-${n}</b> · dibuat ${esc(fmtMid(t.createdDate))} · belum selesai</div></div>`;
  const opts = allMembers().filter(m => m.active !== false || m.id === t.memberId)
    .map(m => `<option value="${m.id}" ${m.id === t.memberId ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  const r = await openDialog('Edit tugas', `${info}
    <label class="field">Judul tugas<textarea name="title" rows="2" required maxlength="300">${esc(t.title)}</textarea></label>
    <div class="grid2"><label class="field">Untuk<select name="memberId">${opts}</select></label>
      <label class="field">Mulai<input type="date" name="createdDate" value="${t.createdDate}" required></label></div>
    <label class="field">Catatan (opsional)<input name="note" maxlength="200" value="${esc(t.note || '')}" placeholder="mis. menunggu unit dari vendor"></label>`,
    [{ label: 'Simpan', value: 'save', cls: 'pri' }, { label: 'Hapus', value: 'del', cls: 'danger', novalidate: true }]);
  if (r.value === 'save') {
    const title = (r.data.title || '').trim(); if (!title) return;
    let cd = toWorkday(r.data.createdDate || t.createdDate, 1);
    if (t.doneDate && cd > t.doneDate) { cd = t.doneDate; toast('Tanggal mulai disesuaikan (tidak boleh setelah tanggal selesai)'); }
    run(DB.patch('tasks', id, { title, note: (r.data.note || '').trim(), memberId: r.data.memberId, createdDate: cd }));
  } else if (r.value === 'del') {
    if (await confirmDlg('Hapus tugas?', `"${esc(t.title)}" akan dihapus permanen, termasuk dari ringkasan.`)) run(DB.del('tasks', id));
  }
}

async function memberMenu(id) {
  const m = memberById(id); if (!m) return;
  const on = m.active !== false;
  const r = await openDialog('Anggota tim', `
    <label class="field">Nama<input name="name" required maxlength="60" value="${esc(m.name)}"></label>
    <label class="field">Jabatan<input name="role" maxlength="80" value="${esc(m.role || '')}"></label>`,
    [{ label: 'Simpan', value: 'save', cls: 'pri' }, { label: on ? 'Nonaktifkan' : 'Aktifkan', value: 'toggle', novalidate: true }, { label: 'Hapus', value: 'del', cls: 'danger', novalidate: true }]);
  if (r.value === 'save') {
    const name = (r.data.name || '').trim(); if (!name) return;
    run(DB.patch('members', id, { name, role: (r.data.role || '').trim() }));
  } else if (r.value === 'toggle') toggleMember(id);
  else if (r.value === 'del') {
    const ids = S.tasks.filter(t => t.memberId === id).map(t => t.id);
    const msg = ids.length ? `${esc(m.name)} punya ${ids.length} tugas yang juga akan terhapus dari riwayat. Kalau hanya tidak ingin muncul di Harian, pilih <b>Nonaktifkan</b> saja.` : `${esc(m.name)} akan dihapus dari tim.`;
    if (await confirmDlg('Hapus anggota?', msg, ids.length ? 'Hapus semua' : 'Hapus')) {
      if (ids.length) await run(DB.delMany('tasks', ids));
      run(DB.del('members', id));
    }
  }
}
function toggleMember(id) {
  const m = memberById(id), on = m.active !== false;
  const patch = { active: !on };
  if (!on) patch.order = Math.max(0, ...S.members.map(x => x.order ?? 0)) + 1;
  run(DB.patch('members', id, patch));
}
function moveMember(id, dir) {
  const act = activeMembers(), i = act.findIndex(m => m.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= act.length) return;
  [act[i], act[j]] = [act[j], act[i]];
  act.forEach((m, k) => { if ((m.order ?? -1) !== k) run(DB.patch('members', m.id, { order: k })); });
}

/* ---------------- share PNG ---------------- */
const scHead = (bg, logoBg, logoInk, kicker, date) => `<div class="sc-top" style="background:${bg}">
  <div class="sc-brand"><div class="sc-logo" style="background:${logoBg}">${I.check(18, logoInk)}</div>TugasKu</div>
  <div><div class="sc-k">${kicker}</div><div class="sc-d">${date}</div></div></div>`;
const nowStamp = () => { const n = new Date(); return `${pad(n.getDate())}/${pad(n.getMonth() + 1)}/${n.getFullYear()} ${pad(n.getHours())}:${pad(n.getMinutes())}`; };
const scFoot = () => `<div class="sc-foot"><span>Dibuat dengan TugasKu</span><span>${nowStamp()}</span></div>`;

function cardDayMember(m, d) {
  const st = dayStats(m.id, d), c = colorOf(m), pct = st.total ? Math.round(st.done / st.total * 100) : 0;
  const items = st.ts.map(t => {
    const done = t.doneDate === d, n = done ? doneDays(t) : ageOn(t, d);
    const b = done ? (n > 1 ? `<span class="sc-b" style="color:#15803d">${n} hari</span>` : '')
      : (n > 1 ? `<span class="sc-b" style="${n >= 4 ? 'color:#b91c1c;background:#fde8e8' : 'color:#b45309;background:#fff4e0'}">Hari ke-${n}</span>` : '');
    return `<div class="sc-t ${done ? 'ok' : ''}"><div class="sc-c">${done ? I.check(14) : ''}</div><div class="sc-tt">${esc(t.title)}</div>${b}</div>`;
  }).join('');
  return `<div class="sc-person"><div class="sc-av" style="background:${c}">${esc(initials(m.name))}</div>
      <div><div class="sc-name">${esc(m.name)}</div><div class="sc-role">${esc(m.role || '')}</div></div>
      <div class="sc-score">${st.done}<i>/${st.total}</i><small>selesai</small></div></div>
    <div class="sc-bar"><i style="width:${pct}%;background:${c}"></i></div>
    <div class="sc-list">${items}</div>`;
}
function shareDayHtml(memberIds, d) {
  const ms = memberIds.map(memberById).filter(Boolean);
  const body = ms.map(m => cardDayMember(m, d)).join('<div style="height:1px;background:#e6e7f2;margin:10px 26px 0"></div>');
  let sum = '';
  if (ms.length === 1) {
    const st = dayStats(ms[0].id, d);
    sum = `<div class="sc-sum"><div><b style="color:#15803d">${st.done}</b><span>selesai</span></div><div><b style="color:#b45309">${st.open}</b><span>dilanjut besok</span></div><div><b>${st.fresh}</b><span>tugas baru</span></div></div>`;
  }
  return `<div class="sc"><div class="sc-in">${scHead('#4f46e5', '#fff', '#4f46e5', ms.length > 1 ? 'TUGAS HARIAN TIM' : 'TUGAS HARIAN', esc(fmtLong(d)))}${body}${sum}${scFoot()}</div></div>`;
}
function shareWeekMemberHtml(m, mon) {
  const s = weekStats(m.id, mon), c = colorOf(m);
  const li = (t, color) => `<div class="sc-li"><span>${esc(t.title)}</span><b style="color:${color}">${t.days} hari</b></div>`;
  return `<div class="sc"><div class="sc-in">${scHead('#1e1b3a', '#4f46e5', '#fff', 'RINGKASAN MINGGUAN', esc(fmtWeek(mon)))}
    <div class="sc-person"><div class="sc-av" style="background:${c}">${esc(initials(m.name))}</div>
      <div><div class="sc-name">${esc(m.name)}</div><div class="sc-role">${esc(m.role || '')}</div></div></div>
    <div class="sc-sum" style="margin-top:6px"><div><b style="color:#15803d">${s.done.length}</b><span>selesai</span></div><div><b style="color:#b45309">${s.open.length}</b><span>berjalan</span></div><div><b>${s.done.length ? dec(s.avg) : '–'}</b><span>hari/tugas</span></div></div>
    ${s.done.length ? `<div class="sc-box" style="background:#f0fdf4"><div class="sc-sec" style="color:#166534">SELESAI (${s.done.length})</div>${s.done.map(t => li(t, '#15803d')).join('')}</div>` : ''}
    ${s.open.length ? `<div class="sc-box" style="background:#fff7ed"><div class="sc-sec" style="color:#9a3412">BELUM SELESAI (${s.open.length})</div>${s.open.map(t => li(t, t.days >= 4 ? '#b91c1c' : '#b45309')).join('')}</div>` : ''}
    ${scFoot()}</div></div>`;
}
function shareWeekTeamHtml(mon) {
  const tw = teamWeek(mon);
  const rows = tw.per.map(({ m, s }) => `<div class="sc-tr">
    <div style="display:flex;align-items:center;gap:10px"><div class="sc-av" style="width:34px;height:34px;border-radius:10px;font-size:12px;background:${colorOf(m)}">${esc(initials(m.name))}</div>
      <div><div style="font-size:15px;font-weight:700">${esc(m.name)}</div><div style="font-size:12px;color:#5d5b78">${esc(m.role || '')}</div></div></div>
    <span class="n" style="color:#15803d">${s.done.length}</span><span class="n" style="color:#b45309">${s.open.length}</span><span class="n">${s.done.length ? dec(s.avg) : '–'}</span></div>`).join('');
  const longest = tw.per.flatMap(({ m, s }) => s.open.map(t => ({ ...t, who: m.name }))).sort((a, b) => b.days - a.days).slice(0, 5);
  return `<div class="sc"><div class="sc-in">
    <div class="sc-top" style="background:#1e1b3a;flex-direction:column;align-items:stretch;gap:14px">
      <div style="display:flex;justify-content:space-between;align-items:center"><div class="sc-brand"><div class="sc-logo" style="background:#4f46e5">${I.check(18)}</div>TugasKu</div><div class="sc-k" style="color:#c7c9ff;opacity:1">RINGKASAN MINGGUAN</div></div>
      <div style="font-family:'Space Grotesk',sans-serif;font-size:26px;font-weight:700">${esc(fmtWeek(mon))}</div>
      <div class="sc-tiles"><div><b style="color:#86efac">${tw.done}</b><span>selesai</span></div><div><b style="color:#fcd34d">${tw.open}</b><span>berjalan</span></div><div><b>${tw.done ? dec(tw.avg) : '–'}</b><span>hari/tugas</span></div><div><b style="color:#c7c9ff">${tw.done + tw.open ? tw.rate + '%' : '–'}</b><span>tuntas</span></div></div>
    </div>
    <div class="sc-tbl"><div class="sc-tr h"><span>ANGGOTA</span><span class="n">SELESAI</span><span class="n">JALAN</span><span class="n">HARI/TGS</span></div>${rows}</div>
    ${longest.length ? `<div class="sc-box" style="background:#fff7ed"><div class="sc-sec" style="color:#9a3412">PALING LAMA BELUM SELESAI</div>${longest.map(t => `<div class="sc-li" style="font-size:13px"><span>${esc(t.title)} — ${esc(t.who)}</span><b style="color:${t.days >= 4 ? '#b91c1c' : '#b45309'}">${t.days} hari</b></div>`).join('')}</div>` : ''}
    ${scFoot()}</div></div>`;
}

async function sharePng(html, filename) {
  if (!window.html2canvas) { toast('Pembuat gambar belum termuat, cek koneksi lalu coba lagi'); return; }
  toast('Membuat gambar…', 1500);
  const stage = $('#shareStage'); stage.innerHTML = html;
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    const canvas = await window.html2canvas(stage.firstElementChild, { scale: 2, backgroundColor: '#eef0ff', logging: false });
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'TugasKu' });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Gambar diunduh: ' + filename);
    }
  } catch (e) {
    if (e.name !== 'AbortError') { console.error(e); toast('Gagal membuat gambar: ' + e.message); }
  } finally { stage.innerHTML = ''; }
}

/* ---------------- aksi ---------------- */
function addTasks(memberId, text) {
  const lines = text.split(/\r?\n/).map(s => s.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  if (!lines.length) return;
  const d = S.date, now = Date.now();
  lines.forEach((title, i) => run(DB.put('tasks', { id: newId(), memberId, title: title.slice(0, 300), note: '', createdDate: d, doneDate: null, createdAt: now + i })));
  S.focus = memberId;
  if (lines.length > 1) toast(`${lines.length} tugas ditambahkan`);
}
function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight + 2) + 'px'; }

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const a = el.dataset.act, id = el.dataset.id;
  if (a === 'pickDate') return;
  switch (a) {
    case 'tab': S.view = el.dataset.v; render(); window.scrollTo(0, 0); break;
    case 'prevDay': S.date = prevWorkday(S.date); render(); break;
    case 'nextDay': S.date = nextWorkday(S.date); render(); break;
    case 'today': S.date = toWorkday(today()); render(); break;
    case 'prevWeek': S.week = addDays(S.week, -7); render(); break;
    case 'nextWeek': S.week = addDays(S.week, 7); render(); break;
    case 'thisWeek': S.week = weekMonday(today()); render(); break;
    case 'toggle': { const t = taskById(id); if (t) run(DB.patch('tasks', id, { doneDate: t.doneDate === S.date ? null : S.date })); break; }
    case 'editTask': editTask(id); break;
    case 'expand': S.expanded.has(id) ? S.expanded.delete(id) : S.expanded.add(id); render(); break;
    case 'shareDay': { const m = memberById(id); sharePng(shareDayHtml([id], S.date), `TugasKu_${safeName(m.name)}_${S.date}.png`); break; }
    case 'shareDayAll': sharePng(shareDayHtml(activeMembers().filter(m => tasksOn(m.id, S.date).length).map(m => m.id), S.date), `TugasKu_Tim_${S.date}.png`); break;
    case 'shareWeek': { const m = memberById(id); sharePng(shareWeekMemberHtml(m, S.week), `TugasKu_Ringkasan_${safeName(m.name)}_${S.week}.png`); break; }
    case 'shareWeekAll': sharePng(shareWeekTeamHtml(S.week), `TugasKu_Ringkasan_Tim_${S.week}.png`); break;
    case 'mUp': moveMember(id, -1); break;
    case 'mDown': moveMember(id, 1); break;
    case 'mToggle': toggleMember(id); break;
    case 'mMenu': memberMenu(id); break;
    case 'logout': run(DB.logout()); break;
    case 'install': if (S.installEvt) { S.installEvt.prompt(); await S.installEvt.userChoice; S.installEvt = null; render(); } break;
    case 'export': {
      const blob = new Blob([JSON.stringify({ app: 'TugasKu', v: 1, exportedAt: new Date().toISOString(), members: S.members, tasks: S.tasks }, null, 2)], { type: 'application/json' });
      const a2 = document.createElement('a'); a2.href = URL.createObjectURL(blob); a2.download = `TugasKu_backup_${today()}.json`;
      document.body.appendChild(a2); a2.click(); a2.remove(); setTimeout(() => URL.revokeObjectURL(a2.href), 5000);
      break;
    }
    case 'import': $('#importFile')?.click(); break;
  }
});

document.addEventListener('change', async e => {
  if (e.target.matches('[data-act="pickDate"]')) {
    const v = e.target.value; if (!v) return;
    if (isWeekend(v)) toast('Akhir pekan — ditampilkan Jumat sebelumnya');
    S.date = toWorkday(v, -1); render();
  }
  if (e.target.id === 'importFile') {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.members) || !Array.isArray(d.tasks)) throw new Error('Format file tidak dikenali');
      if (await confirmDlg('Impor cadangan?', `Data sekarang (${S.members.length} anggota, ${S.tasks.length} tugas) akan <b>diganti</b> dengan isi file (${d.members.length} anggota, ${d.tasks.length} tugas).`, 'Ganti data')) {
        await run(DB.replaceAll(d)); toast('Data berhasil diimpor');
      }
    } catch (err) { toast('Gagal impor: ' + err.message); }
    e.target.value = '';
  }
});

document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.matches('form[data-add]')) {
    e.preventDefault();
    const ta = f.querySelector('textarea'), v = ta.value; ta.value = ''; grow(ta);
    addTasks(f.dataset.add, v);
  } else if (f.id === 'addMember') {
    e.preventDefault();
    const fd = new FormData(f), name = (fd.get('name') || '').trim(); if (!name) return;
    run(DB.put('members', { id: newId(), name, role: (fd.get('role') || '').trim(), color: COLORS[S.members.length % COLORS.length], active: true, order: Math.max(-1, ...S.members.map(x => x.order ?? 0)) + 1, createdAt: Date.now() }));
    f.reset(); toast(`${name} ditambahkan ke tim`);
  } else if (f.id === 'loginForm') {
    e.preventDefault();
    const fd = new FormData(f), btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Masuk…';
    try { await DB.login(fd.get('email'), fd.get('password')); }
    catch (err) { btn.disabled = false; btn.textContent = 'Masuk'; toast(/invalid|wrong|user-not-found/i.test(err.code || '') ? 'Email atau password salah' : 'Gagal masuk: ' + (err.code || err.message), 4000); }
  }
});

document.addEventListener('keydown', e => {
  const ta = e.target.closest?.('form[data-add] textarea');
  if (ta && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ta.form.requestSubmit(); }
});
document.addEventListener('input', e => { if (e.target.matches('form[data-add] textarea')) grow(e.target); });

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.installEvt = e; if (S.view === 'setelan') render(); });

// Saat aplikasi dibuka lagi keesokan harinya, pindahkan "hari ini" otomatis
let lastDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = today();
  if (t !== lastDay) {
    if (S.date === toWorkday(lastDay)) S.date = toWorkday(t);
    if (S.week === weekMonday(lastDay)) S.week = weekMonday(t);
    lastDay = t; render();
  }
});

/* ---------------- mulai ---------------- */
(async function boot() {
  if (firebaseConfig && firebaseConfig.apiKey) {
    S.mode = 'firebase';
    try { DB = await makeFirebase(); }
    catch (e) { console.error(e); $('#app').innerHTML = `<div class="login"><div class="card empty"><b>Firebase gagal dimuat</b><span>${esc(e.message)}</span><span>Cek koneksi internet & isi firebase-config.js.</span></div></div>`; return; }
  } else { S.mode = 'local'; DB = makeLocal(); }
  DB.start();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
