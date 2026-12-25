/**
 * Сабақ кестесі — Google Sheets сервері. Әзірлеуші: Худабай Бейбітжан
 * Орнату: README.md. Бұл файлды tools/build.js жинайды, қолмен өзгертпеңіз.
 */
// Шағын SHA-256 (құпия сөзді ашық күйде сақтамау үшін)
var sha256 = (function () {
  function sha256(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    var mp = Math.pow, maxWord = mp(2, 32), result = '', words = [], i, j;
    var bitLen = ascii.length * 8;
    var hash = [], k = [], primeCounter = 0, isComposite = {};
    for (var c = 2; primeCounter < 64; c++) {
      if (!isComposite[c]) {
        for (i = 0; i < 313; i += c) isComposite[i] = c;
        hash[primeCounter] = (mp(c, .5) * maxWord) | 0;
        k[primeCounter++] = (mp(c, 1 / 3) * maxWord) | 0;
      }
    }
    hash = hash.slice(0, 8);
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii.length; i++) {
      j = ascii.charCodeAt(i);
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((bitLen / maxWord) | 0);
    words[words.length] = (bitLen);
    for (j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), oldHash = hash;
      hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2], a = hash[0], e = hash[4];
        var temp1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] +
          (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        var temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) {
      var b = (hash[i] >> (j * 8)) & 255;
      result += ((b < 16) ? 0 : '') + b.toString(16);
    }
    return result;
  }
  return function (str) { return sha256(unescape(encodeURIComponent(str))); };
})();
if (typeof module !== 'undefined') module.exports = sha256;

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

/** Google Sheets сақтау қабаты. «Деректер» парағын қолмен өзгертпеңіз. */
const CHUNKS = 20, CHUNK = 45000, KEYS = ['draft', 'published', 'subs'];

function doGet() { return json_({ ok: true, service: 'Сабақ кестесі' }); }

function doPost(e) {
  let lock = null;
  try {
    const d = JSON.parse(e.postData.contents);
    if (['save', 'publish', 'saveSub'].includes(d.action)) { lock = LockService.getScriptLock(); lock.waitLock(30000); }
    return json_(Core.create(db_(), sha256)(d));
  } catch (err) {
    return json_({ error: String(err.message || err) });
  } finally { if (lock) { SpreadsheetApp.flush(); lock.releaseLock(); } }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Бір рет қолмен іске қосыңыз: парақтар мен әкімші құпиясөзі жасалады */
function setup() { data_(); secret_(); Logger.log('Әкімші құпиясөзі: ' + password_()); }

function password_() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName('Баптау');
  if (!sh) {
    sh = ss.insertSheet('Баптау');
    sh.getRange(1, 1, 1, 2).setNumberFormats([['@', '@']]).setValues([['Әкімші құпиясөзі', Utilities.getUuid().slice(0, 13)]]);
  }
  return String(sh.getRange(1, 2).getValue()).trim();
}
function secret_() {
  const p = PropertiesService.getScriptProperties(); let s = p.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SECRET', s); }
  return s;
}
function data_() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName('Деректер');
  if (!sh) { sh = ss.insertSheet('Деректер'); sh.getRange(1, 1, 1, 3).setValues([['key', 'rev', 'updated']]); }
  return sh;
}
function db_() {
  const row = k => KEYS.indexOf(k) + 2, W = CHUNKS + 3;
  return {
    get(k) {
      const v = data_().getRange(row(k), 1, 1, W).getValues()[0].map(x => String(x).slice(1));
      return v[1] ? { rev: v[1], updated: v[2], data: JSON.parse(v.slice(3).join('')) } : null;
    },
    // Бәрі бір жолға бір рет жазылады. Әр ұяшық «x» әрпінен басталады: формулаға не датаға айналмайды
    put(k, o) {
      const j = JSON.stringify(o.data).replace(/[\ud800-\udfff]/g, c => '\\u' + c.charCodeAt(0).toString(16)), a = [k, o.rev, o.updated];
      if (j.length > CHUNK * CHUNKS) throw new Error('Кесте тым үлкен.');
      for (let i = 0; i < CHUNKS; i++) a.push(j.slice(i * CHUNK, (i + 1) * CHUNK));
      const sh = data_();
      if (sh.getMaxColumns() < W) sh.insertColumnsAfter(sh.getMaxColumns(), W - sh.getMaxColumns());
      sh.getRange(row(k), 1, 1, W).setValues([a.map(x => x === '' ? '' : 'x' + x)]);
    },
    now: () => Date.now(), password: password_, secret: secret_, slow: () => Utilities.sleep(1500)
  };
}
