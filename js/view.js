// Кесте торы, қоңырау сызғышы және қолданушы беті
(function () {
  const { esc, root } = UI, KINDS = { g: tr`Топ`, t: tr`Оқытушы`, r: tr`Кабинет` }, FIND = { g: tr`Топты іздеу`, t: tr`Оқытушыны іздеу`, r: tr`Кабинетті іздеу` };
  const mins = s => { const [h, m] = s.split(':'); return h * 60 + +m; };
  const today = () => (new Date().getDay() + 6) % 7, nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const slotNow = bells => bells.findIndex(b => nowMin() >= mins(b.from) && nowMin() < mins(b.to));

  // Қоңырау сызғышы: бүгінгі жұптар уақыт бойынша, «қазір» белгісімен
  const hasWeeks = st => st.lessons.some(l => l.week), thisWeek = st => Sched.weekOf(st.settings, new Date());
  function ruler(st) {
    const set = st.settings, b = set.bells; if (!b.length) return '';
    const a = mins(b[0].from), z = mins(b[b.length - 1].to), pc = m => ((m - a) / (z - a) * 100).toFixed(2), n = nowMin(), study = set.days.includes(today()), cur = study ? slotNow(b) : -1;
    const next = b.findIndex(x => mins(x.from) > n);
    const say = !study ? tr`бүгін сабақ жоқ` : cur >= 0 ? tr`қазір ${cur + 1}-жұп, ${b[cur].to} аяқталады` : next >= 0 ? tr`${next + 1}-жұп ${b[next].from} басталады` : tr`бүгінгі сабақтар аяқталды`;
    return `<div class="ruler"><p>${Sched.DAYS[today()]}, ${say}${hasWeeks(st) ? `${tr`. Осы апта:`} <mark>${Sched.WEEKS[thisWeek(st)].toLowerCase()}</mark>` : ''}</p><div class="track" aria-hidden="true">${b.map((x, i) => `<i class="${i === cur ? 'on' : ''}" style="left:${pc(mins(x.from))}%;width:${(pc(mins(x.to)) - pc(mins(x.from))).toFixed(2)}%"><b>${i + 1}</b><span>${x.from}</span></i>`).join('')}${study && n >= a && n <= z ? `<u style="left:${pc(n)}%"></u>` : ''}</div></div>`;
  }

  function card(l, kind, o) {
    const sub = [kind !== 'g' ? l.groups.join(', ') : '', kind !== 't' ? l.teacher : ''].filter(Boolean), bad = o.conf && o.conf[l.id];
    const wk = l.week ? `<i class="wk${l.week === o.week ? ' cur' : ''}">${Sched.WEEKS[l.week]}</i>` : '', body = `${wk}<b>${esc(l.subject)}</b>${sub.map(x => `<span>${esc(x)}</span>`).join('')}${kind !== 'r' && l.room ? `<em>${esc(l.room)}</em>` : ''}`;
    return o.edit ? `<button type="button" class="les${l.week && l.week !== o.week ? ' alt' : ''}${bad ? ' bad' : ''}" draggable="true" data-id="${esc(l.id)}"${bad ? ` title="${esc(bad.join('\n'))}"` : ''}>${body}${bad ? '<small>' + tr`Қайшылық бар` + '</small>' : ''}</button>` : `<div class="les${l.week && l.week !== o.week ? ' alt' : ''}">${body}</div>`;
  }
  function grid(st, kind, name, o) {
    o = o || {}; const list = Sched.of(st, kind, name).filter(Sched.placed), { days, bells } = st.settings, t = today(), cur = days.includes(t) ? slotNow(bells) : -1;
    o.week = thisWeek(st);
    if (!days.includes(+o.day)) o.day = days.includes(t) ? t : days[0];
    const c = d => `${d === t ? ' today' : ''}${d === +o.day ? ' sel' : ''}`;
    return `<div class="days" role="group" aria-label="${tr`Күн`}">${days.map(d => `<button type="button" data-day="${d}" aria-pressed="${d === +o.day}">${Sched.SHORT[d]}</button>`).join('')}</div>
    <div class="gridbox"><table class="grid"><thead><tr><th class="time">${tr`Жұп`}</th>${days.map(d => `<th class="${c(d)}">${Sched.DAYS[d]}</th>`).join('')}</tr></thead><tbody>${bells.map((b, s) => `<tr><th class="time"><b>${s + 1}</b><span>${b.from}<br>${b.to}</span></th>${days.map(d => `<td class="${c(d)}${d === t && s === cur ? ' now' : ''}" data-d="${d}" data-s="${s}">${list.filter(l => l.day === d && l.slot === s).sort((a, b) => (a.week || 0) - (b.week || 0)).map(l => card(l, kind, o)).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  // Телефонда бір күн көрінеді: күн батырмалары
  function wireDays(box, o) {
    box.querySelectorAll('[data-day]').forEach(b => b.onclick = () => {
      o.day = +b.dataset.day; const i = Array.from(b.parentNode.children).indexOf(b) + 1;
      box.querySelectorAll('[data-day]').forEach(x => x.setAttribute('aria-pressed', x === b));
      box.querySelectorAll('.grid tr').forEach(r => Array.from(r.children).forEach((x, k) => x.classList.toggle('sel', k === i)));
    });
  }

  // ---------- қолданушы ----------
  let data = null, tab = 'g', opt = {}, seq = 0;
  const link = (k, n) => `#${k}/${encodeURIComponent(n)}`;
  function draw(kind, name) {
    const st = data && data.schedule;
    if (!st || !st.lessons.length) { root().innerHTML = `<header class="board"><div class="in"><h1>${tr`Сабақ кестесі`}</h1></div></header><div class="wrap"><div class="empty"><h2>${tr`Кесте әлі жарияланбаған`}</h2><p>${tr`Әкімші жариялаған соң, осы бетте көрінеді.`}</p></div></div>`; return; }
    const upd = data.updated ? `<p class="upd">${tr`Жаңартылды: ${UI.date(data.updated)}`}</p>` : '';
    if (kind === 'd') return Subs.publicDay(st, data.subs, name);
    if (kind) {
      const ok = Sched.names(st, kind).includes(name);
      root().innerHTML = `<header class="board"><div class="in"><a class="back" href="#">${tr`Басқа кестені таңдау`}</a><h1>${esc(name)}</h1>${ruler(st)}</div></header>
        <div class="wrap">${ok ? Subs.notice(data.subs, kind, name) + grid(st, kind, name, opt) + `<div class="under">${upd}${Sched.of(st, kind, name).some(l => l.week) ? '<p class="upd">' + tr`Алымы, бөлімі — екі аптада бір рет болатын сабақтар. Осы аптада жоқ сабақ бозғылт көрсетілген.` + '</p>' : ''}<button class="btn ghost" id="print">${tr`Басып шығару`}</button></div>` : `<div class="empty"><h2>${tr`Бұл атаумен сабақ табылмады`}</h2><p>${tr`Кесте өзгерген болуы мүмкін. <a href="#">Тізімнен таңдаңыз</a>.`}</p></div>`}</div>`;
      if (ok) { wireDays(root(), opt); document.getElementById('print').onclick = () => Print.run(data.schedule, kind, [name], 'each'); API.store.set('sch_last', link(kind, name)); }
      document.title = name + ' · ' + tr`Сабақ кестесі`; return;
    }
    document.title = tr`Сабақ кестесі`;
    const last = API.store.get('sch_last'), lm = /^#([gtr])\/(.+)$/.exec(last || ''), ln = lm && decodeURIComponent(lm[2]);
    root().innerHTML = `<header class="board"><div class="in"><h1>${tr`Сабақ кестесі`}</h1>${ruler(st)}</div></header><div class="wrap pick">${Subs.notice(data.subs)}
      <div class="tabs" role="group" aria-label="${tr`Кесте түрі`}">${Object.keys(KINDS).map(k => `<button type="button" data-k="${k}" aria-pressed="${k === tab}">${KINDS[k]}</button>`).join('')}</div>
      <input type="search" id="q" autocomplete="off">
      ${ln && Sched.names(st, lm[1]).includes(ln) ? `<p class="last">${tr`Соңғы ашқаныңыз:`} <a href="${esc(last)}">${esc(ln)}</a></p>` : ''}
      <div id="list"></div><div class="under">${upd}<button class="btn ghost" id="printall">${tr`Кестелерді басып шығару`}</button></div></div>`;
    document.getElementById('printall').onclick = () => Print.open(data.schedule, tab, '');
    const q = document.getElementById('q'), list = document.getElementById('list');
    const fill = () => {
      q.placeholder = FIND[tab]; q.setAttribute('aria-label', FIND[tab]);
      const f = Xlsx.loose(q.value), n = Sched.names(st, tab).filter(x => Xlsx.loose(x).includes(f));
      list.className = 'names ' + tab; list.innerHTML = n.map(x => `<a href="${esc(link(tab, x))}">${esc(x)}</a>`).join('') || '<p>' + tr`Ештеңе табылмады.` + '</p>';
    };
    q.oninput = fill; fill();
    root().querySelectorAll('[data-k]').forEach(b => b.onclick = () => { tab = b.dataset.k; q.value = ''; root().querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', x === b)); fill(); });
  }
  // Алдымен соңғы сақталған кесте, сосын серверден жаңасы
  async function open(kind, name) {
    const my = ++seq, still = () => my === seq;
    try { data = data || JSON.parse(API.store.get('sch_pub')); } catch (e) { }
    if (data) draw(kind, name); else root().innerHTML = '<div class="loading" role="status">' + tr`Кесте жүктелуде…` + '</div>';
    if (open.at && Date.now() - open.at < 60000) return;
    try {
      const d = await API.published(), same = data && JSON.stringify(data) === JSON.stringify(d);
      open.at = Date.now(); data = d; API.store.set('sch_pub', JSON.stringify(d));
      if (still() && !same) draw(kind, name);
    } catch (e) {
      if (!still()) return;
      if (data) UI.toast(tr`Жаңарту мүмкін болмады. Соңғы сақталған кесте көрсетілді.`, true);
      else { root().innerHTML = `<div class="wrap"><div class="empty"><h2>${tr`Кесте жүктелмеді`}</h2><p>${esc(I18n.msg(e.message))}</p><button class="btn" id="re">${tr`Қайта жүктеу`}</button></div></div>`; document.getElementById('re').onclick = () => open(kind, name); }
    }
  }
  window.View = { KINDS, hasWeeks, thisWeek, grid, wireDays, open, stale() { open.at = 0; seq++; }, leave() { seq++; } };
  setInterval(() => { const r = document.querySelector('.ruler'); if (r && data && data.schedule) r.outerHTML = ruler(data.schedule); }, 60000);
})();
