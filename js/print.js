// Басып шығару: әр кесте бөлек бетте немесе барлығы бір жалпы кестеде (A4, көлденең)
(function () {
  const { esc } = UI, COLS = 6; // жалпы кестеде бір бетке сыятын баған саны
  const TITLE = { g: n => tr`${n} тобының сабақ кестесі`, t: n => tr`${n} сабақ кестесі`, r: n => tr`${n} кабинетінің сабақ кестесі` };
  const room = l => l.room ? (/^\d/.test(l.room) ? tr`${l.room}-каб.` : l.room) : '';
  // tight: оқытушы мен кабинет бір жолда (жалпы кесте)
  const lesson = (l, kind, tight) => `<div class="pl">${l.week ? `<i>${Sched.WEEKS[l.week]}</i> ` : ''}<b>${esc(l.subject)}</b>${lines([kind !== 'g' ? l.groups.join(', ') : '', kind !== 't' ? l.teacher : '', kind !== 'r' ? room(l) : ''].filter(Boolean), tight).map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
  const lines = (a, tight) => tight ? [a.join(', ')] : a;
  const cell = (list, d, s, kind, tight) => list.filter(l => l.day === d && l.slot === s).sort((a, b) => (a.week || 0) - (b.week || 0)).map(l => lesson(l, kind, tight)).join('');
  // соңғы сабақтан кейінгі бос жұптар басылмайды
  const slots = (st, list) => st.settings.bells.slice(0, Math.max(1, ...list.filter(Sched.placed).map(l => l.slot + 1)));
  const time = (b, i) => `<th class="pt-time"><b>${i + 1}</b> ${b.from}–${b.to}</th>`;

  function single(st, kind, name) {
    const list = Sched.of(st, kind, name), days = st.settings.days;
    return `<section class="sheet"><h2>${TITLE[kind](esc(name))}</h2><table class="pt one"><thead><tr><th class="pt-time">${tr`Жұп`}</th>${days.map(d => `<th>${Sched.DAYS[d]}</th>`).join('')}</tr></thead><tbody>${slots(st, list).map((b, s) => `<tr>${time(b, s)}${days.map(d => `<td>${cell(list, d, s, kind)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
  }
  function common(st, kind, names) {
    const out = [];
    for (let i = 0; i < names.length; i += COLS) {
      const part = names.slice(i, i + COLS), lists = part.map(n => Sched.of(st, kind, n));
      out.push(`<section class="sheet"><table class="pt all"><colgroup><col style="width:8mm"><col style="width:20mm">${'<col>'.repeat(COLS)}</colgroup><thead><tr><th class="pt-cap" colspan="${COLS + 2}">${tr`Жалпы сабақ кестесі`}</th></tr><tr><th class="pt-day">${tr`Күн`}</th><th class="pt-time">${tr`Жұп`}</th>${part.map(n => `<th>${esc(n)}</th>`).join('')}${'<th class="pt-no"></th>'.repeat(COLS - part.length)}</tr></thead>${st.settings.days.map(d => { const rows = slots(st, lists.flat().filter(l => l.day === d)); return `<tbody>${rows.map((b, s) => `<tr>${s ? '' : `<th class="pt-day" rowspan="${rows.length}"><span>${Sched.DAYS[d]}</span></th>`}${time(b, s)}${lists.map(l => `<td>${cell(l, d, s, kind, true)}</td>`).join('')}${'<td class="pt-no"></td>'.repeat(COLS - part.length)}</tr>`).join('')}</tbody>`; }).join('')}</table></section>`);
    }
    return out.join('');
  }
  const build = (st, kind, names, layout) => layout === 'all' ? common(st, kind, names) : names.map(n => single(st, kind, n)).join('');

  function clear() { const x = document.getElementById('sheets'); if (x) x.remove(); document.body.classList.remove('printing'); }
  const run = (st, kind, names, layout) => raw(build(st, kind, names, layout));
  function raw(html) {
    clear();
    const box = document.createElement('div'); box.id = 'sheets'; box.innerHTML = html;
    document.body.appendChild(box); document.body.classList.add('printing');
    window.print();
  }
  window.addEventListener('afterprint', clear);

  async function open(st, kind, name) {
    const opts = k => { const n = Sched.names(st, k); return `<option value="">${tr`Барлығы (${n.length})`}</option>` + n.map(x => `<option value="${esc(x)}" ${k === kind && x === name ? 'selected' : ''}>${esc(x)}</option>`).join(''); };
    const left = Sched.active(st).filter(l => !Sched.placed(l)).length;
    const a = await UI.dialog(`<h2>${tr`Басып шығару`}</h2><div class="form"><label>${tr`Кесте түрі`}<select name="kind">${Object.keys(View.KINDS).map(k => `<option value="${k}" ${k === kind ? 'selected' : ''}>${View.KINDS[k]}</option>`).join('')}</select></label><label>${tr`Қайсысы`}<select name="who">${opts(kind)}</select></label></div>
      <fieldset class="lay"><legend>${tr`Беттегі орналасуы`}</legend><label><input type="radio" name="layout" value="each" checked> ${tr`Әр кесте бөлек бетте`}</label><label><input type="radio" name="layout" value="all"> ${tr`Жалпы кесте, бір бетте ${COLS} баған`}</label></fieldset>
      <p class="tip">${tr`Парақ: A4, көлденең. PDF керек болса, принтер орнына «PDF ретінде сақтау» таңдаңыз.`}${left ? ` ${tr`Орналаспаған ${left} сабақ басылмайды.`}` : ''}</p>`,
      [{ t: tr`Болдырмау`, v: null, c: 'ghost' }, { t: tr`Басып шығару`, v: 'ok' }], d => {
        const f = d.querySelector('form'), all = f.querySelector('[value=all]'), sync = () => { all.disabled = !!f.who.value; if (all.disabled) f.querySelector('[value=each]').checked = true; };
        f.kind.onchange = () => { f.who.innerHTML = opts(f.kind.value); sync(); }; f.who.onchange = sync; sync();
      });
    if (!a) return;
    const names = a.f.who ? [a.f.who] : Sched.names(st, a.f.kind);
    if (!names.length) return UI.toast(tr`Басып шығаратын кесте жоқ.`, true);
    run(st, a.f.kind, names, a.f.layout);
  }
  window.Print = { open, run, raw, build };
})();
