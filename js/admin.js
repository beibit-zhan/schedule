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
  const OLD = 'Google-дағы Code.gs ескі, алымы/бөлімін сақтай алмайды. Apps Script-ке жаңа кодты қойып, New version жариялаңыз да, бетті жаңартыңыз.';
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
    el.className = failed ? 'bad' : ''; el.textContent = failed ? 'Сақталмады: ' + failed : dirty || saving ? 'Сақталуда…' : !st ? '' : !st.lessons.length ? 'Сақталды.' : base && base === pubRev ? `Жарияланды: ${UI.date(updated)}` : 'Сақталды. Жарияланбаған өзгеріс бар.';
  }
  window.addEventListener('beforeunload', e => { if (dirty || saving) e.preventDefault(); });

  // ---------- кіру ----------
  function login(msg) {
    root().innerHTML = `<header class="board"><div class="in"><a class="back" href="#">Кестеге өту</a><h1>Әкімші беті</h1></div></header><div class="wrap"><form class="login"><label>Құпиясөз<input type="password" name="p" autocomplete="current-password" required></label>${API.demo ? '<p>Демо құпиясөз: demo-2026</p>' : ''}<button class="btn">Кіру</button></form></div>`;
    const f = root().querySelector('form'); f.p.focus(); if (msg) toast(msg, true);
    f.onsubmit = e => { e.preventDefault(); busy(f.querySelector('button'), async () => { await API.login(f.p.value.trim()); if (dirty && st) { render(); flush().catch(() => { }); } else await load(); }, 'Тексерілуде…'); };
  }
  async function load() {
    if (!active) return;
    root().innerHTML = '<div class="loading" role="status">Жүктелуде…</div>';
    try {
      const d = await API.call('draft'); oldServer = !(d.v >= 2); st = d.state; base = d.rev; pubRev = d.publishedRev; updated = d.updated; undo = []; failed = ''; maybe = '';
      if (active) render();
    } catch (e) { if (!active) return; if (e.session) return login(e.message); root().innerHTML = `<div class="wrap"><div class="empty"><h2>Жүктелмеді</h2><p>${esc(e.message)}</p><button class="btn" id="re">Қайта жүктеу</button></div></div>`; document.getElementById('re').onclick = load; }
  }

  // ---------- импорт ----------
  function pickFile() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx'; i.onchange = () => i.files[0] && importFile(i.files[0]); i.click(); }
  async function importFile(file) {
    try {
      const r = await Xlsx.read(await file.arrayBuffer());
      if (r.errors.length) return void await UI.dialog(`<h2>Файлда ${r.errors.length} қате бар</h2><p>Ештеңе импортталған жоқ. Қателерді түзетіп, файлды қайта таңдаңыз.</p><ul class="errs">${r.errors.slice(0, 50).map(e => `<li>${esc(e)}</li>`).join('')}</ul>`, [{ t: 'Жабу', v: null }]);
      apply(r);
    } catch (e) { console.warn(e); toast(e.message, true); }
  }
  async function apply(r) {
    const { state, kept } = Xlsx.toState(r, st), n = state.lessons.length;
    if (st && st.lessons.length) {
      const m = Xlsx.merge(r, st), some = a => esc(a.slice(0, 12).join(', ')) + (a.length > 12 ? ` және тағы ${a.length - 12}` : ''), all = names('g'), inFile = new Set(m.added.concat(m.updated)), lost = all.filter(g => !inFile.has(g));
      const a = await UI.dialog(`<h2>Файлды қосу керек пе, әлде бәрін ауыстыру керек пе?</h2><p><b>Қосу:</b> ${[m.added.length && `жаңа топтар қосылады (${some(m.added)})`, m.updated.length && `мына топтардың сабағы файлдағыдай жаңарады: ${some(m.updated)}`, lost.length && 'қалған топтар орнында қалады'].filter(Boolean).join('; ')}. Қоңырау уақыты мен оқу күндері өзгермейді.</p><p><b>Бәрін ауыстыру:</b> тек файлдағы ${n} сабақ қалады.${lost.length ? ` Мына топтар өшеді: ${some(lost)}.` : ` Өзгермеген ${kept} сабақ өз орнында тұрады.`}</p>`,
        [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: 'Бәрін ауыстыру', v: 'all', c: lost.length ? 'ghost danger' : 'ghost' }, { t: 'Қосу', v: 'add' }]);
      if (!a) return;
      if (a.v === 'add') {
        change(() => { st = m.state; kind = 'g'; name = m.added[0] || m.updated[0]; });
        return toast('Қосылды. Енді «Генерациялау» басып, «Орналаспағанын қосу» таңдаңыз.');
      }
    }
    const set = () => { st = state; name = ''; };
    st ? change(set) : (set(), touched());
    toast(`${n} сабақ импортталды. Енді «Генерациялау» батырмасын басыңыз.`);
  }

  // ---------- генерация ----------
  async function run() {
    if (running) return;
    const have = st.lessons.filter(Sched.placed).length, left = st.lessons.length - have; let keep = false;
    if (have) {
      const a = await UI.dialog(`<h2>Кестені генерациялау</h2><p>${left ? `${left} сабақ орналаспаған. Тек соларды қосуға немесе бәрін қайта құруға болады.` : 'Барлық сабақ орналасқан.'} Қайта құрса, қолмен енгізген өзгерістер жоғалады.</p>`, [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: 'Бәрін қайта құру', v: 'all', c: left ? 'ghost' : '' }].concat(left ? [{ t: 'Орналаспағанын қосу', v: 'keep' }] : []));
      if (!a) return; keep = a.v === 'keep';
    }
    running = true; render();
    try {
      const r = await new Promise((ok, no) => { const w = new Worker('js/sched.js?v=6'); w.onmessage = e => { w.terminate(); ok(e.data); }; w.onerror = () => { w.terminate(); no(new Error('Генерация тоқтап қалды. Бетті жаңартып көріңіз.')); }; w.postMessage({ state: st, opt: { keep, ms: 5000, seed: Math.floor(Math.random() * 1e9) } }); });
      running = false; change(() => { st.lessons = r.lessons; st.reasons = r.reasons; });
      const bad = Object.keys(r.reasons).length; toast(bad ? `${bad} сабаққа орын табылмады. Себебі тізімде көрсетілген.` : 'Кесте дайын, барлық сабақ орналасты.', !!bad);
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
    if (bad.length && l.week) { const w = 3 - l.week; if (!Sched.issues(st, Object.assign({}, l, { week: w }), day, slot).length) { change(() => { l.day = day; l.slot = slot; l.week = w; delete st.reasons[id]; }); return toast(`${Sched.WEEKS[w]} аптасына қойылды.`); } }
    if (!bad.length) return change(() => { l.day = day; l.slot = slot; delete st.reasons[id]; });
    // бір ғана сабақ кедергі болса, орын ауыстыруды ұсынады
    const block = st.lessons.filter(o => o.id !== id && o.day === day && o.slot === slot && Sched.meet(o, l) && Sched.share(o, l));
    const o = block.length === 1 && Sched.placed(l) ? block[0] : null, swap = o && !Sched.issues(st, l, day, slot, [o.id]).length && !Sched.issues(st, o, l.day, l.slot, [id]).length;
    const a = await UI.dialog(`<h2>${DAYS[day]}, ${slot + 1}-жұп: қайшылық бар</h2>${list(bad)}${swap ? `<p>«${esc(l.subject)}» мен «${esc(o.subject)}» орын ауыстырса, қайшылық болмайды.</p>` : ''}`, [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: 'Бәрібір қою', v: 'force', c: 'ghost' }].concat(swap ? [{ t: 'Орын ауыстыру', v: 'swap' }] : []));
    if (!a) return;
    change(() => { if (a.v === 'swap') { o.day = l.day; o.slot = l.slot; } l.day = day; l.slot = slot; delete st.reasons[id]; });
  }
  async function edit(id) {
    const old = id ? byId(id) : { id: 'm' + uid().slice(0, 8), teacher: kind === 't' ? name : '', subject: '', groups: kind === 'g' ? [name] : [], room: kind === 'r' ? name : '', day: -1, slot: -1 };
    const dl = (k, a) => `<datalist id="dl-${k}">${a.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`, inp = (n, t, v, k, req) => `<label>${t}<input name="${n}" value="${esc(v)}" ${k ? `list="dl-${k}"` : ''} ${req ? 'required' : ''} autocomplete="off"></label>`;
    const { days, bells } = st.settings;
    const make = f => ({ id: old.id, subject: f.subject.trim(), teacher: Sched.split(f.teacher).map(x => known('t', x)).join(', '), groups: Array.from(new Set(f.groups.split(/[,;]+/).map(x => x.trim()).filter(Boolean).map(g => known('g', g)))), room: Sched.split(f.room).map(x => known('r', x)).join(', '), day: f.day === '-1' ? -1 : +f.day, slot: f.day === '-1' ? -1 : +f.slot, week: +f.week });
    const a = await UI.dialog(`<h2>${id ? 'Сабақты өзгерту' : 'Сабақ қосу'}</h2><div class="form">${inp('subject', 'Пән', old.subject, 's', 1)}${inp('teacher', 'Оқытушы (бірнешеу болса, үтірмен)', old.teacher, 't', 1)}${inp('groups', 'Топ (бірнешеу болса, үтірмен)', old.groups.join(', '), '', 1)}${inp('room', 'Кабинет', old.room, 'r')}
      <label>Күн<select name="day"><option value="-1">Орналаспаған</option>${days.map(d => `<option value="${d}" ${d === old.day ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select></label>
      <label>Жұп<select name="slot">${bells.map((b, i) => `<option value="${i}" ${i === old.slot ? 'selected' : ''}>${i + 1}-жұп, ${b.from}–${b.to}</option>`).join('')}</select></label>
      <label>Апта<select name="week">${Sched.WEEKS.map((w, i) => `<option value="${i}" ${i === (old.week || 0) ? 'selected' : ''}>${w}</option>`).join('')}</select></label></div>
      <div class="live" aria-live="polite"></div>${dl('s', Array.from(new Set(st.lessons.map(l => l.subject))).sort())}${dl('t', names('t'))}${dl('r', names('r'))}`,
      (id ? [{ t: 'Өшіру', v: 'del', c: 'ghost danger', skip: 1 }] : []).concat({ t: 'Болдырмау', v: null, c: 'ghost' }, { t: id ? 'Сақтау' : 'Қосу', v: 'ok' }), d => {
        const f = d.querySelector('form'), check = () => {
          const l = make(Object.fromEntries(new FormData(f))), bad = l.day < 0 ? [] : Sched.issues(st, l, l.day, l.slot); f.slot.disabled = l.day < 0;
          f.querySelector('.live').innerHTML = l.day < 0 ? '' : bad.length ? '<b>Қайшылық бар</b>' + list(bad) : '<p class="fine">Бұл уақыт бос.</p>';
        };
        f.oninput = check; check();
      });
    if (!a) return;
    if (a.v === 'del') return change(() => { st.lessons = st.lessons.filter(l => l.id !== id); delete st.reasons[id]; });
    const l = make(Object.assign({ slot: 0 }, a.f)); if (!l.subject || !l.teacher || !l.groups.length) return toast('Пән, оқытушы және топ толтырылуы керек.', true);
    change(() => { if (l.day >= 0) delete st.reasons[l.id]; id ? Object.assign(old, l) : st.lessons.push(l); });
  }
  // Оқытушының атын бір жерден өзгерту
  async function rename() {
    const from = name, all = names('t').filter(t => t !== from), before = Object.keys(Sched.conflicts(st)).length;
    const fix = v => { v = v.replace(/\s+/g, ' ').trim(); return all.find(t => Xlsx.loose(t) === Xlsx.loose(v)) || v; };
    const a = await UI.dialog(`<h2>Оқытушының атын өзгерту</h2><p>${esc(from)}: ${Sched.of(st, 't', from).length} сабақ. Аты барлық сабағында ауысады.</p><div class="form"><label>Жаңа аты<input name="to" value="${esc(from)}" list="dl-n" required autocomplete="off"></label></div><div class="live" aria-live="polite"></div><datalist id="dl-n">${all.map(t => `<option value="${esc(t)}">`).join('')}</datalist>`,
      [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: 'Өзгерту', v: 'ok' }], d => {
        const f = d.querySelector('form'), check = () => {
          const to = fix(f.to.value), n = all.includes(to) ? Object.keys(Sched.conflicts(Sched.rename(st, from, to))).length - before : 0;
          f.to.setCustomValidity(to.includes(',') ? 'Бір ғана оқытушының атын жазыңыз, үтірсіз.' : '');
          f.querySelector('.live').innerHTML = all.includes(to) ? `<b>${esc(to)} кестеде бар, екеуі бір оқытушы болып бірігеді.</b>${n > 0 ? `<p>Біріктірсе, қайшылығы бар сабақ саны ${n}-ге артады. Бұл екі бөлек адам болуы мүмкін.</p>` : '<p class="fine">Жаңа қайшылық шықпайды.</p>'}` : '';
        };
        f.oninput = check; f.to.select();
      });
    if (!a) return;
    const to = fix(a.f.to); if (!to || to === from || to.includes(',')) return;
    change(() => { st = Sched.rename(st, from, to); name = to; }); toast(`«${from}» енді «${to}». Қолданушыларға көрсету үшін «Жариялау» басыңыз.`);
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

  // ---------- бет ----------
  function render() {
    if (!active) return;
    const has = st && st.lessons.length;
    const acts = `<div class="acts"><button class="btn ghost" data-a="template">Excel үлгісін жүктеп алу</button><button class="btn ${has ? 'ghost' : ''}" data-a="import">Excel-ден импорттау</button>${has ? `<button class="btn ghost" data-a="gen" ${running ? 'disabled' : ''}>${running ? 'Кесте құрылуда…' : 'Генерациялау'}</button><button class="btn ghost" data-a="undo" ${undo.length ? '' : 'disabled'}>Кері қайтару</button><a class="btn ghost" href="#zamena" target="_blank" rel="opener">Ауыстыру парағы (замена)</a><button class="btn ghost" data-a="print" ${running ? 'disabled' : ''}>Басып шығару</button><button class="btn ghost danger" data-a="wipe" ${running ? 'disabled' : ''}>Кестені өшіру</button><button class="btn mark" data-a="publish" ${running ? 'disabled' : ''}>Жариялау</button>` : `${undo.length ? '<button class="btn ghost" data-a="undo">Кері қайтару</button>' : ''}${pubRev && (dirty || base !== pubRev) ? '<button class="btn ghost danger" data-a="wipe">Жарияланған кестені өшіру</button>' : ''}`}</div>`;
    let body = '';
    if (!has) body = `<div class="empty"><h2>Сабақтар әлі жүктелмеген</h2><ol><li>Excel үлгісін жүктеп алып, оқытушы, пән, топ және аптасына неше рет екенін толтырыңыз.</li><li>Толтырылған файлды импорттаңыз.</li><li>«Генерациялау» батырмасы кестені өзі құрады.</li></ol>${API.demo ? '<button class="btn ghost" data-a="sample">Мысал деректермен көру</button>' : ''}</div>`;
    else {
      const conf = Sched.conflicts(st), cid = Object.keys(conf), left = st.lessons.filter(l => !Sched.placed(l)), all = names(kind), any = left.length < st.lessons.length;
      if (!all.includes(name)) name = all[0] || '';
      opt.conf = conf; const win = Sched.windows(st);
      body = `<p class="sum"><b>${st.lessons.length}</b> сабақ, <b>${names('g').length}</b> топ, <b>${names('t').length}</b> оқытушы. ${any ? `Топтардағы терезе саны: <b>${win}</b>.` : 'Кестені құру үшін «Генерациялау» батырмасын басыңыз.'}</p>
      ${oldServer ? `<p class="warn">${OLD}</p>` : ''}
      ${View.hasWeeks(st) ? `<div class="bar"><span>Осы апта:</span><div class="tabs" role="group" aria-label="Осы апта">${[1, 2].map(w => `<button type="button" data-w="${w}" aria-pressed="${w === View.thisWeek(st)}">${Sched.WEEKS[w]}</button>`).join('')}</div><span class="tip">Дұрыс болмаса, ауыстырыңыз. Келесі апталар өзі кезектеседі.</span></div>` : ''}
      ${cid.length ? `<details class="warn"><summary>${cid.length} сабақта қайшылық бар</summary><ul>${cid.map(i => { const l = byId(i); return `<li><button class="lnk" data-go="${esc(i)}">${esc(l.groups.join(', '))}: ${esc(l.subject)}, ${DAYS[l.day]}, ${l.slot + 1}-жұп</button> ${esc(conf[i].join('; '))}</li>`; }).join('')}</ul></details>` : ''}
      <div class="bar"><div class="tabs" role="group" aria-label="Кесте түрі">${Object.keys(View.KINDS).map(k => `<button type="button" data-k="${k}" aria-pressed="${k === kind}">${View.KINDS[k]}</button>`).join('')}</div><select id="who" aria-label="${View.KINDS[kind]}">${all.map(x => `<option ${x === name ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><button class="btn ghost" data-a="add">Сабақ қосу</button>${kind === 't' ? '<button class="btn ghost" data-a="rename">Атын өзгерту</button>' : ''}</div>
      ${name ? View.grid(st, kind, name, opt) : '<p>Кабинет көрсетілмеген.</p>'}
      <p class="tip">Сабақты басқа ұяшыққа сүйреңіз немесе басып, уақытын, оқытушысын, кабинетін өзгертіңіз. Сүйрегенде жасыл ұяшық бос, қызыл ұяшықта қайшылық бар.</p>
      <section class="tray"><h2>Орналаспаған сабақтар: ${left.length}</h2>${left.length ? `<div class="traylist">${left.slice().sort((a, b) => Sched.of({ lessons: [b] }, kind, name).length - Sched.of({ lessons: [a] }, kind, name).length).slice(0, 60).map(l => `<button type="button" class="les" draggable="true" data-id="${esc(l.id)}">${l.week ? '<i class="wk">Екі аптада 1 рет</i>' : ''}<b>${esc(l.subject)}</b><span>${esc(l.groups.join(', '))}</span><span>${esc(l.teacher)}</span>${l.room ? `<em>${esc(l.room)}</em>` : ''}${st.reasons && st.reasons[l.id] ? `<small>${esc(st.reasons[l.id])}</small>` : ''}</button>`).join('')}</div>${left.length > 60 ? `<p>Тағы ${left.length - 60} сабақ бар.</p>` : ''}` : '<p>Барлық сабақ орналасқан. Сабақты кестеден алып тастау үшін осында сүйреңіз.</p>'}</section>`;
    }
    root().innerHTML = `<header class="board slim"><div class="in"><h1>Әкімші беті</h1><p id="status" role="status"></p><a class="back" href="#">Кестеге өту</a><button class="lnk" data-a="out">Шығу</button></div></header><div class="wrap admin">${acts}${body}</div>`;
    status(); if (has) { st.reasons = st.reasons || {}; View.wireDays(root(), opt); wireDrag(); }
    const who = document.getElementById('who'); if (who) who.onchange = () => { name = who.value; render(); };
    root().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; name = ''; render(); });
    root().querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const w = +b.dataset.w; if (w !== View.thisWeek(st)) change(() => { st.settings.weekA = Sched.weekStart(new Date(), w - 1); }); });
    root().querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const l = byId(b.dataset.go); kind = 'g'; name = l.groups[0]; opt.day = l.day; render(); edit(l.id); });
    root().querySelectorAll('[data-a]').forEach(b => b.onclick = () => acting[b.dataset.a](b));
  }
  const acting = {
    template: () => UI.download(Xlsx.template(), 'sabaq-kestesi-ulgi.xlsx'),
    print: () => Print.open(st, kind, ''),
    import: pickFile, gen: run, rename, add: () => edit(null),
    undo() { if (undo.length) { st = JSON.parse(undo.pop()); touched(); } },
    async out() { try { await flush(); } catch (e) { return toast('Өзгеріс сақталмады, шықпай тұра тұрыңыз.', true); } API.logout(); st = null; login(); },
    async sample() { const u = Xlsx.template(Xlsx.SAMPLE.concat([['Ахметов А.', 'Информатика', 'Ә-9-26', '2', '305', ''], ['Серікова Г.', 'Қазақ тілі', 'Ә-9-26', '2', '210', ''], ['Қасымова Д.', 'Математика', 'А-9-26', '2', '214', ''], ['Қасымова Д.', 'Математика', 'Ә-9-26', '2', '214', ''], ['Жүнісов Б.', 'Қазақстан тарихы', 'А-9-26', '2', '118', 'Дс'], ['Жүнісов Б.', 'Қазақстан тарихы', 'Ә-9-26', '1', '118', ''], ['Ли Е.', 'Ағылшын тілі', 'А-9-26', '2', '301', ''], ['Ли Е.', 'Ағылшын тілі', 'Ә-9-26', '2', '301', '']])); apply(await Xlsx.read(u.buffer)); },
    async publish(b) {
      const c = Object.keys(Sched.conflicts(st)).length, l = st.lessons.filter(x => !Sched.placed(x)).length;
      const w = [c && `${c} сабақта қайшылық бар`, l && `${l} сабақ орналаспаған, ол көрінбейді`].filter(Boolean).join('. ');
      if (!await UI.confirm('Кестені жариялау керек пе?', (w ? w + '. ' : '') + 'Барлық қолданушы осы нұсқаны көреді.', 'Жариялау')) return;
      await release(b, 'Кесте жарияланды.', 'Жариялануда…');
    },
    // Өшіру: тек әкімшідегі кесте немесе қолданушылар көретіні де
    async wipe(b) {
      const n = st.lessons.length, buttons = [{ t: 'Болдырмау', v: null, c: 'ghost' }];
      if (n) buttons.push({ t: pubRev ? 'Тек осы беттен өшіру' : 'Өшіру', v: 'draft', c: pubRev ? 'ghost' : 'red' });
      if (pubRev) buttons.push({ t: n ? 'Барлық жерден өшіру' : 'Өшіру', v: 'all', c: 'red' });
      const a = await UI.dialog(`<h2>Кестені өшіру керек пе?</h2><p>${n ? `Осы беттегі ${n} сабақ өшеді.` : 'Қолданушылар көріп тұрған кесте өшеді.'} ${n && pubRev ? 'Барлық жерден өшірсеңіз, қолданушылар да кестені көрмейді.' : ''}</p><p>Бетті жаппай тұрып «Кері қайтару» арқылы қалпына келтіруге болады. Бет жабылса, қайтарылмайды.</p>`, buttons);
      if (!a) return;
      if (n) change(() => { st.lessons = []; st.reasons = {}; st.shifts = {}; st.off = {}; });
      if (a.v === 'all') { await release(b, 'Кесте барлық жерден өшірілді.', 'Өшірілуде…'); render(); } else toast('Кесте осы беттен өшірілді.');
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
  window.Admin = { open() { active = true; document.title = 'Әкімші беті · Сабақ кестесі'; if (!API.token) return login(); st && (dirty || saving) ? render() : load(); }, leave() { active = false; } };
})();
