// node tools/build.js → apps-script/Code.gs
const fs = require('fs'), path = require('path'), r = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const head = `/**
 * Сабақ кестесі — Google Sheets сервері. Әзірлеуші: Худабай Бейбітжан
 * Орнату: README.md. Бұл файлды tools/build.js жинайды, қолмен өзгертпеңіз.
 */
`;
fs.writeFileSync(path.join(__dirname, '../apps-script/Code.gs'), head + r('js/sha256.js') + '\n' + r('js/core.js') + '\n' + r('apps-script/sheets.gs'));
