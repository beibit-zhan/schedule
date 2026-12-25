// Ауыстыру (замена) парағы: бір күннің кестесі негізгіден көшіріледі, өзгеріс тек сол күнге түседі
(function () {
  const { esc, root, toast, busy } = UI, MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
  const pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const human = s => { const d = Sched.parseDate(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${Sched.DAYS[Sched.dayOf(d)].toLowerCase()}`; };
  const about = l => [l.teacher, l.room && (/^\d/.test(l.room) ? l.room + '-каб.' : l.room)].filter(Boolean).join(', ');

  // ---------- күн кестесі: жолы — топ, бағаны — жұп ----------
  function table(st, items, o) {
    const list = Sched.changesOf(items), conf = o.conf || {}, all = new Set(Sched.names(st, 'g')); items.forEach(x => [x.from, x.to].forEach(l => l && l.groups.forEach(g => all.add(g))));
    const text = Xlsx.loose(o.q || ''), hit = g => !text || Xlsx.loose(g).includes(text) || items.some(x => [x.from, x.to].some(l => l && l.groups.includes(g) && Xlsx.loose(l.teacher + l.subject + l.room).includes(text)));
    const groups = Array.from(all).filter(hit).sort((a, b) => a.localeCompare(b, 'kk', { numeric: true }));
    const last = Math.max(1, ...items.flatMap(x => [x.from, x.to]).filter(Boolean).map(l => l.slot + 1)), bells = st.settings.bells.slice(0, o.edit ? undefined : last);
    const isChanged = x => list.some(c => c.item === x);
    const cell = (g, s) => items.map(x => {
      const ch = isChanged(x), here = l => l && l.slot === s && l.groups.includes(g), tag = o.edit ? 'button type="button"' : 'div', end = o.edit ? 'button' : 'div';
      if (here(x.to)) {
        const bad = conf[x.id], old = ch && here(x.from) ? `<s>${esc(x.from.subject)}, ${esc(about(x.from))}</s>` : '';
        return `<${tag} class="les${ch ? ' chg' : ''}${bad ? ' bad' : ''}" data-id="${esc(x.id)}">${old}<b>${esc(x.to.subject)}</b><span>${esc(about(x.to))}</span>${bad ? `<small>${esc(bad.join('; '))}</small>` : ''}</${end}>`;
      }
      return ch && here(x.from) ? `<${tag} class="les gone" data-id="${esc(x.id)}"><s>${esc(x.from.subject)}, ${esc(about(x.from))}</s><span>${x.to && x.to.groups.includes(g) ? `${x.to.slot + 1}-жұпқа ауысты` : 'Сабақ болмайды'}</span></${end}>` : '';
    }).join('');
    return groups.length ? `<div class="gridbox"><table class="grid day"><thead><tr><th class="gname">Топ</th>${bells.map((b, i) => `<th>${i + 1}-жұп <span>${b.from}–${b.to}</span></th>`).join('')}</tr></thead><tbody>${groups.map(g => `<tr><th class="gname">${esc(g)}</th>${bells.map((_, s) => { const c = cell(g, s); return `<td>${c}${o.edit && !/class="les(?! gone)/.test(c) ? `<button type="button" class="plus" data-g="${esc(g)}" data-s="${s}" aria-label="${esc(g)}, ${s + 1}-жұпқа сабақ қосу">+</button>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` : '<p>Ештеңе табылмады.</p>';
  }
  const rowsOf = list => list.slice().sort((a, b) => { const x = a.to || a.from, y = b.to || b.from; return x.slot - y.slot || x.groups[0].localeCompare(y.groups[0], 'kk', { numeric: true }); });
  // Ауыстырулар тізімі (экранда да, қағазда да)
  const changes = (list, cls) => `<table class="${cls}"><thead><tr><th>Жұп</th><th>Топ</th><th>Негізгі кестеде</th><th>Ауыстыру</th></tr></thead><tbody>${rowsOf(list).map(c => { const l = c.to || c.from, was = c.from, moved = was && c.to && was.slot !== c.to.slot; return `<tr><td>${moved ? `${was.slot + 1} → ${c.to.slot + 1}` : l.slot + 1}</td><td>${esc(l.groups.join(', '))}</td><td>${was ? `${esc(was.subject)}<br>${esc(about(was))}` : 'Сабақ жоқ'}</td><td>${c.to ? `<b>${esc(c.to.subject)}</b><br>${esc(about(c.to))}` : '<b>Сабақ болмайды</b>'}</td></tr>`; }).join('')}</tbody></table>`;
  function printList(date, list) { Print.raw(`<section class="sheet"><h2>Сабақ ауыстыру парағы: ${human(date)}, ${date.slice(0, 4)} ж.</h2>${changes(list, 'pt list')}</section>`); }
  function printDay(st, date, items) { Print.raw(`<section class="sheet paper"><h2>Сабақ кестесі: ${human(date)}, ${date.slice(0, 4)} ж.</h2>${table(st, items, {})}</section>`); }

  // ---------- қолданушыға ----------
  const about2 = (c, kind, name) => !kind || Sched.of({ lessons: [c.from, c.to].filter(Boolean) }, kind, name).length;
  function notice(subs, kind, name) {
    const now = iso(new Date()), days = Object.keys(subs || {}).filter(d => d >= now).sort().map(d => ({ d, list: subs[d].changes.filter(c => about2(c, kind, name)) })).filter(x => x.list.length);
    return days.length ? `<section class="subs"><h2>${kind ? 'Ауыстырулар бар' : 'Сабақ ауыстырулары'}</h2>${days.map(x => `<p><a href="#day/${x.d}">${human(x.d)}</a></p>${kind ? changes(x.list, 'chlist') : ''}`).join('')}</section>` : '';
  }
  function publicDay(st, subs, date) {
    const day = subs && subs[date], items = Sched.daySheet(st, date, day ? day.changes : []), list = Sched.changesOf(items);
    root().innerHTML = `<header class="board"><div class="in"><a class="back" href="#">Барлық кестеге өту</a><h1>${human(date)}</h1><p>${day ? 'Осы күнгі кесте, ауыстырулар белгіленген.' : 'Бұл күнге ауыстыру жоқ, негізгі кесте бойынша.'}</p></div></header><div class="wrap admin">${list.length ? `<h2>Ауыстырулар</h2>${changes(list, 'chlist')}` : ''}<h2>Күннің толық кестесі</h2>${table(st, items, {})}<div class="acts">${list.length ? '<button class="btn ghost" id="pl">Ауыстыруларды басып шығару</button>' : ''}<button class="btn ghost" id="pd">Толық кестені басып шығару</button></div></div>`;
    const pl = document.getElementById('pl'); if (pl) pl.onclick = () => printList(date, list); document.getElementById('pd').onclick = () => printDay(st, date, items);
    document.title = human(date) + ' · Сабақ кестесі';
  }

  // ---------- әкімшіге ----------
  let D = null, date = '', items = [], dirty = false, start = '', q = '', active = false, seq = 0;
  window.addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
  const bare = () => Sched.changesOf(items).map(c => ({ from: c.from, to: c.to })), print = () => JSON.stringify(bare());
  const nextDay = () => { const d = new Date(); for (let i = 0; i < 8; i++) { d.setDate(d.getDate() + 1); if (D.schedule.settings.days.includes(Sched.dayOf(d))) break; } return iso(d); };
  const world = () => ({ settings: Object.assign({}, D.schedule.settings, { days: [Sched.dayOf(Sched.parseDate(date))] }), shifts: {}, off: D.off || {}, lessons: items.map(x => x.to).filter(Boolean) });
  const page = body => { root().innerHTML = `<header class="board slim"><div class="in"><h1>Ауыстыру парағы (замена)</h1><p id="status" role="status"></p><a class="back" href="#admin">Әкімші беті</a><a class="back" href="#">Кестеге өту</a></div></header><div class="wrap admin">${body}</div>`; };
  const stop = (h, p) => page(`<div class="empty"><h2>${h}</h2><p>${p}</p></div>`);
  function pick(x) { date = x; const s = D.days[date]; items = Sched.daySheet(D.schedule, date, s ? s.changes : []); dirty = false; start = print(); history.replaceState(null, '', '#zamena/' + date); draw(); }
  async function open(want) {
    active = true; const my = ++seq; document.title = 'Ауыстыру парағы · Сабақ кестесі';
    if (!API.token) return stop('Алдымен әкімші болып кіріңіз', '<a href="#admin">Әкімші бетіне өту</a>');
    if (dirty && D) return draw();
    root().innerHTML = '<div class="loading" role="status">Жүктелуде…</div>';
    try { const r = await API.call('subs'); if (!active || my !== seq) return; D = r; }
    catch (e) {
      if (!active || my !== seq) return;
      return stop(...(e.session ? ['Сессия аяқталды', '<a href="#admin">Әкімші болып қайта кіріңіз</a>'] : /Белгісіз әрекет/.test(e.message) ? ['Google-дағы Code.gs ескі', 'Apps Script-ке жаңа Code.gs мәтінін қойып, Deploy → Manage deployments → New version жариялаңыз да, осы бетті жаңартыңыз.'] : ['Жүктелмеді', esc(e.message) + ' Бетті жаңартып көріңіз.']));
    }
    if (!D.schedule || !D.schedule.lessons.length) return stop('Негізгі кесте жарияланбаған', 'Ауыстыру жарияланған кестеден жасалады. Алдымен <a href="#admin">әкімші бетінде</a> кестені жариялаңыз.');
    pick(Sched.parseDate(want) ? want : nextDay());
  }
  function draw() {
    if (!active) return;
    const st = D.schedule, d = Sched.parseDate(date), list = Sched.changesOf(items), saved = D.days[date], conf = Sched.conflicts(world()), other = Object.keys(D.days).filter(x => x !== date).sort().reverse().slice(0, 12), y = scrollY;
    page(`<div class="bar"><label class="date">Күні<input type="date" id="date" value="${date}" required></label><p><b>${human(date)}</b>${st.lessons.some(l => l.week) ? `, ${Sched.WEEKS[Sched.weekOf(st.settings, d)].toLowerCase()} аптасы` : ''}</p>${other.length ? `<label class="date">Бұрын жасалғандары<select id="other"><option value="">Таңдаңыз</option>${other.map(x => `<option value="${x}">${human(x)}${D.days[x].show ? '' : ' (жарияланбаған)'}</option>`).join('')}</select></label>` : ''}</div>
      <p class="tip">Бұл — осы күнге арналған бөлек кесте, негізгі кесте өзгермейді. Сабақты басып ауыстырыңыз, бос ұяшыққа «+» арқылы сабақ қосыңыз.</p>
      <div class="acts"><button class="btn mark" data-a="show" ${dirty || (list.length && !(saved && saved.show)) ? '' : 'disabled'}>${saved && saved.show ? 'Өзгерісті жариялау' : 'Жариялау'}</button>${saved && saved.show ? '<button class="btn ghost" data-a="save">Қолданушылардан жасыру</button>' : `<button class="btn ghost" data-a="save" ${dirty ? '' : 'disabled'}>Жарияламай сақтау</button>`}<button class="btn ghost" data-a="list" ${list.length ? '' : 'disabled'}>Ауыстыруларды басып шығару</button><button class="btn ghost" data-a="day">Толық кестені басып шығару</button><button class="btn ghost danger" data-a="reset" ${list.length ? '' : 'disabled'}>Бәрін қайтару</button></div>
      <section><h2>Ауыстырулар: ${list.length}</h2>${list.length ? changes(list, 'chlist') : '<p class="tip">Әзірге өзгеріс жоқ.</p>'}</section>
      <input type="search" id="q" value="${esc(q)}" placeholder="Топты, оқытушыны немесе пәнді іздеу" aria-label="Топты, оқытушыны немесе пәнді іздеу" autocomplete="off">
      <div id="day"></div>`);
    status();
    const fill = () => {
      const box = document.getElementById('day'); box.innerHTML = table(st, items, { edit: true, conf, q });
      box.querySelectorAll('[data-id]').forEach(b => b.onclick = () => edit(items.find(x => x.id === b.dataset.id)));
      box.querySelectorAll('.plus').forEach(b => b.onclick = () => edit(null, b.dataset.g, +b.dataset.s));
    };
    const s = document.getElementById('q'); s.oninput = () => { q = s.value; fill(); }; fill(); window.scrollTo(0, y);
    const go = async x => { if (!Sched.parseDate(x) || x === date) return; if (dirty && !await UI.confirm('Сақталмаған өзгеріс бар', `${human(date)} күнгі сақталмаған өзгеріс жоғалады.`, 'Басқа күнге өту')) return draw(); q = ''; pick(x); };
    document.getElementById('date').onchange = e => go(e.target.value); const o = document.getElementById('other'); if (o) o.onchange = () => go(o.value);
    root().querySelectorAll('[data-a]').forEach(b => b.onclick = () => act[b.dataset.a](b));
  }
  function status() { const el = document.getElementById('status'), s = D.days[date]; if (el) el.textContent = dirty ? 'Сақталмаған өзгеріс бар.' : !s ? '' : s.show ? `Жарияланды: ${UI.date(s.updated)}` : 'Сақталды, қолданушыларға көрінбейді.'; }
  function touch() { dirty = print() !== start; draw(); }
  async function store(b, show) {
    const list = bare(), at = date;
    const bad = show ? Object.keys(Sched.conflicts(world())).length : 0;
    if (bad && !await UI.confirm('Қайшылық бар', `${bad} сабақта қайшылық бар. Бәрібір жариялау керек пе?`, 'Жариялау')) return;
    await busy(b, async () => {
      const r = await API.call('saveSub', { date: at, show, changes: list }); View.stale();
      if (r.day) D.days[at] = r.day; else delete D.days[at];
      dirty = false; start = print(); toast(!list.length ? 'Бұл күн негізгі кестеге қайтарылды.' : show ? 'Ауыстыру жарияланды.' : 'Сақталды, қолданушыларға көрінбейді.');
    }, 'Сақталуда…'); draw();
  }
  const act = {
    show: b => store(b, true), save: b => store(b, false),
    list: () => printList(date, Sched.changesOf(items)), day: () => printDay(D.schedule, date, items),
    async reset() { if (await UI.confirm('Барлық ауыстыруды қайтару керек пе?', `${human(date)} күні негізгі кестедегідей болады. Сақтаған соң ғана күшіне енеді.`, 'Қайтару')) { items = Sched.daySheet(D.schedule, date, []); touch(); } }
  };
  async function edit(item, group, slot) {
    const st = D.schedule, day = Sched.dayOf(Sched.parseDate(date)), l = item ? item.to || item.from : { subject: '', teacher: '', groups: [group], room: '', slot }, id = item ? item.id : 'x' + Date.now().toString(36);
    const teachers = Sched.names(st, 't'), known = (k, v) => { v = v.replace(/\s+/g, ' ').trim(); return Sched.names(st, k).find(x => Xlsx.loose(x) === Xlsx.loose(v)) || v; };
    const make = f => ({ id, subject: f.subject.trim(), teacher: Sched.split(f.teacher).map(x => known('t', x)).join(', '), groups: Array.from(new Set(f.groups.split(/[,;]+/).map(x => x.trim()).filter(Boolean).map(g => known('g', g)))), room: Sched.split(f.room).map(x => known('r', x)).join(', '), day, slot: +f.slot, week: 0 });
    // осы жұпта бос оқытушылар; осы топқа сабақ беретіндері алда
    const free = s => { const w = world(), taken = new Set(w.lessons.filter(o => o.slot === s && o.id !== id).flatMap(Sched.teachers)), own = t => st.lessons.some(o => Sched.teachers(o).includes(t) && o.groups.some(g => l.groups.includes(g))); const a = teachers.filter(t => !taken.has(t) && !(w.off[t] || []).includes(day)); return a.filter(own).map(t => [t, true]).concat(a.filter(t => !own(t)).map(t => [t, false])); };
    const inp = (n, t, v, dl, req) => `<label>${t}<input name="${n}" value="${esc(v)}" ${dl ? `list="sl-${n}"` : ''} ${req ? 'required' : ''} autocomplete="off"></label>`, dl = (n, a) => `<datalist id="sl-${n}">${a.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
    const changed = item && Sched.changesOf([item]).length, orig = item && item.from, two = Sched.teachers(l).length > 1;
    const a = await UI.dialog(`<h2>${item ? 'Сабақты ауыстыру' : 'Сабақ қосу'}</h2>${orig ? `<p>Негізгі кестеде: ${esc(orig.subject)}, ${esc(about(orig))}, ${orig.slot + 1}-жұп</p>` : ''}<div class="form">
      ${two ? `<label>Кімнің орнына<select name="out">${Sched.teachers(l).map(t => `<option>${esc(t)}</option>`).join('')}</select></label>` : ''}<label>Бос оқытушылар<select name="free"></select></label>${inp('teacher', 'Оқытушы', l.teacher, 1, 1)}${inp('subject', 'Пән', l.subject, 1, 1)}${inp('room', 'Кабинет', l.room, 1)}
      <label>Жұп<select name="slot">${st.settings.bells.map((b, i) => `<option value="${i}" ${i === l.slot ? 'selected' : ''}>${i + 1}-жұп, ${b.from}–${b.to}</option>`).join('')}</select></label>${inp('groups', 'Топ', l.groups.join(', '), 0, 1)}</div>
      <div class="live" aria-live="polite"></div>${dl('teacher', teachers)}${dl('subject', Array.from(new Set(st.lessons.map(x => x.subject))).sort())}${dl('room', Sched.names(st, 'r'))}`,
      [].concat(changed && orig ? [{ t: 'Негізгіге қайтару', v: 'back', c: 'ghost', skip: 1 }] : [], item && item.to ? [{ t: orig ? 'Сабақ болмайды' : 'Өшіру', v: 'off', c: 'ghost danger', skip: 1 }] : [], { t: 'Болдырмау', v: null, c: 'ghost' }, { t: item ? 'Ауыстыру' : 'Қосу', v: 'ok' }), d => {
        const f = d.querySelector('form'), list = () => { f.free.innerHTML = '<option value="">Таңдаңыз</option>' + free(+f.slot.value).map(([t, own]) => `<option value="${esc(t)}">${esc(t)}${own ? ' (осы топқа береді)' : ''}</option>`).join(''); };
        const check = () => { const n = make(Object.fromEntries(new FormData(f))), bad = Sched.issues(world(), n, day, n.slot); f.querySelector('.live').innerHTML = bad.length ? `<b>Қайшылық бар</b><ul class="errs">${Array.from(new Set(bad)).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="fine">Қайшылық жоқ.</p>'; };
        f.free.onchange = () => { if (!f.free.value) return; if (two) { f.teacher.value = Sched.teachers(l).map(t => t === f.out.value ? f.free.value : t).join(', '); return; } f.teacher.value = f.free.value; const t = st.lessons.filter(o => Sched.teachers(o).includes(f.free.value)), own = t.find(o => o.groups.some(g => l.groups.includes(g))); if (own) f.subject.value = own.subject; }; // пәні де ауысады
        if (two) f.out.onchange = f.free.onchange; f.slot.onchange = list; f.addEventListener('input', check); f.addEventListener('change', check); list(); check();
      });
    if (!a) return;
    if (a.v === 'back') item.to = item.from;
    else if (a.v === 'off') { if (orig) item.to = null; else items = items.filter(x => x !== item); }
    else { const n = make(a.f); if (!n.subject || !n.teacher || !n.groups.length) return toast('Пән, оқытушы және топ толтырылуы керек.', true); item ? item.to = n : items.push({ id, from: null, to: n }); }
    touch();
  }
  window.Subs = { open, leave() { active = false; seq++; }, notice, publicDay, human };
})();
