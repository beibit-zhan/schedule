// Әкімші беті: импорт, генерация, қолмен түзету, жариялау
(function () {
  const { esc, root, toast, busy } = UI, copy = x => JSON.parse(JSON.stringify(x)), DAYS = Sched.DAYS;
  let st = null, base = '', pubRev = '', updated = '', dirty = false, saving = null, maybe = '', failed = '', timer = 0, undo = [], kind = 'g', name = '', opt = { edit: true }, active = false, running = false, oldServer = false;
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const byId = id => st.lessons.find(l => l.id === id);

  // ---------- сақтау ----------
  function change(fn) {
    undo.push(JSON.stringify(st)); if (undo.length > 40) undo.shift();
    fn(); touched();
  }
  function touched() { dirty = true; render(); clearTimeout(timer); timer = setTimeout(() => flush().catch(() => { }), 1500); }
  // Жауабы жоғалған сұраныс серверге жеткен-жетпегенін анықтайды
  async function settle() { if (!maybe) return; const d = await API.call('draft'); if (d.rev === maybe) base = maybe; maybe = ''; }
  const OLD = tr`Google-дағы Code.gs ескі, алымы/бөлімін сақтай алмайды. Apps Script-ке жаңа кодты қойып, New version жариялаңыз да, бетті жаңартыңыз.`;
  async function send(action) {
    if (oldServer && View.hasWeeks(st)) throw new Error(OLD);
    await settle(); const next = uid();
    try { const r = await API.call(action, { base, next, state: st }); base = r.rev; return r; }
    catch (e) { if (e.network) maybe = next; throw e; }
  }
  async function flush() {
    clearTimeout(timer);
    while (saving) await saving.catch(() => { });
    if (!dirty) return;
    dirty = false; failed = '';
    saving = send('save'); status();
    try { await saving; }
    catch (e) { dirty = true; failed = e.message; if (e.network) timer = setTimeout(() => flush().catch(() => { }), 10000); if (e.session) login(); throw e; }
    finally { saving = null; status(); }
    if (dirty) return flush();
  }
  function status() {
    const el = document.getElementById('status'); if (!el) return;
    el.className = failed ? 'bad' : ''; el.textContent = failed ? tr`Сақталмады: ${I18n.msg(failed)}` : dirty || saving ? tr`Сақталуда…` : !st ? '' : !st.lessons.length ? tr`Сақталды.` : base && base === pubRev ? tr`Жарияланды: ${UI.date(updated)}` : tr`Сақталды. Жарияланбаған өзгеріс бар.`;
  }
  window.addEventListener('beforeunload', e => { if (dirty || saving) e.preventDefault(); });

  // ---------- кіру ----------
  function login(msg) {
    root().innerHTML = `<header class="board"><div class="in"><a class="back" href="#">${tr`Кестеге өту`}</a><h1>${tr`Әкімші беті`}</h1></div></header><div class="wrap"><form class="login"><label>${tr`Құпиясөз`}<input type="password" name="p" autocomplete="current-password" required></label>${API.demo ? '<p>' + tr`Демо құпиясөз: demo-2026` + '</p>' : ''}<button class="btn">${tr`Кіру`}</button></form></div>`;
    const f = root().querySelector('form'); f.p.focus(); if (msg) toast(msg, true);
    f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('button'), async () => { await API.login(f.p.value.trim()); if (dirty && st) { render(); flush().catch(() => { }); } else await load(); }, tr`Тексерілуде…`); };
  }
  async function load() {
    if (!active) return;
    root().innerHTML = '<div class="loading" role="status">' + tr`Жүктелуде…` + '</div>';
    try {
      const d = await API.call('draft'); oldServer = !(d.v >= 2); st = d.state; base = d.rev; pubRev = d.publishedRev; updated = d.updated; undo = []; failed = ''; maybe = '';
      if (active) render();
    } catch (e) { if (!active) return; if (e.session) return login(e.message); root().innerHTML = `<div class="wrap"><div class="empty"><h2>${tr`Жүктелмеді`}</h2><p>${esc(I18n.msg(e.message))}</p><button class="btn" id="re">${tr`Қайта жүктеу`}</button></div></div>`; document.getElementById('re').onclick = load; }
  }

  // ---------- импорт ----------
  function pickFile() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx'; i.onchange = () => i.files[0] && importFile(i.files[0]); i.click(); }
  async function importFile(file) {
    try {
      const r = await Xlsx.read(await file.arrayBuffer());
      if (r.errors.length) return void await UI.dialog(`<h2>${tr`Файлда ${r.errors.length} қате бар`}</h2><p>${tr`Ештеңе импортталған жоқ. Қателерді түзетіп, файлды қайта таңдаңыз.`}</p><ul class="errs">${r.errors.slice(0, 50).map(e => `<li>${esc(e)}</li>`).join('')}</ul>`, [{ t: tr`Жабу`, v: null }]);
      apply(r);
    } catch (e) { console.warn(e); toast(e.message, true); }
  }
  async function apply(r) {
    const { state, kept } = Xlsx.toState(r, st), n = state.lessons.length;
    if (st && st.lessons.length) {
      const m = Xlsx.merge(r, st), some = a => esc(a.slice(0, 12).join(', ')) + (a.length > 12 ? ` ${tr`және тағы ${a.length - 12}`}` : ''), all = names('g'), inFile = new Set(m.added.concat(m.updated)), lost = all.filter(g => !inFile.has(g));
      const a = await UI.dialog(`<h2>${tr`Файлды қосу керек пе, әлде бәрін ауыстыру керек пе?`}</h2><p>${tr`<b>Қосу:</b>`} ${[m.added.length && tr`жаңа топтар қосылады (${some(m.added)})`, m.updated.length && tr`мына топтардың сабағы файлдағыдай жаңарады: ${some(m.updated)}`, lost.length && tr`қалған топтар орнында қалады`].filter(Boolean).join('; ')}. ${tr`Қоңырау уақыты мен оқу күндері өзгермейді.`}</p><p>${tr`<b>Бәрін ауыстыру:</b> тек файлдағы ${n} сабақ қалады.`}${lost.length ? ` ${tr`Мына топтар өшеді: ${some(lost)}.`}` : ` ${tr`Өзгермеген ${kept} сабақ өз орнында тұрады.`}`}</p>`,
        [{ t: tr`Болдырмау`, v: null, c: 'ghost' }, { t: tr`Бәрін ауыстыру`, v: 'all', c: lost.length ? 'ghost danger' : 'ghost' }, { t: tr`Қосу`, v: 'add' }]);
      if (!a) return;
      if (a.v === 'add') {
        change(() => { st = m.state; kind = 'g'; name = m.added[0] || m.updated[0]; });
        return toast(tr`Қосылды. Енді «Генерациялау» басып, «Орналаспағанын қосу» таңдаңыз.`);
      }
    }
    const set = () => { st = state; name = ''; };
    st ? change(set) : (set(), touched());
    toast(tr`${n} сабақ импортталды. Енді «Генерациялау» батырмасын басыңыз.`);
  }

  // ---------- генерация ----------
  async function run() {
    if (running) return;
    const live = Sched.active(st), have = live.filter(Sched.placed).length, left = live.length - have; let keep = false;
    if (!live.length) return toast(tr`Барлық сабақ аяқталған деп белгіленген.`, true);
    if (have) {
      const a = await UI.dialog(`<h2>${tr`Кестені генерациялау`}</h2><p>${left ? tr`${left} сабақ орналаспаған. Тек соларды қосуға немесе бәрін қайта құруға болады.` : tr`Барлық сабақ орналасқан.`} ${tr`Қайта құрса, қолмен енгізген өзгерістер жоғалады.`}</p>`, [{ t: tr`Болдырмау`, v: null, c: 'ghost' }, { t: tr`Бәрін қайта құру`, v: 'all', c: left ? 'ghost' : '' }].concat(left ? [{ t: tr`Орналаспағанын қосу`, v: 'keep' }] : []));
      if (!a) return; keep = a.v === 'keep';
    }
    running = true; render();
    try {
      const r = await new Promise((ok, no) => { const w = new Worker('js/sched.js?v=10'); w.onmessage = e => { w.terminate(); ok(e.data); }; w.onerror = () => { w.terminate(); no(new Error(tr`Генерация тоқтап қалды. Бетті жаңартып көріңіз.`)); }; w.postMessage({ state: Object.assign({}, st, { lessons: live }), opt: { keep, ms: 5000, seed: Math.floor(Math.random() * 1e9) } }); });
      running = false; change(() => { const done = st.lessons.filter(l => Sched.isDone(st, l)), was = st.reasons; st.lessons = r.lessons.concat(done); st.reasons = Object.assign({}, r.reasons); done.forEach(l => { st.reasons[l.id] = was[l.id]; }); });
      const bad = Object.keys(r.reasons).length; toast(bad ? tr`${bad} сабаққа орын табылмады. Себебі тізімде көрсетілген.` : tr`Кесте дайын, барлық сабақ орналасты.`, !!bad);
    } catch (e) { toast(e.message, true); }
    finally { if (running) { running = false; render(); } }
  }

  // ---------- қолмен түзету ----------
  const names = k => Sched.names(st, k), known = (k, v) => { v = v.replace(/\s+/g, ' ').trim(); return names(k).find(x => Xlsx.loose(x) === Xlsx.loose(v)) || v; };
  const list = a => `<ul class="errs">${Array.from(new Set(a)).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  async function moveTo(id, day, slot) {
    const l = byId(id); if (!l || (l.day === day && l.slot === slot)) return;
    if (day < 0) return change(() => { l.day = l.slot = -1; });
    let bad = Sched.issues(st, l, day, slot);
    // екі апталық сабаққа бұл жұптың басқа аптасы бос болса, соған қояды
    if (bad.length && l.week) { const w = 3 - l.week; if (!Sched.issues(st, Object.assign({}, l, { week: w }), day, slot).length) { change(() => { l.day = day; l.slot = slot; l.week = w; delete st.reasons[id]; }); return toast(tr`${Sched.WEEKS[w]} аптасына қойылды.`); } }
    if (!bad.length) return change(() => { l.day = day; l.slot = slot; delete st.reasons[id]; });
    // бір ғана сабақ кедергі болса, орын ауыстыруды ұсынады
    const block = st.lessons.filter(o => o.id !== id && o.day === day && o.slot === slot && Sched.meet(o, l) && Sched.share(o, l));
    const o = block.length === 1 && Sched.placed(l) ? block[0] : null, swap = o && !Sched.issues(st, l, day, slot, [o.id]).length && !Sched.issues(st, o, l.day, l.slot, [id]).length;
    const a = await UI.dialog(`<h2>${tr`${DAYS[day]}, ${slot + 1}-жұп: қайшылық бар`}</h2>${list(bad)}${swap ? `<p>${tr`«${esc(l.subject)}» мен «${esc(o.subject)}» орын ауыстырса, қайшылық болмайды.`}</p>` : ''}`, [{ t: tr`Болдырмау`, v: null, c: 'ghost' }, { t: tr`Бәрібір қою`, v: 'force', c: 'ghost' }].concat(swap ? [{ t: tr`Орын ауыстыру`, v: 'swap' }] : []));
    if (!a) return;
    change(() => { if (a.v === 'swap') { o.day = l.day; o.slot = l.slot; } l.day = day; l.slot = slot; delete st.reasons[id]; });
  }
  async function edit(id) {
    const old = id ? byId(id) : { id: 'm' + uid().slice(0, 8), teacher: kind === 't' ? name : '', subject: '', groups: kind === 'g' ? [name] : [], room: kind === 'r' ? name : '', day: -1, slot: -1 };
    const dl = (k, a) => `<datalist id="dl-${k}">${a.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`, inp = (n, t, v, k, req) => `<label>${t}<input name="${n}" value="${esc(v)}" ${k ? `list="dl-${k}"` : ''} ${req ? 'required' : ''} autocomplete="off"></label>`;
    const { days, bells } = st.settings;
    const make = f => ({ id: old.id, subject: f.subject.trim(), teacher: Sched.split(f.teacher).map(x => known('t', x)).join(', '), groups: Array.from(new Set(f.groups.split(/[,;]+/).map(x => x.trim()).filter(Boolean).map(g => known('g', g)))), room: Sched.split(f.room).map(x => known('r', x)).join(', '), day: f.day === '-1' ? -1 : +f.day, slot: f.day === '-1' ? -1 : +f.slot, week: +f.week });
    const a = await UI.dialog(`<h2>${id ? tr`Сабақты өзгерту` : tr`Сабақ қосу`}</h2><div class="form">${inp('subject', tr`Пән`, old.subject, 's', 1)}${inp('teacher', tr`Оқытушы (бірнешеу болса, үтірмен)`, old.teacher, 't', 1)}${inp('groups', tr`Топ (бірнешеу болса, үтірмен)`, old.groups.join(', '), '', 1)}${inp('room', tr`Кабинет`, old.room, 'r')}
      <label>${tr`Күн`}<select name="day"><option value="-1">${tr`Орналаспаған`}</option>${days.map(d => `<option value="${d}" ${d === old.day ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select></label>
      <label>${tr`Жұп`}<select name="slot">${bells.map((b, i) => `<option value="${i}" ${i === old.slot ? 'selected' : ''}>${tr`${i + 1}-жұп`}, ${b.from}–${b.to}</option>`).join('')}</select></label>
      <label>${tr`Апта`}<select name="week">${Sched.WEEKS.map((w, i) => `<option value="${i}" ${i === (old.week || 0) ? 'selected' : ''}>${w}</option>`).join('')}</select></label></div>
      <div class="live" aria-live="polite"></div>${dl('s', Array.from(new Set(st.lessons.map(l => l.subject))).sort())}${dl('t', names('t'))}${dl('r', names('r'))}`,
      (id ? [{ t: tr`Өшіру`, v: 'del', c: 'ghost danger', skip: 1 }] : []).concat({ t: tr`Болдырмау`, v: null, c: 'ghost' }, { t: id ? tr`Сақтау` : tr`Қосу`, v: 'ok' }), d => {
        const f = d.querySelector('form'), check = () => {
          const l = make(Object.fromEntries(new FormData(f))), bad = l.day < 0 ? [] : Sched.issues(st, l, l.day, l.slot); f.slot.disabled = l.day < 0;
          f.querySelector('.live').innerHTML = l.day < 0 ? '' : bad.length ? '<b>' + tr`Қайшылық бар` + '</b>' + list(bad) : '<p class="fine">' + tr`Бұл уақыт бос.` + '</p>';
        };
        f.oninput = check; check();
      });
    if (!a) return;
    if (a.v === 'del') return change(() => { st.lessons = st.lessons.filter(l => l.id !== id); delete st.reasons[id]; });
    const l = make(Object.assign({ slot: 0 }, a.f)); if (!l.subject || !l.teacher || !l.groups.length) return toast(tr`Пән, оқытушы және топ толтырылуы керек.`, true);
    change(() => { if (l.day >= 0) delete st.reasons[l.id]; id ? Object.assign(old, l) : st.lessons.push(l); });
  }
  // Оқытушының атын бір жерден өзгерту
  async function rename() {
    const from = name, all = names('t').filter(t => t !== from), before = Object.keys(Sched.conflicts(st)).length;
    const fix = v => { v = v.replace(/\s+/g, ' ').trim(); return all.find(t => Xlsx.loose(t) === Xlsx.loose(v)) || v; };
    const a = await UI.dialog(`<h2>${tr`Оқытушының атын өзгерту`}</h2><p>${tr`${esc(from)}: ${Sched.of(st, 't', from).length} сабақ. Аты барлық сабағында ауысады.`}</p><div class="form"><label>${tr`Жаңа аты`}<input name="to" value="${esc(from)}" list="dl-n" required autocomplete="off"></label></div><div class="live" aria-live="polite"></div><datalist id="dl-n">${all.map(t => `<option value="${esc(t)}">`).join('')}</datalist>`,
      [{ t: tr`Болдырмау`, v: null, c: 'ghost' }, { t: tr`Өзгерту`, v: 'ok' }], d => {
        const f = d.querySelector('form'), check = () => {
          const to = fix(f.to.value), n = all.includes(to) ? Object.keys(Sched.conflicts(Sched.rename(st, from, to))).length - before : 0;
          f.to.setCustomValidity(to.includes(',') ? tr`Бір ғана оқытушының атын жазыңыз, үтірсіз.` : '');
          f.querySelector('.live').innerHTML = all.includes(to) ? `<b>${tr`${esc(to)} кестеде бар, екеуі бір оқытушы болып бірігеді.`}</b>${n > 0 ? `<p>${tr`Біріктірсе, қайшылығы бар сабақ саны ${n}-ге артады. Бұл екі бөлек адам болуы мүмкін.`}</p>` : '<p class="fine">' + tr`Жаңа қайшылық шықпайды.` + '</p>'}` : '';
        };
        f.oninput = check; f.to.select();
      });
    if (!a) return;
    const to = fix(a.f.to); if (!to || to === from || to.includes(',')) return;
    change(() => { st = Sched.rename(st, from, to); name = to; }); toast(tr`«${from}» енді «${to}». Қолданушыларға көрсету үшін «Жариялау» басыңыз.`);
  }
  function wireDrag() {
    let id = null; const cells = root().querySelectorAll('td[data-d]'), tray = root().querySelector('.tray');
    const clear = () => { id = null; root().classList.remove('drag'); cells.forEach(c => { c.classList.remove('ok', 'no', 'over'); c.removeAttribute('title'); }); tray && tray.classList.remove('over'); };
    root().querySelectorAll('.les[draggable]').forEach(b => {
      b.onclick = () => edit(b.dataset.id); b.ondragend = clear;
      b.ondragstart = e => {
        id = b.dataset.id; e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; const l = byId(id);
        setTimeout(() => { if (!id) return; root().classList.add('drag'); cells.forEach(c => { const free = w => !Sched.issues(st, Object.assign({}, l, { week: w }), +c.dataset.d, +c.dataset.s).length; c.classList.add(free(l.week) || (l.week && free(3 - l.week)) ? 'ok' : 'no'); }); });
      };
    });
    const target = (el, fn) => { el.ondragover = e => { if (id) { e.preventDefault(); el.classList.add('over'); } }; el.ondragleave = e => { if (!el.contains(e.relatedTarget)) el.classList.remove('over'); }; el.ondrop = e => { e.preventDefault(); const x = id; clear(); if (x) fn(x); }; };
    cells.forEach(c => target(c, x => moveTo(x, +c.dataset.d, +c.dataset.s))); if (tray) target(tray, x => moveTo(x, -1, -1));
  }

  // ---------- аяқталған сабақтар ----------
  // Таңдалған топтың (оқытушының, кабинеттің) пәндері, әрқайсысы бір галочка
  let every = false, find = ''; // every: барлық топтың пәні
  function courses() {
    const m = new Map(); (every ? st.lessons : Sched.of(st, kind, name)).forEach(l => { const k = JSON.stringify([l.subject, l.teacher, l.groups]); m.has(k) ? m.get(k).push(l) : m.set(k, [l]); });
    return Array.from(m.values()).sort((a, b) => (every ? a[0].groups[0].localeCompare(b[0].groups[0], 'kk', { numeric: true }) : 0) || a[0].subject.localeCompare(b[0].subject, 'kk', { numeric: true }));
  }
  function finished() {
    const all = courses(), done = a => a.every(l => Sched.isDone(st, l)), n = all.filter(done).length;
    return `<section class="done"><h2>${tr`Аяқталған сабақты белгілеу`}${n ? `: ${n}` : ''}</h2><p class="tip">${tr`Пән аяқталса, галочка қойыңыз: ол кестеден алынады. Галочканы алсаңыз, бұрынғы орнына қайтады.`}</p><div class="bar"><div class="tabs" role="group" aria-label="${tr`Аяқталған сабақты белгілеу`}">${[[0, name], [1, tr`Барлық пән`]].map(([v, t]) => `<button type="button" data-every="${v}" aria-pressed="${every === !!v}">${esc(t)}</button>`).join('')}</div><input type="search" id="fq" value="${esc(find)}" placeholder="${tr`Пәнді, оқытушыны немесе топты іздеу`}" aria-label="${tr`Пәнді, оқытушыны немесе топты іздеу`}" autocomplete="off"></div><p id="fn" hidden>${tr`Ештеңе табылмады.`}</p><div class="list">${all.map((a, i) => { const l = a[0], c = String(a.reduce((s, x) => s + (x.week ? 0.5 : 1), 0)).replace('.', ','); return `<label class="${done(a) ? 'off' : ''}"><input type="checkbox" data-done="${i}" ${done(a) ? 'checked' : ''} ${running ? 'disabled' : ''}><span><b>${esc(l.subject)}</b><span>${esc([every || kind !== 'g' || l.groups.length > 1 ? l.groups.join(', ') : '', every || kind !== 't' || l.teacher !== name ? l.teacher : ''].filter(Boolean).join('; '))}; ${tr`аптасына ${c} рет`}</span></span></label>`; }).join('')}</div></section>`;
  }
  function filter() {
    const f = Xlsx.loose(find); let n = 0; root().querySelectorAll('.done .list label').forEach(x => { x.hidden = !!f && !Xlsx.loose(x.textContent).includes(f); if (!x.hidden) n++; });
    const e = document.getElementById('fn'); if (e) e.hidden = n > 0;
  }
  function mark(i, on) {
    const ids = courses()[i].map(l => l.id); change(() => { st = Sched.finish(st, ids, on); });
    const b = root().querySelector(`[data-done="${i}"]`); if (b) b.focus({ preventScroll: true });
    if (on) return toast(tr`Кестеден алынды. Қолданушыларға көрсету үшін «Жариялау» басыңыз.`);
    const conf = Sched.conflicts(st), bad = ids.some(x => conf[x]), out = ids.some(x => !Sched.placed(byId(x)));
    toast(bad ? tr`Орнына қайтты, бірақ ол уақытта қайшылық бар. Қызыл сабақты тексеріңіз.` : out ? tr`Бұрынғы уақыты белгісіз, сабақ орналаспағандар тізімінде тұр.` : tr`Сабақ бұрынғы орнына қайтты.`, bad || out);
  }

  // ---------- бет ----------
  function render() {
    if (!active) return;
    const has = st && st.lessons.length;
    const acts = `<div class="acts"><button class="btn ghost" data-a="template">${tr`Excel үлгісін жүктеп алу`}</button><button class="btn ${has ? 'ghost' : ''}" data-a="import">${tr`Excel-ден импорттау`}</button>${has ? `<button class="btn ghost" data-a="gen" ${running ? 'disabled' : ''}>${running ? tr`Кесте құрылуда…` : tr`Генерациялау`}</button><button class="btn ghost" data-a="undo" ${undo.length ? '' : 'disabled'}>${tr`Кері қайтару`}</button><a class="btn ghost" href="#zamena" target="_blank" rel="opener">${tr`Ауыстыру парағы (замена)`}</a><button class="btn ghost" data-a="print" ${running ? 'disabled' : ''}>${tr`Басып шығару`}</button><button class="btn ghost danger" data-a="wipe" ${running ? 'disabled' : ''}>${tr`Кестені өшіру`}</button><button class="btn mark" data-a="publish" ${running ? 'disabled' : ''}>${tr`Жариялау`}</button>` : `${undo.length ? '<button class="btn ghost" data-a="undo">' + tr`Кері қайтару` + '</button>' : ''}${pubRev && (dirty || base !== pubRev) ? '<button class="btn ghost danger" data-a="wipe">' + tr`Жарияланған кестені өшіру` + '</button>' : ''}`}</div>`;
    let body = '';
    if (!has) body = `<div class="empty"><h2>${tr`Сабақтар әлі жүктелмеген`}</h2><ol><li>${tr`Excel үлгісін жүктеп алып, оқытушы, пән, топ және аптасына неше рет екенін толтырыңыз.`}</li><li>${tr`Толтырылған файлды импорттаңыз.`}</li><li>${tr`«Генерациялау» батырмасы кестені өзі құрады.`}</li></ol>${API.demo ? '<button class="btn ghost" data-a="sample">' + tr`Мысал деректермен көру` + '</button>' : ''}</div>`;
    else {
      const conf = Sched.conflicts(st), cid = Object.keys(conf), live = Sched.active(st), left = live.filter(l => !Sched.placed(l)), all = names(kind), any = left.length < live.length;
      if (!all.includes(name)) name = all[0] || '';
      opt.conf = conf; const win = Sched.windows(st);
      body = `<p class="sum">${tr`<b>${live.length}</b> сабақ, <b>${names('g').length}</b> топ, <b>${names('t').length}</b> оқытушы.`} ${any ? tr`Топтардағы терезе саны: <b>${win}</b>.` : tr`Кестені құру үшін «Генерациялау» батырмасын басыңыз.`}</p>
      ${oldServer ? `<p class="warn">${OLD}</p>` : ''}
      ${View.hasWeeks(st) ? `<div class="bar"><span>${tr`Осы апта:`}</span><div class="tabs" role="group" aria-label="${tr`Осы апта`}">${[1, 2].map(w => `<button type="button" data-w="${w}" aria-pressed="${w === View.thisWeek(st)}">${Sched.WEEKS[w]}</button>`).join('')}</div><span class="tip">${tr`Дұрыс болмаса, ауыстырыңыз. Келесі апталар өзі кезектеседі.`}</span></div>` : ''}
      ${cid.length ? `<details class="warn"><summary>${tr`${cid.length} сабақта қайшылық бар`}</summary><ul>${cid.map(i => { const l = byId(i); return `<li><button class="lnk" data-go="${esc(i)}">${esc(l.groups.join(', '))}: ${esc(l.subject)}, ${DAYS[l.day]}, ${tr`${l.slot + 1}-жұп`}</button> ${esc(conf[i].join('; '))}</li>`; }).join('')}</ul></details>` : ''}
      <div class="bar"><div class="tabs" role="group" aria-label="${tr`Кесте түрі`}">${Object.keys(View.KINDS).map(k => `<button type="button" data-k="${k}" aria-pressed="${k === kind}">${View.KINDS[k]}</button>`).join('')}</div><select id="who" aria-label="${View.KINDS[kind]}">${all.map(x => `<option ${x === name ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><button class="btn ghost" data-a="add">${tr`Сабақ қосу`}</button>${kind === 't' ? '<button class="btn ghost" data-a="rename">' + tr`Атын өзгерту` + '</button>' : ''}</div>
      ${name ? View.grid(st, kind, name, opt) : '<p>' + tr`Кабинет көрсетілмеген.` + '</p>'}
      <p class="tip">${tr`Сабақты басқа ұяшыққа сүйреңіз немесе басып, уақытын, оқытушысын, кабинетін өзгертіңіз. Сүйрегенде жасыл ұяшық бос, қызыл ұяшықта қайшылық бар.`}</p>
      ${name ? finished() : ''}
      <section class="tray"><h2>${tr`Орналаспаған сабақтар: ${left.length}`}</h2>${left.length ? `<div class="traylist">${left.slice().sort((a, b) => Sched.of({ lessons: [b] }, kind, name).length - Sched.of({ lessons: [a] }, kind, name).length).slice(0, 60).map(l => `<button type="button" class="les" draggable="true" data-id="${esc(l.id)}">${l.week ? '<i class="wk">' + tr`Екі аптада 1 рет` + '</i>' : ''}<b>${esc(l.subject)}</b><span>${esc(l.groups.join(', '))}</span><span>${esc(l.teacher)}</span>${l.room ? `<em>${esc(l.room)}</em>` : ''}${st.reasons && st.reasons[l.id] ? `<small>${esc(I18n.msg(st.reasons[l.id]))}</small>` : ''}</button>`).join('')}</div>${left.length > 60 ? `<p>${tr`Тағы ${left.length - 60} сабақ бар.`}</p>` : ''}` : '<p>' + tr`Барлық сабақ орналасқан. Сабақты кестеден алып тастау үшін осында сүйреңіз.` + '</p>'}</section>`;
    }
    root().innerHTML = `<header class="board slim"><div class="in"><h1>${tr`Әкімші беті`}</h1><p id="status" role="status"></p><a class="back" href="#">${tr`Кестеге өту`}</a><button class="lnk" data-a="out">${tr`Шығу`}</button></div></header><div class="wrap admin">${acts}${body}</div>`;
    status(); if (has) { st.reasons = st.reasons || {}; View.wireDays(root(), opt); wireDrag(); }
    const who = document.getElementById('who'); if (who) who.onchange = () => { name = who.value; render(); };
    root().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; name = ''; render(); });
    root().querySelectorAll('[data-done]').forEach(b => b.onchange = () => mark(+b.dataset.done, b.checked));
    root().querySelectorAll('[data-every]').forEach(b => b.onclick = () => { every = b.dataset.every === '1'; render(); root().querySelector(`[data-every="${b.dataset.every}"]`).focus({ preventScroll: true }); });
    const fq = document.getElementById('fq'); if (fq) { fq.oninput = () => { find = fq.value; filter(); }; filter(); }
    root().querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const w = +b.dataset.w; if (w !== View.thisWeek(st)) change(() => { st.settings.weekA = Sched.weekStart(new Date(), w - 1); }); });
    root().querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const l = byId(b.dataset.go); kind = 'g'; name = l.groups[0]; opt.day = l.day; render(); edit(l.id); });
    root().querySelectorAll('[data-a]').forEach(b => b.onclick = () => acting[b.dataset.a](b));
  }
  const acting = {
    template: () => UI.download(Xlsx.template(), 'sabaq-kestesi-ulgi.xlsx'),
    print: () => Print.open(st, kind, ''),
    import: pickFile, gen: run, rename, add: () => edit(null),
    undo() { if (undo.length) { st = JSON.parse(undo.pop()); touched(); } },
    async out() { try { await flush(); } catch (e) { return toast(tr`Өзгеріс сақталмады, шықпай тұра тұрыңыз.`, true); } API.logout(); st = null; login(); },
    async sample() { const u = Xlsx.template(Xlsx.SAMPLE.concat([['Ахметов А.', 'Информатика', 'Ә-9-26', '2', '305', ''], ['Серікова Г.', 'Қазақ тілі', 'Ә-9-26', '2', '210', ''], ['Қасымова Д.', 'Математика', 'А-9-26', '2', '214', ''], ['Қасымова Д.', 'Математика', 'Ә-9-26', '2', '214', ''], ['Жүнісов Б.', 'Қазақстан тарихы', 'А-9-26', '2', '118', 'Дс'], ['Жүнісов Б.', 'Қазақстан тарихы', 'Ә-9-26', '1', '118', ''], ['Ли Е.', 'Ағылшын тілі', 'А-9-26', '2', '301', ''], ['Ли Е.', 'Ағылшын тілі', 'Ә-9-26', '2', '301', '']])); apply(await Xlsx.read(u.buffer)); },
    async publish(b) {
      const c = Object.keys(Sched.conflicts(st)).length, l = Sched.active(st).filter(x => !Sched.placed(x)).length;
      const w = [c && tr`${c} сабақта қайшылық бар`, l && tr`${l} сабақ орналаспаған, ол көрінбейді`].filter(Boolean).join('. ');
      if (!await UI.confirm(tr`Кестені жариялау керек пе?`, (w ? w + '. ' : '') + tr`Барлық қолданушы осы нұсқаны көреді.`, tr`Жариялау`)) return;
      await release(b, tr`Кесте жарияланды.`, tr`Жариялануда…`);
    },
    // Өшіру: тек әкімшідегі кесте немесе қолданушылар көретіні де
    async wipe(b) {
      const n = st.lessons.length, buttons = [{ t: tr`Болдырмау`, v: null, c: 'ghost' }];
      if (n) buttons.push({ t: pubRev ? tr`Тек осы беттен өшіру` : tr`Өшіру`, v: 'draft', c: pubRev ? 'ghost' : 'red' });
      if (pubRev) buttons.push({ t: n ? tr`Барлық жерден өшіру` : tr`Өшіру`, v: 'all', c: 'red' });
      const a = await UI.dialog(`<h2>${tr`Кестені өшіру керек пе?`}</h2><p>${n ? tr`Осы беттегі ${n} сабақ өшеді.` : tr`Қолданушылар көріп тұрған кесте өшеді.`} ${n && pubRev ? tr`Барлық жерден өшірсеңіз, қолданушылар да кестені көрмейді.` : ''}</p><p>${tr`Бетті жаппай тұрып «Кері қайтару» арқылы қалпына келтіруге болады. Бет жабылса, қайтарылмайды.`}</p>`, buttons);
      if (!a) return;
      if (n) change(() => { st.lessons = []; st.reasons = {}; st.shifts = {}; st.off = {}; });
      if (a.v === 'all') { await release(b, tr`Кесте барлық жерден өшірілді.`, tr`Өшірілуде…`); render(); } else toast(tr`Кесте осы беттен өшірілді.`);
    }
  };
  async function release(b, done, label) {
      await busy(b, async () => {
        clearTimeout(timer); while (saving) await saving.catch(() => { });
        dirty = false; const was = JSON.stringify(st);
        try { saving = send('publish'); const r = await saving; pubRev = r.rev; updated = r.updated; failed = ''; View.stale(); toast(done); }
        catch (e) { dirty = true; failed = e.message; if (e.session) login(); throw e; }
        finally { saving = null; if (JSON.stringify(st) !== was) dirty = true; status(); }
        if (dirty) flush().catch(() => { });
      }, label);
  }
  window.Admin = { open() { active = true; document.title = tr`Әкімші беті` + ' · ' + tr`Сабақ кестесі`; if (!API.token) return login(); st && (dirty || saving) ? render() : load(); }, leave() { active = false; } };
})();
