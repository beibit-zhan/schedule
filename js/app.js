// Бағыттау: #help, #admin, #zamena/күні, #day/күні, #g/топ, #t/оқытушы, #r/кабинет
(function () {
  function route() {
    const h = location.hash, m = /^#([gtr])\/(.+)$/.exec(h), z = /^#zamena(?:\/(.+))?$/.exec(h), day = /^#day\/(.+)$/.exec(h);
    document.querySelectorAll('dialog').forEach(d => d.dispatchEvent(new Event('cancel', { cancelable: true })));
    document.getElementById('adm').hidden = h === '#admin'; window.scrollTo(0, 0);
    Subs.leave(); document.getElementById('hlp').hidden = false; document.getElementById('hlp').href = h === '#admin' || z ? '#help/admin' : '#help';
    if (z) { View.leave(); Admin.leave(); return Subs.open(z[1]); }
    if (h === '#admin') { View.leave(); return Admin.open(); }
    const help = /^#help(?:\/(admin))?$/.exec(h); document.getElementById('hlp').hidden = !!help;
    if (help) { View.leave(); Admin.leave(); return Help.open(help[1]); }
    Admin.leave(); let n = ''; try { n = m ? decodeURIComponent(m[2]) : ''; } catch (e) { }
    if (day && Sched.parseDate(day[1])) return View.open('d', day[1]);
    n ? View.open(m[1], n) : View.open();
  }
  document.getElementById('demo').hidden = !API.demo;
  window.addEventListener('hashchange', route); route();
})();
