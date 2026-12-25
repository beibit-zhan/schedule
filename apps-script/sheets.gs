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
