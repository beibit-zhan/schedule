// Бағыттау: #admin, #g/топ, #t/оқытушы, #r/кабинет
(function () {
  function route() {
    const h = location.hash, m = /^#([gtr])\/(.+)$/.exec(h);
    document.querySelectorAll('dialog').forEach(d => d.dispatchEvent(new Event('cancel', { cancelable: true })));
    document.getElementById('adm').hidden = h === '#admin'; window.scrollTo(0, 0);
    if (h === '#admin') { View.leave(); return Admin.open(); }
    Admin.leave(); let n = ''; try { n = m ? decodeURIComponent(m[2]) : ''; } catch (e) { }
    n ? View.open(m[1], n) : View.open();
  }
  document.getElementById('demo').hidden = !API.demo;
  window.addEventListener('hashchange', route); route();
})();
