// =====================================================================
//  Сервер логикасы. Дәл осы код Apps Script-те (Code.gs), демо режимде браузерде және тесттерде жүреді.
//  Сақтау қабаты (db): get(key), put(key, { rev, updated, data }), now, password, secret
// =====================================================================
var Core = (function () {
  const TOKEN_DAYS = 30, fail = m => { throw new Error(m); };
  const str = (v, n) => String(v === undefined || v === null ? '' : v).trim().slice(0, n);
  const int = v => { const n = Math.round(Number(v)); return isFinite(n) ? n : -1; };

  const nums = (a, lo, hi) => (Array.isArray(a) ? a : []).map(int).filter(n => n >= lo && n <= hi);
  const lesson = l => ({ id: str(l.id, 40), teacher: str(l.teacher, 100), subject: str(l.subject, 200), groups: (l.groups || []).slice(0, 10).map(g => str(g, 40)), room: str(l.room, 60), day: int(l.day), slot: int(l.slot), week: [1, 2].includes(int(l.week)) ? int(l.week) : 0 });
  function clean(s) {
    if (!s || !s.settings || !Array.isArray(s.lessons)) fail('Кесте деректері қате.');
    if (s.lessons.length > 5000) fail('Сабақ саны 5000-нан аспауы керек.');
    const map = (o, f) => { const r = {}; Object.keys(o || {}).slice(0, 2000).forEach(k => { r[str(k, 100)] = f(o[k]); }); return r; };
    return {
      settings: { days: nums(s.settings.days, 0, 6), weekA: /^\d{4}-\d\d-\d\d$/.test(s.settings.weekA || '') ? s.settings.weekA : '', bells: (s.settings.bells || []).slice(0, 14).map(b => ({ from: str(b.from, 5), to: str(b.to, 5), shifts: nums(b.shifts, 1, 3) })) },
      shifts: map(s.shifts, v => int(v)), off: map(s.off, v => nums(v, 0, 6)),
      reasons: map(s.reasons, v => str(v, 300)),
      lessons: s.lessons.map(lesson)
    };
  }

  function create(db, sha256) {
    const sign = exp => { const s = db.secret(); return sha256([s, exp, db.password(), s].join('|')); };
    function auth(d) {
      const p = String(d.token || '').split('.');
      if (p.length !== 2 || !(Number(p[0]) > db.now()) || sign(p[0]) !== p[1]) fail('Сессия аяқталды. Қайта кіріңіз.');
    }
    function login(d) {
      const pass = String(db.password() || '').trim();
      if (pass.length < 8) fail('«Баптау» парағындағы құпиясөз кемінде 8 таңба болсын.');
      if (str(d.password, 200) !== pass) { if (db.slow) db.slow(); fail('Құпиясөз қате.'); }
      const exp = db.now() + TOKEN_DAYS * 864e5;
      return { token: exp + '.' + sign(exp) };
    }
    const day = ms => new Date(ms).toISOString().slice(0, 10), days = () => { const s = db.get('subs'); return s ? s.data : {}; };
    // Көпшілікке тек жарияланған, өтіп кетпеген күндердің ауыстыруы шығады
    function published() {
      const r = db.get('published'), all = days(), subs = {};
      Object.keys(all).filter(k => all[k].show && k >= day(db.now() - 864e5)).forEach(k => { subs[k] = { changes: all[k].changes, updated: all[k].updated }; });
      return { schedule: r ? r.data : null, updated: r ? r.updated : '', rev: r ? r.rev : '', subs };
    }
    function subs(d) { auth(d); const p = db.get('published'), r = db.get('draft'); return { days: days(), schedule: p ? p.data : null, off: r ? r.data.off : {} }; }
    function saveSub(d) {
      auth(d);
      const date = str(d.date, 10), list = Array.isArray(d.changes) ? d.changes : [], all = days();
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(Date.parse(date))) fail('Күні қате.');
      if (list.length > 500) fail('Бір күнге 500-ден көп ауыстыру сыймайды.');
      const changes = list.filter(c => c && (c.from || c.to)).map(c => ({ from: c.from ? lesson(c.from) : null, to: c.to ? lesson(c.to) : null }));
      Object.keys(all).forEach(k => { if (k < day(db.now() - 366 * 864e5)) delete all[k]; }); // бір жылдан ескісі сақталмайды
      const updated = new Date(db.now()).toISOString();
      if (changes.length) all[date] = { show: !!d.show, updated, changes }; else delete all[date];
      db.put('subs', { rev: updated, updated, data: all });
      return { day: all[date] || null };
    }
    function draft(d) {
      auth(d); const r = db.get('draft'), p = db.get('published');
      return { v: 3, state: r ? r.data : null, rev: r ? r.rev : '', publishedRev: p ? p.rev : '', updated: p ? p.updated : '' };
    }
    // base — клиент көрген нұсқа, next — жаңа нұсқаның нөмірі. Жауабы жоғалған сұраныс қайталанса да қауіпсіз.
    function save(d) {
      auth(d);
      const r = db.get('draft'), rev = r ? r.rev : '', next = str(d.next, 40);
      if (!next) fail('Сұраныс қате.');
      if (rev === next) return { rev };
      if (rev !== str(d.base, 40)) fail('Кесте басқа құрылғыда өзгертілген. Бетті жаңартып, өзгерісті қайта енгізіңіз.');
      db.put('draft', { rev: next, updated: new Date(db.now()).toISOString(), data: clean(d.state) });
      return { rev: next };
    }
    function publish(d) {
      const rev = save(d).rev, s = db.get('draft').data, updated = new Date(db.now()).toISOString();
      // оқытушылардың бос емес күндері мен орналаспаған сабақтар көпшілікке шықпайды
      db.put('published', { rev, updated, data: { settings: s.settings, lessons: s.lessons.filter(l => l.day >= 0) } });
      return { rev, updated };
    }
    const actions = { published, login, draft, save, publish, subs, saveSub };
    return d => (d && Object.prototype.hasOwnProperty.call(actions, d.action) ? actions[d.action] : () => fail('Белгісіз әрекет.'))(d);
  }
  return { create, clean };
})();
if (typeof module !== 'undefined') module.exports = Core;
