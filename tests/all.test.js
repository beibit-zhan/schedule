const { test } = require('node:test'), A = require('assert'), fs = require('fs'), vm = require('vm'), crypto = require('crypto');
const S = require('../js/sched.js'), X = require('../js/xlsx.js'), C = require('../js/core.js'), sha = require('../js/sha256.js');
const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
const college = require('./college.js');

test('Excel: үлгі → оқу', async () => {
  const set = X.SET.map(r => r.slice()); set[1][8] = 'A-9-26'; set[1][9] = '1'; // латын A
  const r = await X.read(ab(X.template(X.SAMPLE, set)));
  A.deepEqual(r.errors, []); A.equal(r.loads.length, 4); A.equal(r.loads[2].n, 0.5); A.deepEqual(r.loads[3].groups, ['А-9-26', 'Ә-9-26']);
  A.deepEqual(r.off, { 'Ахметов А.': [4], 'Омаров Т.': [0, 2] }); A.deepEqual(r.shifts, { 'А-9-26': 1 });
  A.deepEqual(r.settings.days, [0, 1, 2, 3, 4]); A.deepEqual(r.settings.bells[3], { from: '13:40', to: '15:10', shifts: [1, 2] });
  const { state } = X.toState(r); A.equal(state.lessons.length, 6);
  state.lessons = S.generate(state, { ms: 200 }).lessons;
  const again = X.toState(r, state); A.equal(again.kept, 6); A.deepEqual(again.state.lessons.map(l => l.week), state.lessons.map(l => l.week)); A.deepEqual(again.state.lessons.map(l => l.day), state.lessons.map(l => l.day));
});
test('Excel: қосу бұрынғы топтарды сақтайды', async () => {
  const base = async rows => X.read(ab(X.template(rows)));
  const a = X.toState(await base([['Ли Е.', 'Физика', 'А-1', '2', '1', 'Жұма'], ['Ким О.', 'Тарих', 'А-1, А-2', '1', '', ''], ['Ким О.', 'Химия', 'А-2', '1', '', '']])).state;
  a.lessons = S.generate(a, { ms: 200 }).lessons; a.settings.weekA = '2026-12-21';
  const m = X.merge(await base([['ли е', 'Физика', 'Б-1', '1', '1', '']]), a); // жаңа топ
  A.deepEqual(m.added, ['Б-1']); A.deepEqual(m.updated, []); A.equal(m.state.lessons.length, 5);
  a.lessons.forEach(l => A.deepEqual(m.state.lessons.find(x => x.id === l.id), l)); A.equal(m.state.lessons[4].teacher, 'Ли Е.');
  A.equal(new Set(m.state.lessons.map(l => l.id)).size, 5); A.deepEqual(m.state.off, { 'Ли Е.': [4] }); A.deepEqual(m.state.settings, a.settings);
  const u = X.merge(await base([['Ли Е.', 'Физика', 'A-1', '2', '1', ''], ['Ким О.', 'Тарих', 'А-1, А-2', '1', '', '']]), a); // бар топ (латын A)
  A.deepEqual(u.updated, ['А-1', 'А-2']); const by = l => l.subject + l.groups + l.day + l.slot;
  A.deepEqual(u.state.lessons.map(by).sort(), a.lessons.map(by).sort()); // А-2 химиясы сақталды, қайталанбады
  const g = S.generate(m.state, { ms: 200, keep: true }).lessons; A.deepEqual(g.slice(0, 4), a.lessons); A.ok(g[4].day >= 0);
});
test('Excel: қателер жол нөмірімен', async () => {
  const r = await X.read(ab(X.template([['А', 'П', 'Т', '0,7', '', ''], ['А', '', 'Т', '1', '', ''], ['А', 'П', 'Т', '1', '', 'Бейбі']])));
  A.equal(r.errors.length, 3); A.match(r.errors[0], /2-жол.*Бүтін/); A.match(r.errors[1], /3-жол: пән/); A.match(r.errors[2], /4-жол.*Бейбі/);
  A.match((await X.read(ab(X.template()))).errors[0], /бос/);
  await A.rejects(X.read(new ArrayBuffer(50)), /xlsx/);
});
test('Генерация: колледж көлемі, қайшылықсыз', () => {
  const st = college(24, 1), r = S.generate(st, { ms: 4000 }); const out = Object.assign({}, st, { lessons: r.lessons });
  console.log('сабақ', st.lessons.length, 'орналаспаған', Object.keys(r.reasons).length, 'терезе', S.windows(out));
  A.equal(Object.keys(r.reasons).length, 0); A.deepEqual(S.conflicts(out), {});
  const seen = new Set(); r.lessons.forEach(l => { const k = l.subject + l.groups + l.day; A.ok(!seen.has(k), 'бір күнде екі рет ' + k); seen.add(k); });
  A.ok(S.windows(out) <= 5);
});
const mini = lessons => ({ settings: { days: [0, 1], bells: [{ shifts: [1] }, { shifts: [2] }] }, shifts: {}, off: {}, lessons: lessons.map((l, i) => Object.assign({ id: 'x' + i, subject: 'П' + i, room: '', day: -1, slot: -1 }, l)) });
test('Генерация: мүмкін емес жағдай себебімен', () => {
  const r = S.generate(mini(Array.from({ length: 6 }, (_, i) => ({ teacher: 'Т', groups: ['G' + i] }))), { ms: 300 });
  A.equal(Object.keys(r.reasons).length, 2); A.match(Object.values(r.reasons)[0], /6 сабақ.*4 жұп/);
  const s = mini([{ teacher: 'Т', groups: ['G'] }]); s.off = { 'Т': [0, 1] };
  A.match(S.generate(s, { ms: 100 }).reasons.x0, /уақыт жоқ/);
});
test('Генерация: keep орнын сақтайды; ауысым', () => {
  const s = mini([{ teacher: 'Т', groups: ['G'], day: 1, slot: 1 }, { teacher: 'Т', groups: ['H'] }, { teacher: 'Т', groups: ['H'] }]); s.shifts = { H: 1 };
  const r = S.generate(s, { ms: 200, keep: true }).lessons;
  A.deepEqual([r[0].day, r[0].slot], [1, 1]); A.ok(r[1].slot === 0 && r[2].slot === 0 && r[1].day !== r[2].day);
});
test('Алымы/бөлімі: генерация, екі сабақ бір жұпта', () => {
  const s = mini([0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ teacher: 'Т', groups: ['G'], week: 1 }))); // 2 күн × 2 жұп × 2 апта = 8
  const r = S.generate(s, { ms: 300 }); A.deepEqual(r.reasons, {}); A.deepEqual(S.conflicts(Object.assign({}, s, { lessons: r.lessons })), {});
  A.equal(new Set(r.lessons.map(l => [l.day, l.slot, l.week] + '')).size, 8); A.equal(new Set(r.lessons.map(l => [l.day, l.slot] + '')).size, 4);
  s.lessons.push(Object.assign({}, s.lessons[0], { id: 'z', subject: 'Z' })); A.match(Object.values(S.generate(s, { ms: 300 }).reasons)[0], /4,5 сабақ.*4 жұп/);
  const st = college(12, 1); st.lessons.forEach(l => { if (['Физика', 'Химия', 'Орыс тілі', 'Қазақ әдебиеті'].includes(l.subject)) l.week = 1; });
  const q = S.generate(st, { ms: 4000 }), out = Object.assign({}, st, { lessons: q.lessons }), k = {}; A.deepEqual(q.reasons, {}); A.deepEqual(S.conflicts(out), {});
  q.lessons.filter(l => l.week).forEach(l => { const c = l.groups + l.day + l.slot; k[c] = (k[c] || 0) + 1; }); const v = Object.values(k);
  console.log('терезе', S.windows(out), 'жұптасқан', v.filter(x => x === 2).length, 'жалғыз', v.filter(x => x === 1).length); A.ok(S.windows(out) <= 3);
});
test('Күніне ең көбі 4 сабақ', () => {
  const bells = Array.from({ length: 6 }, () => ({ shifts: [] })), max = ls => { const m = {}; ls.filter(S.placed).forEach(l => l.groups.forEach(g => [1, 2].forEach(w => { if (!l.week || l.week === w) { const k = g + l.day + w; m[k] = (m[k] || 0) + 1; } }))); return Math.max(...Object.values(m)); };
  // 2 топ, әрқайсысында 5 күнге дәл 20 сабақ, бір оқытушы 11 реттен
  const st = { settings: { days: [0, 1, 2, 3, 4], bells }, shifts: {}, off: {}, lessons: [] }, add = (g, t, n, week) => { for (let i = 0; i < n; i++) st.lessons.push({ id: 'l' + st.lessons.length, teacher: t, subject: t, groups: [g], room: t, day: -1, slot: -1, week }); };
  ['1', '2'].forEach(g => { add(g, 'M', 11, 0); add(g, 'P', 2, 0); add(g, 'G', 1, 1); add(g, 'N', 1, 1); 'ABCDEF'.split('').forEach(t => add(g, t, 1, 0)); });
  const r = S.generate(st, { ms: 2000 }), out = Object.assign({}, st, { lessons: r.lessons });
  A.deepEqual(r.reasons, {}); A.deepEqual(S.conflicts(out), {}); A.equal(max(r.lessons), 4); console.log('4 шегі: терезе', S.windows(out));
  const keep = S.generate(Object.assign({}, st, { lessons: r.lessons.map(l => l.groups[0] === '1' ? Object.assign({}, l, { day: -1, slot: -1 }) : l) }), { ms: 2000, keep: true });
  A.deepEqual(keep.reasons, {}); A.equal(max(keep.lessons), 4);
  add('1', 'Z', 1, 0); const over = S.generate(st, { ms: 300 }); A.equal(Object.keys(over.reasons).length, 1); A.match(Object.values(over.reasons)[0], /21 сабақ.*20 жұп.*күніне ең көбі 4/); A.equal(max(over.lessons), 4);
  const five = mini([0, 1, 2, 3, 4].map(s => ({ teacher: 'T' + s, groups: ['G'], day: 0, slot: s }))); five.settings.bells = bells;
  A.equal(Object.keys(S.conflicts(five)).length, 5); A.match(S.conflicts(five).x0[0], /4 сабақтан артық/);
  five.lessons[4].day = 1; A.deepEqual(S.conflicts(five), {}); A.equal(S.issues(five, five.lessons[4], 0, 4).length, 1); A.equal(S.issues(five, five.lessons[4], 0, 4, ['x0']).length, 0);
});
test('Ауыстыру: күн кестесі, негізгіге тимейді', () => {
  const L = (id, subject, teacher, g, slot, week) => ({ id, subject, teacher, groups: [g], room: '1', day: 0, slot, week: week || 0 });
  const st = { settings: { days: [0, 1], bells: [{ shifts: [] }, { shifts: [] }, { shifts: [] }], weekA: '2026-12-21' }, shifts: {}, off: {}, lessons: [L('1', 'Физика', 'Ли', 'A', 0), L('2', 'Химия', 'Ким', 'A', 1, 1), L('3', 'Тарих', 'Ән', 'A', 1, 2), L('4', 'Физика', 'Ли', 'B', 1)] }, was = JSON.stringify(st);
  let x = S.daySheet(st, '2026-12-28'); A.deepEqual(x.map(i => i.from.subject), ['Физика', 'Тарих', 'Физика']); A.deepEqual(S.changesOf(x), []); // бөлімі аптасы
  A.equal(S.daySheet(st, '2026-12-29').length, 0); A.equal(S.parseDate('2026-02-30'), null);
  x[0].to = Object.assign({}, x[0].to, { teacher: 'Ким' }); x[1].to = null; x.push({ id: 'z', from: null, to: L('z', 'Ән', 'Ән', 'B', 2) });
  const ch = S.changesOf(x).map(c => ({ from: c.from, to: c.to })); A.equal(ch.length, 3);
  st.lessons.forEach((l, i) => { l.id = 'new' + i; }); // қайта импортта нөмір ауысса да табылады
  const y = S.daySheet(st, '2026-12-28', JSON.parse(JSON.stringify(ch))); A.equal(y.length, 4); A.equal(y[0].to.teacher, 'Ким'); A.equal(y[1].to, null); A.equal(S.changesOf(y).length, 3);
  A.equal(JSON.stringify(st).replace(/new(\d)/g, (_, n) => +n + 1), was);
});
test('Бірнеше оқытушы мен кабинет, ортақ спортзал', () => {
  const L = (id, teacher, g, room, slot) => ({ id, subject: 'П' + id, teacher, groups: [g], room, day: 0, slot, week: 0 });
  const st = { settings: { days: [0, 1], bells: [{ shifts: [] }, { shifts: [] }, { shifts: [] }] }, shifts: {}, off: { 'Б': [1] }, lessons: [L('1', 'А, Б', 'X', 'Спортзал, 36', 0), L('2', 'Б, В', 'Y', '37', 0), L('3', 'Г', 'Z', 'Спортзал', 0), L('4', 'Д', 'W', '36', 0)] };
  A.deepEqual(S.names(st, 't'), ['А', 'Б', 'В', 'Г', 'Д']); A.deepEqual(S.names(st, 'r'), ['36', '37', 'Спортзал']); A.equal(S.of(st, 't', 'Б').length, 2);
  const c = S.conflicts(st); A.deepEqual(Object.keys(c).sort(), ['1', '2', '4']); A.ok(/^Б бұл уақытта/.test(c['2'][0])); A.ok(/^36 кабинетінде/.test(c['4'][0]));
  A.ok(S.issues(st, st.lessons[0], 1, 0).some(x => /^Б: сейсенбі/.test(x)));
  const r = S.generate(st, { ms: 300 }); A.deepEqual(S.conflicts(Object.assign({}, st, { lessons: r.lessons })), {}); A.ok(r.lessons.every(l => l.day === 0 || !/Б/.test(l.teacher)));
});
test('Оқытушы атын өзгерту және біріктіру', () => {
  const st = { off: { 'А': [1], 'Б': [3, 1] }, lessons: [{ id: '1', teacher: 'А, Б' }, { id: '2', teacher: 'Б' }, { id: '3', teacher: 'АБ' }] }, was = JSON.stringify(st);
  const r = S.rename(st, 'Б', 'В'); A.deepEqual(r.lessons.map(l => l.teacher), ['А, В', 'В', 'АБ']); A.deepEqual(r.off, { 'А': [1], 'В': [1, 3] });
  const m = S.rename(st, 'Б', 'А'); A.deepEqual(m.lessons.map(l => l.teacher), ['А', 'А', 'АБ']); A.deepEqual(m.off, { 'А': [1, 3] }); A.equal(JSON.stringify(st), was);
});
test('Ауыстыру: келмейтін оқытушының сабақтарын жабу', () => {
  const L = (id, teacher, subject, g, day, slot) => ({ id, teacher, subject, groups: [g], room: '', day, slot, week: 0 });
  const st = { settings: { days: [0, 1], bells: [{}, {}] }, off: { Ж: [0] }, lessons: [L('1', 'А', 'Физика', 'Т1', 0, 0), L('2', 'А', 'Физика', 'Т2', 0, 1), L('3', 'Б', 'Химия', 'Т1', 1, 0), L('4', 'В', 'Физика', 'Т9', 1, 0), L('5', 'В', 'Физика', 'Т9', 0, 1), L('6', 'Ж', 'Физика', 'Т1', 1, 1), L('7', 'А, Б', 'Сурет', 'Т3', 0, 1)] };
  const items = S.daySheet(st, '2026-12-28', []), r = S.cover(st, items, 'А'), by = g => r.find(x => x.item.to.groups[0] === g);
  A.equal(r.length, 3); A.deepEqual(by('Т1').list.map(f => [f.teacher, f.subject]), [['Б', 'Химия']]); // тек сол топтың сабағы, пәнімен; Ж бұл күні келмейді
  A.equal(by('Т1').pick, '0'); A.equal(by('Т2').pick, 'off'); A.equal(by('Т3').pick, 'solo');
  const l = items.find(x => x.from.groups[0] === 'Т1').to, all = S.offers(st, items, l, 0, true); A.deepEqual(all.map(f => [f.teacher, f.subject, f.group]), [['Б', 'Химия', true], ['В', 'Физика', false]]);
  items.filter(x => x.from.teacher === 'А, Б').forEach(x => { x.to = null; }); A.equal(S.cover(st, items, 'А')[0].pick, 'off'); // Б да келмейді
});
test('Аяқталған сабақ: алынады, орнына қайтады, жарияланбайды', () => {
  const L = (id, slot, week) => ({ id, teacher: 'А', subject: 'Физика', groups: ['Т1'], room: '1', day: 0, slot, week }), st = { settings: { days: [0], bells: [{ from: '1', to: '2', shifts: [] }, { from: '3', to: '4', shifts: [] }] }, shifts: {}, off: {}, reasons: {}, lessons: [L('1', 0, 0), L('2', 1, 2)] };
  const d = S.finish(st, ['1', '2'], true); A.deepEqual(d.lessons.map(l => l.day), [-1, -1]); A.equal(S.active(d).length, 0); A.deepEqual(st.lessons[0].day, 0);
  A.deepEqual(S.finish(d, ['1', '2'], true), d); A.deepEqual(S.finish(d, ['1', '2'], false), st);
  A.equal(S.isDone({ reasons: { x: 'уақыт жоқ' } }, { id: 'x', day: -1 }), false);
  const mem = {}, core = C.create({ get: k => mem[k], put: (k, v) => { mem[k] = v; }, secret: () => 's', password: () => 'password1', now: () => 1e12 }, sha), call = typeof core === 'function' ? core : core.handle, token = call({ action: 'login', password: 'password1' }).token;
  call({ action: 'publish', token, base: '', next: 'a', state: S.finish(st, ['1'], true) });
  A.deepEqual(call({ action: 'published' }).schedule.lessons.map(l => l.id), ['2']); A.deepEqual(S.finish(call({ action: 'draft', token }).state, ['1'], false).lessons[0].day, 0);
});
test('Екі тіл: әр мәтіннің орысшасы бар', () => {
  const I = require('../js/i18n.js'), fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '../js'), miss = []; let n = 0;
  fs.readdirSync(dir).filter(f => f !== 'i18n.js').forEach(f => {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of s.matchAll(/\btr`/g)) {
      let i = m.index + 3, key = '';
      while (s[i] !== '`') { if (s.startsWith('${', i)) { let d = 1; i += 2; while (d) { d += s[i] === '{' ? 1 : s[i] === '}' ? -1 : 0; i++; } key += '{}'; } else key += s[i++]; }
      n++; const t = I.RU[key]; if (!t || !Array.from(key.matchAll(/\{\}/g)).every((_, k) => t.includes(`{${k}}`))) miss.push(f + ': ' + key);
    }
  });
  A.deepEqual(miss, []); A.ok(n > 250);
  const ru = I.make('ru'), x = 3; A.equal(ru`${x}-жұпқа ауысты`, 'Перенесено на 3-ю пару'); A.equal(I.make('kk')`${x}-жұпқа ауысты`, '3-жұпқа ауысты');
  A.equal(I.msg('Құпиясөз қате.', 'ru'), 'Неверный пароль.'); A.equal(I.msg('А-9 тобы: аптасына 6 сабақ жазылған, ал уақыт 4 жұпқа ғана жетеді (күніне ең көбі 4)', 'ru'), 'Группа А-9: указано занятий в неделю 6, а времени хватает только на пар: 4 (в день не больше 4)');
});
test('Нұсқаулық: екі тілде бірдей құрылым, батырма атаулары сайттағыдай', () => {
  const I = require('../js/i18n.js'), box = { window: {} }; vm.runInNewContext(fs.readFileSync(__dirname + '/../js/help.js', 'utf8'), box); const T = box.window.Help.TEXT;
  const shape = l => JSON.stringify(['user', 'admin'].map(w => T[l][w].map(([, a]) => a.map(x => typeof x === 'string' ? 'p' : (x.ol ? 'ol' : 'ul') + (x.ol || x.ul).length)))); A.equal(shape('kk'), shape('ru'));
  const bold = l => Array.from(JSON.stringify(T[l]).matchAll(/\*\*(.+?)\*\*/g), m => m[1]).filter(x => !/:$/.test(x)), kk = bold('kk'), ru = bold('ru'); A.equal(kk.length, ru.length);
  const free = new Set(['PDF ретінде сақтау', 'Негізгі экранға қосу', '0,5', '+', 'Алымы', 'Бөлімі', 'қайшылық бар', 'Соңғы ашқаныңыз', 'Осы апта', 'Орналаспаған сабақтар', '«Сессия аяқталды»', '«Кесте басқа құрылғыда өзгертілген»', '«Сақталмады»']);
  const code = fs.readdirSync(__dirname + '/../js').filter(f => !/help|i18n/.test(f)).map(f => fs.readFileSync(__dirname + '/../js/' + f, 'utf8')).join('');
  kk.forEach((k, i) => { if (free.has(k)) return; A.ok(code.includes('tr`' + k + '`'), 'Мұндай батырма жоқ: ' + k); A.equal(ru[i], I.RU[k], k); });
});
test('Excel: орысша үлгі', async () => {
  const rows = [['Ли Е.', 'Физика', 'А-9-26', '2', '101', 'Пн и Пятница'], ['Ким О., Ли Е.', 'Химия', 'А-9-26', '0,5', '', '']], r = await X.read(X.template(rows, null, 'ru').buffer);
  A.deepEqual(r.errors, []); A.deepEqual(r.settings.days, [0, 1, 2, 3, 4]); A.equal(r.settings.bells.length, 6); A.deepEqual(r.off, { 'Ли Е.': [0, 4] }); A.equal(r.loads[1].teacher, 'Ким О., Ли Е.');
});
test('Апта кезегі', () => {
  const d = (y, m, x) => new Date(y, m - 1, x); A.equal(S.weekOf({}, d(2026, 9, 1)), 1); A.equal(S.weekOf({}, d(2026, 9, 7)), 2);
  const now = d(2026, 12, 27), a = { weekA: S.weekStart(now) }, b = { weekA: S.weekStart(now, 1) }; A.equal(a.weekA, '2026-12-21');
  A.equal(S.weekOf(a, now), 1); A.equal(S.weekOf(b, now), 2); A.equal(S.weekOf(a, d(2026, 12, 28)), 2); A.equal(S.weekOf(a, d(2027, 1, 4)), 1); A.equal(S.weekOf(a, d(2026, 12, 14)), 2);
});
test('Қайшылықтар', () => {
  const s = mini([{ teacher: 'Т', groups: ['G'], room: '1', day: 0, slot: 0 }, { teacher: 'Т', groups: ['H'], room: '1', day: 0, slot: 0 }]);
  A.equal(S.conflicts(s).x0.length, 2); A.equal(S.issues(s, s.lessons[0], 1, 0).length, 0); s.lessons[0].week = 1; A.ok(S.conflicts(s).x0); s.lessons[1].week = 2; A.deepEqual(S.conflicts(s), {}); s.lessons.forEach(l => delete l.week); A.equal(S.issues(s, s.lessons[0], 0, 0, ['x1']).length, 0);
});

function scenario(call) {
  A.equal(call({ action: 'published' }).schedule, null);
  A.throws(() => call({ action: 'login', password: 'қате' }), /Құпиясөз қате/); A.throws(() => call({ action: 'draft', token: '9e15.abc' }), /Сессия/); A.throws(() => call({ action: 'constructor' }), /Белгісіз/);
  const token = call({ action: 'login', password: 'password-1' }).token, state = college(24, 1);
  state.lessons[0].teacher = '=СУММА(1)'; state.lessons[0].room = '9-26'; state.off = { 'Құпия': [1] }; state.lessons[1].day = 0; state.lessons[1].slot = 2; state.lessons[1].subject = '😀'; state.lessons.forEach(l => { l.week = 0; }); state.lessons[1].week = 2; state.settings.weekA = '2026-12-21';
  A.equal(call({ action: 'save', token, base: '', next: 'a', state }).rev, 'a');
  A.equal(call({ action: 'save', token, base: '', next: 'a', state }).rev, 'a'); // қайталанған сұраныс
  A.throws(() => call({ action: 'save', token, base: '', next: 'b', state }), /басқа құрылғыда/);
  A.deepEqual(JSON.parse(JSON.stringify(call({ action: 'draft', token }).state.lessons)), state.lessons);
  A.equal(call({ action: 'published' }).schedule, null);
  call({ action: 'publish', token, base: 'a', next: 'b', state });
  const p = call({ action: 'published' }).schedule; A.equal(p.lessons.length, 1); A.equal(p.lessons[0].subject, '😀'); A.equal(p.lessons[0].week, 2); A.equal(p.settings.weekA, '2026-12-21'); A.ok(!JSON.stringify(p).includes('Құпия'));
  // ауыстыру
  A.throws(() => call({ action: 'subs' }), /Сессия/); A.throws(() => call({ action: 'saveSub', date: '2099-01-01', changes: [] }), /Сессия/); A.throws(() => call({ action: 'saveSub', token, date: 'x', changes: [] }), /Күні қате/);
  const main = JSON.stringify(call({ action: 'published' }).schedule), c = [{ from: state.lessons[1], to: Object.assign({}, state.lessons[1], { teacher: '=Ауысқан' }) }, { from: state.lessons[2], to: null }];
  call({ action: 'saveSub', token, date: '2099-01-05', show: false, changes: c }); A.equal(JSON.stringify(call({ action: 'published' }).subs), '{}');
  A.equal(call({ action: 'saveSub', token, date: '2099-01-05', show: true, changes: c }).day.changes.length, 2); call({ action: 'saveSub', token, date: '2020-01-05', show: true, changes: c });
  const q = call({ action: 'published' }); A.deepEqual(Object.keys(q.subs), ['2099-01-05']); A.equal(q.subs['2099-01-05'].changes[0].to.teacher, '=Ауысқан'); A.equal(q.subs['2099-01-05'].changes[1].to, null); A.equal(JSON.stringify(q.schedule), main);
  const s = call({ action: 'subs', token }); A.ok(s.schedule && s.off['Құпия']); call({ action: 'saveSub', token, date: '2099-01-05', changes: [] }); A.equal(call({ action: 'subs', token }).days['2099-01-05'], undefined);
}
test('Сервер (жад)', () => { const m = {}; scenario(C.create({ get: k => m[k] && JSON.parse(m[k]), put: (k, v) => { m[k] = JSON.stringify(v); }, now: () => Date.now(), password: () => 'password-1', secret: () => 's' }, sha)); });
test('Code.gs жалған Sheets-пен', () => {
  require('../tools/build.js'); const sheets = {}, props = {}; let locks = 0;
  const mk = () => { const d = {}; return { d, getMaxColumns: () => 26, getRange: (r, c, h = 1, w = 1) => { const R = { setNumberFormats: () => R, setValues(m) { m[0].forEach((v, j) => { A.ok(String(v).length <= 50000); A.ok(!/^[=+\-]/.test(v)); d[r + ',' + (c + j)] = v; }); A.equal(m[0].length, w); return R; }, getValue: () => d[r + ',' + c] ?? '', getValues: () => [Array.from({ length: w }, (_, j) => d[r + ',' + (c + j)] ?? '')] }; return R; } }; };
  const ctx = vm.createContext({ SpreadsheetApp: { getActive: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => sheets[n] = mk() }), flush() { } }, Logger: { log() { } }, LockService: { getScriptLock: () => ({ waitLock() { locks++; }, releaseLock() { locks--; } }) },
    Utilities: { getUuid: () => crypto.randomUUID(), sleep() { } }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k], setProperty: (k, v) => props[k] = v }) }, ContentService: { MimeType: {}, createTextOutput: s => ({ s, setMimeType() { return this; } }) } });
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), ctx); ctx.setup();
  A.ok(sheets['Баптау'].d['1,2'].length >= 8); sheets['Баптау'].d['1,2'] = 'password-1';
  scenario(d => { const r = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(d) } }).s); if (r.error) throw new Error(r.error); return r; }); A.equal(locks, 0);
});
