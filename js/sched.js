// =====================================================================
//  Кесте логикасы: қайшылықтар мен автоматты генерация (браузер, Worker, Node)
//  state = { settings: { days: [0..6], bells: [{ from, to, shifts: [1] }] }, shifts: { топ: 1|2 }, off: { оқытушы: [күн] },
//            lessons: [{ id, teacher, subject, groups: [], room, day, slot, week }] }
//  day = -1 → орналаспаған; week: 0 — әр апта, 1 — алымы (числитель), 2 — бөлімі (знаменатель)
// =====================================================================
var Sched = (function () {
  // Worker мен Node-та аударма жоқ: мәтін қазақша қалады
  const G = typeof globalThis === 'undefined' ? this : globalThis, tr = (G && G.tr) || ((s, ...v) => s.reduce((a, x, i) => a + v[i - 1] + x)), RU = G && G.LANG === 'ru';
  const DAYS = RU ? ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'] : ['Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі', 'Жексенбі'];
  const SHORT = RU ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] : DAYS.map(d => d.slice(0, 3));
  const MAX_DAY = 4; // бір топқа күніне ең көбі осынша сабақ
  const WEEKS = RU ? ['Каждая неделя', 'Числитель', 'Знаменатель'] : ['Әр апта', 'Алымы', 'Бөлімі'];
  const placed = l => l.day >= 0, meet = (a, b) => !a.week || !b.week || a.week === b.week;
  // Берілген күн алымы (1) ма, бөлімі (2) ме. weekA — алымы аптасының дүйсенбісі; бос болса, 1 қыркүйек аптасы алымы саналады
  const monday = d => { const t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); return t - (new Date(t).getUTCDay() + 6) % 7 * 864e5; };
  function weekOf(set, d) {
    const ref = /^\d{4}-\d\d-\d\d$/.test(set.weekA || '') ? Date.parse(set.weekA) : monday(new Date(d.getFullYear() - (d.getMonth() < 8 ? 1 : 0), 8, 1));
    return Math.abs(Math.round((monday(d) - ref) / 6048e5)) % 2 ? 2 : 1;
  }
  const weekStart = (d, back) => new Date(monday(d) - (back || 0) * 6048e5).toISOString().slice(0, 10);
  // Бір сабақта бірнеше оқытушы не кабинет болса (подгруппалар), үтірмен жазылады
  const split = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean), teachers = l => split(l.teacher), rooms = l => split(l.room);
  const solo = l => rooms(l).filter(r => !/^спорт/i.test(r)); // спортзалда бірнеше топ қатар оқи береді
  const resources = l => teachers(l).map(t => 't|' + t).concat(l.groups.map(g => 'g|' + g), solo(l).map(r => 'r|' + r));
  const share = (a, b) => { const x = resources(a); return resources(b).some(r => x.includes(r)); };

  function shiftOk(st, group, slot) {
    const s = st.shifts[group], b = st.settings.bells[slot];
    return !s || !b.shifts.length || b.shifts.includes(s);
  }
  const isOff = (st, teacher, day) => (st.off[teacher] || []).includes(day), someOff = (st, l, day) => teachers(l).some(t => isOff(st, t, day));

  // Сабақты (day, slot) орнына қойса, қандай қайшылық болады. skip — есепке алынбайтын сабақтар
  function issues(st, l, day, slot, skip) {
    const out = [], g = x => x.groups.join(', ');
    if (!st.settings.days.includes(day) || !st.settings.bells[slot]) return [tr`Бұл уақыт оқу күндеріне немесе қоңырау кестесіне кірмейді`];
    const T = teachers(l), R = solo(l);
    T.forEach(t => { if (isOff(st, t, day)) out.push(tr`${t}: ${DAYS[day].toLowerCase()} күні бос емес`); });
    l.groups.forEach(x => { if (!shiftOk(st, x, slot)) out.push(tr`${slot + 1}-жұп ${x} тобының ауысымына кірмейді`); });
    l.groups.forEach(x => [1, 2].some(w => { // алымы мен бөлімі бөлек саналады
      if (l.week && l.week !== w) return false;
      const s = new Set(st.lessons.filter(o => o.id !== l.id && o.day === day && !(skip && skip.includes(o.id)) && (!o.week || o.week === w) && o.groups.includes(x)).map(o => o.slot));
      return !s.has(slot) && s.size >= MAX_DAY && out.push(tr`${x} тобында ${DAYS[day].toLowerCase()} күні ${MAX_DAY} сабақтан артық болады`);
    }));
    st.lessons.forEach(o => {
      if (o.id === l.id || o.day !== day || o.slot !== slot || !meet(o, l) || (skip && skip.includes(o.id))) return;
      teachers(o).filter(t => T.includes(t)).forEach(t => out.push(tr`${t} бұл уақытта ${g(o)} тобында (${o.subject})`));
      o.groups.filter(x => l.groups.includes(x)).forEach(x => out.push(tr`${x} тобында бұл уақытта ${o.subject} бар`));
      rooms(o).filter(r => R.includes(r)).forEach(r => out.push(tr`${r} кабинетінде бұл уақытта ${g(o)} тобы`));
    });
    return out;
  }
  // → { id: [себептер] }
  function conflicts(st) {
    const at = {}, res = {};
    st.lessons.filter(placed).forEach(l => (at[l.day] = at[l.day] || []).push(l));
    Object.values(at).forEach(list => list.forEach(l => {
      const m = issues({ settings: st.settings, shifts: st.shifts, off: st.off, lessons: list }, l, l.day, l.slot);
      if (m.length) res[l.id] = m;
    }));
    return res;
  }

  function rng(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // keep = true: орналасқан сабақтар қозғалмайды, тек қалғандары қойылады
  function generate(st, opt) {
    opt = opt || {};
    const ms = opt.ms || 4000, rnd = rng(opt.seed || 1), S = st.settings.bells.length, P = 7 * S;
    const L = st.lessons, N = L.length, rid = {}, rname = [];
    const res = L.map(l => Array.from(new Set(resources(l))).map(k => { if (!(k in rid)) { rid[k] = rname.length; rname.push(k); } return rid[k]; }));
    // Тор екі аптаға арналған: [0..P) алымы, [P..2P) бөлімі. Әр апталық сабақ екеуін де алады
    const occ = rname.map(() => new Int32Array(2 * P).fill(-1)), half = L.map(l => l.week > 0), cells = (e, p) => half[e] ? [p] : [p, p + P];
    const dom = L.map(l => {
      const d = [];
      st.settings.days.forEach(day => { if (!someOff(st, l, day)) for (let s = 0; s < S; s++) if (l.groups.every(g => shiftOk(st, g, s))) d.push(day * S + s); });
      return l.week > 0 ? d.concat(d.map(p => p + P)) : d;
    });
    const dayOf = p => Math.floor(p % P / S), domDays = dom.map(d => new Set(d.map(dayOf)).size);
    // бір пәннің апталық қайталануы: күндер жетсе, әр күнде біреуден артық болмайды
    const fam = {}; L.forEach((l, i) => { const k = JSON.stringify([l.teacher, l.subject, l.groups]); (fam[k] = fam[k] || []).push(i); });
    const sib = []; Object.values(fam).forEach(f => f.forEach(i => { sib[i] = f.length <= domDays[i] ? f.filter(x => x !== i) : []; }));
    const pos = new Int32Array(N).fill(-1), fixed = new Uint8Array(N);
    const put = (e, p) => { pos[e] = p; for (const c of cells(e, p)) for (const r of res[e]) occ[r][c] = e; };
    const del = e => { for (const c of cells(e, pos[e])) for (const r of res[e]) if (occ[r][c] === e) occ[r][c] = -1; pos[e] = -1; };
    if (opt.keep) L.forEach((l, i) => { if (placed(l) && l.slot < S) { fixed[i] = 1; put(i, l.day * S + l.slot + (l.week === 2 ? P : 0)); } });
    const isG = rname.map(k => k[0] === 'g'), w = new Float64Array(N).fill(1), buf = [];
    function clash(e, p) { // p орнында e-ге кедергі сабақтар → buf
      buf.length = 0;
      for (const c of cells(e, p)) for (const r of res[e]) { const o = occ[r][c]; if (o >= 0 && o !== e && !buf.includes(o)) buf.push(o); }
      const d = dayOf(p);
      for (const o of sib[e]) if (pos[o] >= 0 && dayOf(pos[o]) === d && !buf.includes(o)) buf.push(o);
      // топтың күні толса, ең жиі ығыспаған сабақ орын босатады
      if (S > MAX_DAY) for (const c of cells(e, p)) for (const r of res[e]) if (isG[r]) {
        const from = c - c % S; let n = 0, v = -1;
        for (let q = from; q < from + S; q++) { const o = occ[r][q]; if (o < 0 || o === e || buf.includes(o)) continue; n++; if (v < 0 || fixed[v] > fixed[o] || (fixed[v] === fixed[o] && w[o] < w[v])) v = o; }
        if (n >= MAX_DAY) buf.push(v);
      }
      return buf;
    }

    // ---- 1-кезең: барлығын орналастыру (кедергі сабақты ығыстырып отырады) ----
    const load = rname.map(() => 0); res.forEach((rs, i) => rs.forEach(r => load[r] += half[i] ? 1 : 2)); // жарты жұппен
    const tight = i => dom[i].length * (half[i] ? 1 : 2) - Math.max(...res[i].map(r => load[r]));
    let queue = L.map((_, i) => i).filter(i => !fixed[i] && dom[i].length).sort((a, b) => tight(a) - tight(b));
    const t0 = Date.now();
    let best = queue.length, snap = pos.slice(), it = 0;
    while (queue.length && (++it & 63 || Date.now() - t0 < ms * 0.6)) {
      const e = queue.shift(); let bc = Infinity, bp = -1, ties = 0;
      for (const p of dom[e]) {
        let c = 0; for (const o of clash(e, p)) c += fixed[o] ? Infinity : w[o];
        if (c < bc) { bc = c; bp = p; ties = 1; } else if (c === bc && c < Infinity && rnd() * ++ties < 1) bp = p;
      }
      if (bp < 0) { queue.push(e); if (queue.every(q => dom[q].every(p => clash(q, p).some(o => fixed[o])))) break; continue; }
      for (const o of clash(e, bp).slice()) { del(o); w[o]++; queue.push(o); }
      put(e, bp);
      if (queue.length < best) { best = queue.length; snap = pos.slice(); }
    }
    const restore = s => { for (let i = 0; i < N; i++) if (pos[i] >= 0) del(i); for (let i = 0; i < N; i++) if (s[i] >= 0) put(i, s[i]); };
    restore(snap);
    for (let i = 0; i < N; i++) if (pos[i] < 0) { const p = dom[i].find(p => !clash(i, p).length); if (p !== undefined) put(i, p); }

    // ---- 2-кезең: терезелерді азайту ----
    const isT = rname.map(k => k[0] === 't');
    const first = rname.map((k, r) => { let s = 0; if (isG[r]) while (s < S - 1 && !shiftOk(st, k.slice(2), s)) s++; return s; });
    function dayCost(r, d) { // екі аптаның орташасы; тек бір аптада бос емес жұп — кішкене айып (алымы мен бөлімі жұптасуы үшін)
      let c = (weekCost(r, d, 0) + weekCost(r, d, P)) / 2;
      if (isG[r]) for (let s = d * S; s < d * S + S; s++) if ((occ[r][s] >= 0) !== (occ[r][s + P] >= 0)) c += 1.5;
      return c;
    }
    function weekCost(r, d, w) {
      const o = occ[r]; let a = -1, b = -1, n = 0;
      for (let s = 0; s < S; s++) if (o[w + d * S + s] >= 0) { if (a < 0) a = s; b = s; n++; }
      if (!n) return 0;
      const win = b - a + 1 - n;
      return isG[r] ? 10 * win + 3 * Math.max(0, a - first[r]) + 0.5 * n * n + (n === 1 ? 1.5 : 0) : 2 * win;
    }
    const cost = (e, d1, d2) => { let c = 0; for (const r of res[e]) if (isG[r] || isT[r]) { c += dayCost(r, d1); if (d2 !== d1) c += dayCost(r, d2); } return c; };
    // екі сабақтың ортақ ресурсы екі рет саналмауы керек
    const cost2 = (e, f, d1, d2) => { let c = cost(e, d1, d2); for (const r of res[f]) if ((isG[r] || isT[r]) && !res[e].includes(r)) { c += dayCost(r, d1); if (d2 !== d1) c += dayCost(r, d2); } return c; };
    const free = L.map((_, i) => i).filter(i => !fixed[i] && pos[i] >= 0), t1 = Date.now(), T = ms * 0.4;
    let cur = 0, low = 0, bestPos = pos.slice(), temp = 4;
    for (let k = 0; free.length; k++) {
      if (!(k & 255)) { const f = (Date.now() - t1) / T; if (f >= 1) break; temp = 4 * Math.pow(0.02, f); }
      const e = free[Math.floor(rnd() * free.length)], p = dom[e][Math.floor(rnd() * dom[e].length)], q = pos[e];
      if (p === q) continue;
      const c = clash(e, p); if (c.length > 1 || (c.length && fixed[c[0]])) continue;
      const f = c.length ? c[0] : -1, d1 = dayOf(q), d2 = dayOf(p);
      let delta;
      if (f < 0) { delta = -cost(e, d1, d2); del(e); put(e, p); delta += cost(e, d1, d2); }
      else {
        const fp = pos[f];
        if (!dom[f].includes(q)) continue;
        const before = cost2(e, f, d1, dayOf(fp)); // fp басқа жұпта болуы мүмкін (сол күнгі қайталану)
        if (fp !== p) continue;
        del(e); del(f);
        if (clash(e, p).length) { put(f, fp); put(e, q); continue; }
        put(e, p);
        if (clash(f, q).length) { del(e); put(f, fp); put(e, q); continue; }
        put(f, q); delta = cost2(e, f, d1, d2) - before;
      }
      if (delta <= 0 || rnd() < Math.exp(-delta / temp)) { cur += delta; if (cur < low - 1e-9) { low = cur; bestPos = pos.slice(); } }
      else if (f < 0) { del(e); put(e, q); } else { del(e); del(f); put(e, q); put(f, p); }
    }
    restore(bestPos);

    // ---- нәтиже ----
    const days = new Set(st.settings.days);
    function reason(i) {
      const l = L[i];
      if (!dom[i].length) return `${l.teacher}: бос күндері мен топтың ауысымына сай келетін уақыт жоқ`;
      for (const r of res[i]) {
        const k = rname[r], n = load[r]; let cap = 0;
        const perDay = {};
        for (let p = 0; p < P; p++) if (days.has(dayOf(p)) && (k[0] !== 't' || !isOff(st, k.slice(2), dayOf(p))) && (k[0] !== 'g' || shiftOk(st, k.slice(2), p % S))) { const d = dayOf(p); perDay[d] = (perDay[d] || 0) + 1; if (k[0] !== 'g' || perDay[d] <= MAX_DAY) cap++; }
        if (n > 2 * cap) return `${k.slice(2)}${{ t: '', g: ' тобы', r: ' кабинеті' }[k[0]]}: аптасына ${String(n / 2).replace('.', ',')} сабақ жазылған, ал уақыт ${cap} жұпқа ғана жетеді${k[0] === 'g' ? ` (күніне ең көбі ${MAX_DAY})` : ''}`;
      }
      return 'Оқытушының, топтың және кабинеттің бос уақыттары бір-біріне сай келмейді';
    }
    const reasons = {};
    const lessons = L.map((l, i) => { if (pos[i] < 0) reasons[l.id] = reason(i); return Object.assign({}, l, pos[i] < 0 ? { day: -1, slot: -1 } : { day: dayOf(pos[i]), slot: pos[i] % S, week: half[i] ? (pos[i] < P ? 1 : 2) : 0 }); });
    return { lessons, reasons };
  }

  // Топтардағы «терезе» саны
  function windows(st) {
    const m = {}; let n = 0;
    st.lessons.filter(placed).forEach(l => l.groups.forEach(g => { const k = g + '|' + l.day; m[k] = m[k] || [new Set(), new Set()]; if (l.week !== 2) m[k][0].add(l.slot); if (l.week !== 1) m[k][1].add(l.slot); }));
    const gap = s => s.size ? Math.max(...s) - Math.min(...s) + 1 - s.size : 0;
    Object.values(m).forEach(w => { n += Math.max(gap(w[0]), gap(w[1])); });
    return n;
  }
  const names = (st, kind) => Array.from(new Set(st.lessons.flatMap(l => kind === 'g' ? l.groups : kind === 't' ? teachers(l) : rooms(l)))).sort((a, b) => a.localeCompare(b, 'kk', { numeric: true }));
  const of = (st, kind, name) => st.lessons.filter(l => kind === 'g' ? l.groups.includes(name) : (kind === 't' ? teachers(l) : rooms(l)).includes(name));

  // Аяқталған сабақ: кестеден алынады, бірақ өшпейді. Бұрынғы орны reasons ішінде тұрады: «done:күн:жұп»
  const isDone = (st, l) => !placed(l) && /^done:/.test((st.reasons || {})[l.id] || '');
  const active = st => st.lessons.filter(l => !isDone(st, l));
  function finish(st, ids, on) {
    const reasons = Object.assign({}, st.reasons);
    const lessons = st.lessons.map(l => {
      if (!ids.includes(l.id) || isDone(st, l) === on) return l;
      if (on) { reasons[l.id] = `done:${l.day}:${l.slot}`; return Object.assign({}, l, { day: -1, slot: -1 }); }
      const p = reasons[l.id].split(':'), day = +p[1], slot = +p[2], ok = st.settings.days.includes(day) && !!st.settings.bells[slot]; delete reasons[l.id];
      return Object.assign({}, l, ok ? { day, slot } : { day: -1, slot: -1 });
    });
    return Object.assign({}, st, { lessons, reasons });
  }

  // Оқытушының атын барлық сабағында өзгертеді. Жаңа аты бұрыннан болса, екеуі бір адам болып бірігеді
  function rename(st, from, to) {
    const off = Object.assign({}, st.off), days = [].concat(off[to] || [], off[from] || []);
    delete off[from]; if (days.length) off[to] = Array.from(new Set(days)).sort();
    return Object.assign({}, st, { off, lessons: st.lessons.map(l => teachers(l).includes(from) ? Object.assign({}, l, { teacher: Array.from(new Set(teachers(l).map(t => t === from ? to : t))).join(', ') }) : l) });
  }

  // ---------- ауыстыру: бір күннің кестесі ----------
  const parseDate = s => { const p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''), d = p && new Date(+p[1], p[2] - 1, +p[3]); return d && d.getMonth() === p[2] - 1 && d.getDate() === +p[3] ? d : null; };
  const dayOf = d => (d.getDay() + 6) % 7;
  const same = (a, b) => JSON.stringify([a.subject, a.teacher, a.groups, a.room, a.slot]) === JSON.stringify([b.subject, b.teacher, b.groups, b.room, b.slot]);
  // changes: [{ from: негізгі сабақ | null, to: жаңасы | null }]. Сабақ нөмірі импортта өзгеретіндіктен, мазмұны бойынша табылады
  function daySheet(st, date, changes) {
    const d = parseDate(date), day = dayOf(d), w = weekOf(st.settings, d);
    const items = st.lessons.filter(l => l.day === day && (!l.week || l.week === w)).map(l => { const id = 'b' + l.id, c = Object.assign({}, l, { id, week: 0 }); return { id, from: c, to: c }; });
    (changes || []).forEach((c, i) => {
      const x = c.from && items.find(o => o.from && o.to === o.from && same(o.from, c.from)), id = x ? x.id : 'n' + i, to = c.to && Object.assign({}, c.to, { id, day, week: 0 });
      x ? x.to = to : items.push({ id, from: c.from, to });
    });
    return items;
  }
  const changesOf = items => items.filter(x => x.from ? !x.to || !same(x.from, x.to) : x.to).map(x => ({ from: x.from, to: x.to, item: x }));
  // l сабағының орнына не қоюға болады: сол топтың басқа сабағы пәнімен, оқытушысымен бірге.
  // all — топқа сабақ бермейтін бос оқытушылар да (өз пәнімен); no — ұсынылмайтын оқытушылар
  function offers(st, items, l, slot, all, no) {
    const key = s => String(s).toLowerCase().replace(/\s+/g, ' ').trim(), live = items.map(x => x.to).filter(x => x && x !== l), now = live.filter(o => o.slot === slot), here = new Set(live.flatMap(teachers));
    const busy = new Set(now.flatMap(teachers).concat(teachers(l), no || [])), taken = new Set(now.flatMap(rooms).filter(r => !/^спорт/i.test(r))), off = st.off || {}, seen = new Set(), res = [], can = t => !busy.has(t) && !(off[t] || []).includes(l.day);
    const add = (o, group) => {
      const k = key(o.subject) + '|' + teachers(o).slice().sort().join(), who = teachers(o); if (seen.has(k) || !who.length || !who.every(can)) return; seen.add(k);
      const twice = live.some(x => key(x.subject) === key(o.subject) && x.groups.some(g => l.groups.includes(g))); // бұл күні топта бұл пән бар
      res.push({ teacher: o.teacher, subject: o.subject, room: group && o.room && !rooms(o).some(r => taken.has(r)) ? o.room : l.room, group, rank: (group ? 0 : 8) + (l.groups.every(g => o.groups.includes(g)) ? 0 : 4) + (twice ? 2 : 0) + (who.every(t => here.has(t)) ? 0 : 1) });
    };
    st.lessons.filter(o => o.groups.some(g => l.groups.includes(g))).forEach(o => add(o, true));
    if (all) { const known = new Set(res.flatMap(teachers)); st.lessons.filter(o => teachers(o).length === 1 && !known.has(o.teacher)).forEach(o => add(o, false)); }
    return res.sort((a, b) => a.rank - b.rank || a.teacher.localeCompare(b.teacher, 'kk'));
  }
  // Келмейтін оқытушының сол күнгі сабақтары және әрқайсысының орнына қойылатын сабақтар
  function cover(st, items, who) {
    const here = new Set(items.map(x => x.to).filter(Boolean).flatMap(teachers)), used = [], gone = items.filter(x => x.from).flatMap(x => teachers(x.from)).filter(t => !here.has(t)); // бүгін келмейтіндер
    return items.filter(x => x.to && teachers(x.to).includes(who)).sort((a, b) => a.to.slot - b.to.slot).map(item => {
      const l = item.to, two = teachers(l).length > 1, list = offers(st, items, l, l.slot, false, gone);
      const clash = f => used.some(u => (u.slot === l.slot && teachers(u.f).some(t => teachers(f).includes(t))) || (u.f.subject === f.subject && u.groups.some(g => l.groups.includes(g))));
      const best = two ? -1 : list.findIndex(f => !clash(f)); if (best >= 0) used.push({ slot: l.slot, groups: l.groups, f: list[best] });
      return { item, two, list, pick: two ? 'solo' : best >= 0 ? String(best) : 'off' };
    });
  }
  return { isDone, active, finish, cover, offers, rename, split, teachers, rooms, share, parseDate, dayOf, daySheet, changesOf, SHORT, DAYS, WEEKS, MAX_DAY, placed, meet, weekOf, weekStart, issues, conflicts, generate, windows, names, of };
})();
if (typeof module !== 'undefined') module.exports = Sched;
if (typeof importScripts === 'function') onmessage = e => postMessage(Sched.generate(e.data.state, e.data.opt));
