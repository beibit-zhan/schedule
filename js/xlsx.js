// Сабақтардың Excel үлгісі (.xlsx) және толтырылған файлды оқу. Сыртқы кітапхана қолданылмайды.
var Xlsx = (function () {
  const G = typeof globalThis === 'undefined' ? this : globalThis, tr = (G && G.tr) || ((s, ...v) => s.reduce((a, x, i) => a + v[i - 1] + x));
  const DAYS = ['Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі', 'Жексенбі'];
  const HEAD = ['Оқытушы', 'Пән', 'Топ', 'Аптасына неше рет', 'Кабинет', 'Бос емес күндері'];
  const SAMPLE = [
    ['Ахметов А.', 'Информатика', 'А-9-26', '2', '305', 'Жұма'],
    ['Серікова Г.', 'Қазақ тілі', 'А-9-26', '1', '210', ''],
    ['Серікова Г.', 'Абайтану', 'А-9-26', '0,5', '210', ''],
    ['Омаров Т.', 'Дене тәрбиесі', 'А-9-26, Ә-9-26', '2', 'Спортзал', 'Дс, Ср']
  ];
  const SET = [
    ['Жұп', 'Басталуы', 'Аяқталуы', 'Ауысымы', '', 'Күн', 'Оқу күні', '', 'Топ', 'Топ ауысымы'],
    ['1', '08:30', '10:00', '1', '', DAYS[0], 'иә'],
    ['2', '10:10', '11:40', '1', '', DAYS[1], 'иә'],
    ['3', '12:00', '13:30', '1', '', DAYS[2], 'иә'],
    ['4', '13:40', '15:10', '1, 2', '', DAYS[3], 'иә'],
    ['5', '15:20', '16:50', '2', '', DAYS[4], 'иә'],
    ['6', '17:00', '18:30', '2', '', DAYS[5], 'жоқ']
  ];
  const HELP = [
    ['Толтыру нұсқаулығы'],
    ['1. «Сабақтар» парағын толтырыңыз. Бір жол — бір оқытушының бір топтағы бір пәні.'],
    ['2. Аптасына неше рет: 1, 2 немесе одан көп. 2 болса, сабақ әртүрлі екі күнге қойылады.'],
    ['    Екі аптада 1 рет болса (алымы/бөлімі, числитель/знаменатель): 0,5. Аптасына 1 рет, оған қоса екі аптада 1 рет болса: 1,5.'],
    ['    Бір сабақты бірнеше оқытушы берсе (подгруппалар), үтірмен жазыңыз. Мысалы: Ахметов А., Серікова Г.'],
    ['3. Топ: бірнеше топ бірге оқыса, үтірмен жазыңыз. Мысалы: А-9-26, Ә-9-26.'],
    ['4. Кабинет: бос қалдыруға болады. Онда кабинеттің бос-бос еместігі тексерілмейді.'],
    ['5. Бос емес күндері: оқытушы келмейтін күндер. Мысалы: Жұма немесе Дс, Ср. Бір жолға жазса жеткілікті.'],
    ['6. «Баптау» парағы: қоңырау уақыты, оқу күндері (иә немесе жоқ) және топтардың ауысымы.'],
    ['7. Топ ауысымы: 1 немесе 2. Топ жазылмаса, сабағы кез келген жұпқа қойылады.'],
    ['8. Бір топқа күніне 4 сабақтан артық қойылмайды.'],
    ['9. Файлды .xlsx түрінде сақтап, сайттың әкімші бетінде импорттаңыз.'],
    [], ['Мысал (бұл парақ сайтқа жүктелмейді):'], HEAD
  ].concat(SAMPLE);
  // Орысша үлгі: бағандардың реті қазақшамен бірдей, оқығанда екеуі де танылады
  const RU_DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
  const RU_HEAD = ['Преподаватель', 'Предмет', 'Группа', 'Раз в неделю', 'Кабинет', 'Занятые дни'];
  const RU_SET = [['Пара', 'Начало', 'Конец', 'Смена', '', 'День', 'Учебный день', '', 'Группа', 'Смена группы']].concat(SET.slice(1).map((r, i) => r.map((x, k) => k === 5 ? RU_DAYS[i] : k === 6 ? (x === 'иә' ? 'да' : 'нет') : x)));
  const RU_SAMPLE = [
    ['Ахметов А.', 'Информатика', 'А-9-26', '2', '305', 'Пятница'],
    ['Серікова Г.', 'Казахский язык', 'А-9-26', '1', '210', ''],
    ['Серікова Г.', 'Абаеведение', 'А-9-26', '0,5', '210', ''],
    ['Омаров Т.', 'Физическая культура', 'А-9-26, Б-9-26', '2', 'Спортзал', 'Пн, Ср']
  ];
  const RU_HELP = [
    ['Инструкция по заполнению'],
    ['1. Заполните лист «Занятия». Одна строка — один предмет одного преподавателя в одной группе.'],
    ['2. Раз в неделю: 1, 2 или больше. Если 2, занятия ставятся в разные дни.'],
    ['    Если занятие раз в две недели (числитель/знаменатель): 0,5. Если раз в неделю и ещё раз в две недели: 1,5.'],
    ['    Если занятие ведут несколько преподавателей (подгруппы), пишите через запятую. Например: Ахметов А., Серікова Г.'],
    ['3. Группа: если несколько групп занимаются вместе, пишите через запятую. Например: А-9-26, Б-9-26.'],
    ['4. Кабинет: можно оставить пустым. Тогда занятость кабинета не проверяется.'],
    ['5. Занятые дни: дни, когда преподавателя не бывает. Например: Пятница или Пн, Ср. Достаточно указать в одной строке.'],
    ['6. Лист «Настройки»: время звонков, учебные дни (да или нет) и смены групп.'],
    ['7. Смена группы: 1 или 2. Если группа не указана, её занятия ставятся на любую пару.'],
    ['8. У одной группы не бывает больше 4 занятий в день.'],
    ['9. Сохраните файл в формате .xlsx и импортируйте на странице администратора.'],
    [], ['Пример (этот лист на сайт не загружается):'], RU_HEAD
  ].concat(RU_SAMPLE);

  // ---------- ZIP ----------
  const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), out = [], dir = []; let pos = 0;
    Object.keys(files).forEach(name => {
      const n = enc.encode(name), d = enc.encode(files[name]);
      const h = new DataView(new ArrayBuffer(26)); // екі тақырыпқа ортақ бөлік
      h.setUint16(0, 20, true); h.setUint16(2, 0x0800, true); h.setUint16(8, 0x21, true);
      h.setUint32(10, crc(d), true); h.setUint32(14, d.length, true); h.setUint32(18, d.length, true); h.setUint16(22, n.length, true);
      const com = new Uint8Array(h.buffer), at = new Uint8Array(4); new DataView(at.buffer).setUint32(0, pos, true);
      out.push(new Uint8Array([0x50, 0x4B, 3, 4]), com, n, d);
      dir.push(new Uint8Array([0x50, 0x4B, 1, 2, 20, 0]), com, new Uint8Array(10), at, n);
      pos += 30 + n.length + d.length;
    });
    const size = dir.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22)), cnt = Object.keys(files).length;
    e.setUint32(0, 0x06054B50, true); e.setUint16(8, cnt, true); e.setUint16(10, cnt, true); e.setUint32(12, size, true); e.setUint32(16, pos, true);
    const all = out.concat(dir, new Uint8Array(e.buffer)), res = new Uint8Array(pos + size + 22); let o = 0;
    all.forEach(x => { res.set(x, o); o += x.length; });
    return res;
  }
  // → name => Promise<мәтін | null>
  function unzip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), dec = new TextDecoder(); let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054B50) e--;
    if (e < 0) throw new Error(tr`Бұл .xlsx файл емес. Excel-де «Басқаша сақтау → Excel Workbook (.xlsx)» таңдаңыз.`);
    const map = {}; let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const n = v.getUint16(p + 28, true);
      map[dec.decode(u.subarray(p + 46, p + 46 + n))] = { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
      p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => {
      const f = map[name]; if (!f) return null;
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), d = u.subarray(s, s + f.size);
      const t = f.method ? await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : dec.decode(d);
      return t.replace(/<(\/?)[A-Za-z]\w*:/g, '<$1'); // «x:row» → «row»
    };
  }
  // ---------- жазу ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const row = (r, i, st) => `<row r="${i + 1}">${r.map((c, k) => c === '' ? '' : `<c r="${String.fromCharCode(65 + k)}${i + 1}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`).join('')}</row>`;
  // Бағандар мәтін пішімінде: әйтпесе Excel «1, 2» немесе «9-26» мәнін санға, датаға айналдырады
  const cols = w => `<cols>${w.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${x}" style="1" customWidth="1"/>`).join('')}</cols>`;
  // list: [{ name, widths, rows, head: тақырып жолының нөмірі, freeze }]
  function book(list) {
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pk = 'http://schemas.openxmlformats.org/package/2006/', ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const files = {
      '[Content_Types].xml': `${XML}<Types xmlns="${pk}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}sheet.main+xml"/>${list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${ct}worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${ct}styles+xml"/></Types>`,
      '_rels/.rels': `${XML}<Relationships xmlns="${pk}relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `${XML}<workbook ${NS} xmlns:r="${rel}"><sheets>${list.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${pk}relationships">${list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${list.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml': `${XML}<styleSheet ${NS}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17443B"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`
    };
    list.forEach((s, i) => {
      const view = s.freeze ? `<sheetViews><sheetView ${i ? '' : 'tabSelected="1" '}workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '';
      files[`xl/worksheets/sheet${i + 1}.xml`] = `${XML}<worksheet ${NS}>${view}${cols(s.widths)}<sheetData>${s.rows.map((r, k) => row(r, k, k === s.head ? 2 : 1)).join('')}</sheetData></worksheet>`;
    });
    return zip(files);
  }
  const template = (rows, set, lang) => { const ru = (lang || (G && G.LANG)) === 'ru', head = ru ? RU_HEAD : HEAD, help = ru ? RU_HELP : HELP; return book([
    { name: ru ? 'Занятия' : 'Сабақтар', widths: [28, 34, 18, 20, 14, 22], rows: [head].concat(rows || []), head: 0, freeze: true },
    { name: ru ? 'Настройки' : 'Баптау', widths: [8, 12, 12, 11, 4, 14, 13, 4, 14, 14], rows: set || (ru ? RU_SET : SET), head: 0, freeze: true },
    { name: ru ? 'Инструкция' : 'Нұсқаулық', widths: [28, 34, 18, 20, 14, 22], rows: help, head: help.indexOf(head) }
  ]); };

  // ---------- оқу ----------
  const plain = s => s.replace(/&#x([\da-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&(lt|gt|quot|apos|amp);/g, (_, k) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[k])).replace(/_x000D_/g, '').replace(/\r\n?/g, '\n');
  const attr = (s, n) => { const m = new RegExp('(?:^|[\\s:])' + n + '\\s*=\\s*"([^"]*)"').exec(s); return m ? plain(m[1]) : ''; };
  const texts = s => plain((s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]*>/g, '')).join(''));
  // → парақтар тізімі, әр парақ: [{ n: жол нөмірі, cells: { A: мәтін } , dates: ['C'] }]
  async function sheets(buf) {
    const get = unzip(buf), book = await get('xl/workbook.xml');
    if (!book) throw new Error(tr`Файл Excel кітабы емес. .xlsx түрінде сақтап, қайта көріңіз.`);
    const rels = {}; ((await get('xl/_rels/workbook.xml.rels')) || '').replace(/<Relationship\s([^>]*)>/g, (_, a) => { const t = attr(a, 'Target'); rels[attr(a, 'Id')] = t[0] === '/' ? t.slice(1) : 'xl/' + t; });
    const shared = (((await get('xl/sharedStrings.xml')) || '').match(/<si>[\s\S]*?<\/si>|<si\/>/g) || []).map(texts);
    const xfs = /<cellXfs[\s\S]*?<\/cellXfs>/.exec((await get('xl/styles.xml')) || ''), fmt = xfs ? (xfs[0].match(/<xf\s[^>]*>/g) || []).map(x => +attr(x, 'numFmtId')) : [];
    const res = [];
    for (const s of book.match(/<sheet\s[^>]*>/g) || []) {
      const xml = await get(rels[attr(s, 'id')]); if (!xml) continue;
      let n = 0;
      res.push([...xml.matchAll(/<row(\s[^>]*)?>([\s\S]*?)<\/row>/g)].map(m => {
        n = +attr(m[1] || '', 'r') || n + 1; const r = { n, cells: {}, dates: [] }; let k = 0;
        for (const c of m[2].matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const a = c[1] || '', col = attr(a, 'r').replace(/\d+/g, '') || String.fromCharCode(65 + k), t = attr(a, 't'), body = c[2] || ''; k = col.charCodeAt(col.length - 1) - 64;
          const vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body), v = vm ? plain(vm[1]) : '', f = fmt[+attr(a, 's')] || 0;
          let out = t === 's' ? shared[+v] || '' : t === 'inlineStr' ? texts(body) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v;
          if (v !== '' && (!t || t === 'n')) {
            if ((f >= 14 && f <= 22) || (f >= 45 && f <= 47)) r.dates.push(col);
            out = f === 9 || f === 10 ? +(v * 100).toPrecision(12) + '%' : String(+(+v).toPrecision(15));
          }
          r.cells[col] = out.trim();
        }
        return r;
      }));
    }
    return res;
  }

  // ---------- үлгіні түсіну ----------
  const low = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const LAT = 'abcehkmoptxyi', CYR = 'авсенкмортхуі';
  // «A-9-26», «А 9-26», «а9–26» → бір кілт
  const loose = g => low(g).replace(/[^\p{L}\d]/gu, '').replace(/[a-z]/g, c => { const i = LAT.indexOf(c); return i < 0 ? c : CYR[i]; });
  // бірінші кездескен жазылуы қалады
  const canon = keyOf => { const m = new Map(); return v => { v = v.replace(/\s+/g, ' ').trim(); const k = keyOf(v) || v; if (!m.has(k)) m.set(k, v); return m.get(k); }; };
  const SHORT = { дс: 0, дб: 0, дүй: 0, сс: 1, сб: 5, сей: 1, ср: 2, сәр: 2, бс: 3, бей: 3, жм: 4, жұ: 4, жұм: 4, сн: 5, сен: 5, жс: 6, жк: 6, жек: 6, пн: 0, вт: 1, чт: 3, пт: 4, вс: 6 };
  const dayIndex = s => { const k = low(s).replace(/\./g, ''), i = Math.max(...[DAYS, RU_DAYS].map(a => a.findIndex(d => low(d) === k))); return i >= 0 ? i : k in SHORT ? SHORT[k] : -1; };
  function clock(v) {
    if (/^\d*[.,]\d+$/.test(v) && +v.replace(',', '.') < 1) { const m = Math.round(+v.replace(',', '.') * 1440); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
    const m = /^(\d{1,2})[:.\-](\d{2})(?::\d{2})?$/.exec(v.trim());
    return m && +m[1] < 24 && +m[2] < 60 ? m[1].padStart(2, '0') + ':' + m[2] : '';
  }
  // Орысша тақырып → қазақша кілт
  const ALIAS = {}; RU_HEAD.forEach((x, i) => { ALIAS[low(x)] = low(HEAD[i]); }); RU_SET[0].forEach((x, i) => { if (x) ALIAS[low(x)] = low(SET[0][i]); });
  const title = x => ALIAS[low(x)] || low(x);
  function table(all, need) {
    for (const s of all) {
      const i = s.findIndex(r => { const v = Object.values(r.cells).map(title); return need.every(n => v.includes(low(n))); });
      if (i >= 0) { const col = {}; Object.keys(s[i].cells).forEach(c => { const k = title(s[i].cells[c]); if (!(k in col)) col[k] = c; }); return { rows: s.slice(i + 1), at: (r, n) => (r.cells[col[low(n)]] || '').trim(), isDate: (r, n) => r.dates.includes(col[low(n)]) }; }
    }
    return null;
  }
  // → { settings, shifts, off, loads: [{ teacher, subject, groups, n, room }], errors }
  async function read(buf) {
    const all = await sheets(buf), t = table(all, HEAD.slice(0, 4)), b = table(all, ['Жұп', 'Басталуы', 'Аяқталуы']);
    if (!t) throw new Error(tr`«Оқытушы», «Пән», «Топ», «Аптасына неше рет» бағандары табылмады. Сайттан жүктелген үлгіні толтырыңыз.`);
    const errors = [], off = {}, shifts = {}, loads = [], bells = [], days = [];
    const G = canon(loose), T = canon(low), R = canon(low), P = canon(low);
    t.rows.forEach(r => {
      const at = n => t.at(r, n), err = m => errors.push(tr`«Сабақтар», ${r.n}-жол: ${m}`);
      const [teacher, subject, group, n, room, busy] = HEAD.map(at);
      if (!teacher && !subject && !group && !n) return;
      const miss = [[teacher, tr`оқытушы`], [subject, tr`пән`], [group, tr`топ`], [n, tr`аптасына неше рет екені`]].filter(x => !x[0]).map(x => x[1]);
      if (miss.length) return err(tr`${miss.join(', ')} жазылмаған`);
      if (t.isDate(r, 'Топ')) return err(tr`топ атауын Excel датаға айналдырған. Ұяшық пішімін «Мәтін» қылып, қайта жазыңыз`);
      const k = n === '1/2' ? 0.5 : Number(n.replace(',', '.'));
      if (!Number.isInteger(k * 2) || k < 0.5 || k > 20) return err(tr`аптасына «${n}» рет деп жазылған. Бүтін сан (1, 2) немесе екі аптада 1 рет үшін 0,5 жазыңыз`);
      const bad = [], list = busy.split(/[,;/]+|\s+(?:және|и)\s+|\s+/).filter(Boolean).map(x => { const i = dayIndex(x); if (i < 0) bad.push(x); return i; });
      if (bad.length) return err(tr`бос емес күні «${bad.join(', ')}» түсініксіз. Мысалы: Дүйсенбі немесе Дс`);
      const who = Array.from(new Set(teacher.split(',').map(x => x.trim()).filter(Boolean).map(T))), name = who.join(', '), groups = Array.from(new Set(group.split(/[,;]+/).map(x => x.trim()).filter(Boolean).map(G)));
      if (!groups.length) return err(tr`топ жазылмаған`);
      if (list.length) who.forEach(w => { off[w] = Array.from(new Set((off[w] || []).concat(list))).sort(); });
      loads.push({ teacher: name, subject: P(subject), groups, n: k, room: room ? R(room) : '' });
    });
    if (b) {
      const known = new Set(loads.flatMap(l => l.groups));
      b.rows.forEach(r => {
        const at = n => b.at(r, n), err = m => errors.push(tr`«Баптау», ${r.n}-жол: ${m}`);
        if (at('Жұп') || at('Басталуы') || at('Аяқталуы')) {
          const from = clock(at('Басталуы')), to = clock(at('Аяқталуы')), sh = at('Ауысымы').split(/[^\d]+/).filter(Boolean).map(Number);
          if (!from || !to || from >= to) err(tr`қоңырау уақыты қате. Мысалы: 08:30 және 10:00`);
          else if (bells.length && from < bells[bells.length - 1].to) err(tr`бұл жұп алдыңғысы аяқталмай басталады`);
          else if (sh.some(x => x < 1 || x > 3)) err(tr`жұптың ауысымы 1 немесе 2 болуы керек`);
          else bells.push({ from, to, shifts: sh });
        }
        if (at('Күн')) {
          const d = dayIndex(at('Күн')), v = low(at('Оқу күні'));
          if (d < 0) err(tr`«${at('Күн')}» деген күн жоқ`);
          else if (['иә', 'иа', 'ия', 'да', '1', '+'].includes(v)) { if (!days.includes(d)) days.push(d); }
          else if (!['жоқ', 'нет', '0', '-', ''].includes(v)) err(tr`оқу күніне «иә» немесе «жоқ» деп жазыңыз`);
        }
        if (at('Топ')) {
          const g = G(at('Топ')), v = at('Топ ауысымы');
          if (!known.has(g)) err(tr`${g} тобы «Сабақтар» парағында жоқ`);
          else if (v && !/^[123]$/.test(v)) err(tr`топтың ауысымы 1 немесе 2 болуы керек`);
          else if (v && !bells.some(x => !x.shifts.length || x.shifts.includes(+v)) && !b.rows.some(q => b.at(q, 'Ауысымы').includes(v))) err(tr`${v}-ауысымға бірде-бір жұп берілмеген`);
          else if (v) shifts[g] = +v;
        }
      });
      if (!bells.length) errors.push(tr`«Баптау» парағында қоңырау уақыты жоқ`);
      if (!days.length) errors.push(tr`«Баптау» парағында бірде-бір оқу күні белгіленбеген`);
    } else errors.push(tr`«Баптау» парағы табылмады. Сайттан жүктелген үлгіні толтырыңыз`);
    if (!loads.length && !errors.length) errors.push(tr`«Сабақтар» парағы бос`);
    return { settings: { days: days.sort(), bells }, shifts, off, loads, errors };
  }
  // Импорттан кесте күйін жасайды. Бұрын орналасқан дәл сондай сабақтар орнын сақтайды.
  function toState(imp, old) {
    const sig = l => JSON.stringify([l.teacher, l.subject, l.groups, l.week ? 1 : 0].map(x => loose(String(x)))), prev = {};
    ((old && old.lessons) || []).forEach(l => { if (l.day >= 0 && imp.settings.days.includes(l.day) && l.slot < imp.settings.bells.length) (prev[sig(l)] = prev[sig(l)] || []).push(l); });
    const lessons = []; let kept = 0;
    imp.loads.forEach(l => {
      for (let i = 0; i < l.n; i++) { // 1,5 → бір әр апталық және бір екі апталық сабақ
        const week = l.n - i < 1 ? 1 : 0, o = (prev[sig(Object.assign({}, l, { week }))] || []).shift(); if (o) kept++;
        lessons.push({ id: 'l' + (lessons.length + 1), teacher: l.teacher, subject: l.subject, groups: l.groups, room: l.room, day: o ? o.day : -1, slot: o ? o.slot : -1, week: o ? o.week || 0 : week });
      }
    });
    return { state: { settings: Object.assign({ weekA: (old && old.settings.weekA) || '' }, imp.settings), shifts: imp.shifts, off: imp.off, reasons: {}, lessons }, kept };
  }
  // Файлды бұрынғы кестеге қосады. Файлдағы топтардың сабағы жаңарады, қалған топтар орнында қалады.
  // Қоңырау уақыты мен оқу күндері бұрынғысынша. → { state, added, updated: топ атаулары }
  function merge(imp, old) {
    const seed = list => { const c = canon(loose); list.forEach(x => x && c(x)); return c; }, L = old.lessons;
    const G = seed(L.flatMap(l => l.groups)), T = seed(L.flatMap(l => l.teacher.split(',').map(x => x.trim()))), P = seed(L.map(l => l.subject)), R = seed(L.map(l => l.room)), before = new Set(L.flatMap(l => l.groups));
    const loads = imp.loads.map(l => Object.assign({}, l, { teacher: l.teacher.split(',').map(x => T(x.trim())).join(', '), subject: P(l.subject), groups: Array.from(new Set(l.groups.map(G))), room: l.room ? R(l.room) : '' }));
    const keys = (o, f) => { const r = {}; Object.keys(o).forEach(k => { r[f(k)] = o[k]; }); return r; };
    const fresh = toState({ settings: old.settings, shifts: {}, off: {}, loads }, old).state.lessons;
    // Топ файлда жеке жолмен берілсе, толық жаңарады. Тек ортақ сабақта (А, Ә) аталған топтың өз сабақтары сақталады.
    const own = new Set(loads.filter(l => l.groups.length === 1).map(l => l.groups[0])), sig = l => loose([l.teacher, l.subject].concat(l.groups).join('|')), inFile = new Set(loads.map(sig));
    const rest = L.filter(l => !inFile.has(sig(l)) && !l.groups.every(g => own.has(g))), used = new Set(rest.map(l => l.id)); let n = 0;
    fresh.forEach(l => { do l.id = 'l' + (++n); while (used.has(l.id)); });
    const reasons = {}; rest.forEach(l => { if (old.reasons && old.reasons[l.id]) reasons[l.id] = old.reasons[l.id]; });
    const names = Array.from(new Set(loads.flatMap(l => l.groups)));
    return { state: { settings: old.settings, shifts: Object.assign({}, old.shifts, keys(imp.shifts, G)), off: Object.assign({}, old.off, keys(imp.off, T)), reasons, lessons: rest.concat(fresh) }, added: names.filter(g => !before.has(g)), updated: names.filter(g => before.has(g)) };
  }
  return { merge, HEAD, SET, SAMPLE, template, book, read, toState, loose };
})();
if (typeof module !== 'undefined') module.exports = Xlsx;
