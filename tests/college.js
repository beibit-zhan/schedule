// Ойдан алынған колледж: n топ, әрқайсысында аптасына 16 жұп
module.exports = function (n, seed) {
  const sub = [['Математика', 2], ['Информатика', 2], ['Қазақ тілі', 2], ['Қазақ әдебиеті', 1], ['Орыс тілі', 1], ['Ағылшын тілі', 2], ['Қазақстан тарихы', 2], ['Физика', 1], ['Химия', 1], ['Дене тәрбиесі', 2]];
  const bells = [['08:30', '10:00', [1]], ['10:10', '11:40', [1]], ['12:00', '13:30', [1]], ['13:40', '15:10', [1, 2]], ['15:20', '16:50', [2]], ['17:00', '18:30', [2]]].map(b => ({ from: b[0], to: b[1], shifts: b[2] }));
  const st = { settings: { days: [0, 1, 2, 3, 4], bells }, shifts: {}, off: {}, reasons: {}, lessons: [] };
  for (let g = 0; g < n; g++) {
    const name = 'Т-' + (g + 1) + '-26'; if (g % 2 === 0) st.shifts[name] = 1;
    sub.forEach(([s, k], i) => { const t = 'Оқытушы ' + (i + 1) + '.' + (Math.floor(g / (k === 1 ? 12 : 6)) + 1); if ((i * 7 + g) % 11 === 0) st.off[t] = [(i + seed) % 5]; for (let q = 0; q < k; q++) st.lessons.push({ id: 'l' + st.lessons.length, teacher: t, subject: s, groups: [name], room: String(100 + i * 10 + Math.floor(g / (k === 1 ? 12 : 6))), day: -1, slot: -1 }); });
  }
  return st;
};
