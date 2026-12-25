// Серверге сұраныс: Apps Script немесе демо режимде осы браузердің өзі
(function () {
  const URL_ = window.APP_CONFIG.API_URL, KEY = 'sch_token', DB = 'sch_demo_';
  const mem = {};
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }, del: k => { try { localStorage.removeItem(k); } catch (e) { } delete mem[k]; } };
  function demo(d) {
    const db = { get: k => JSON.parse(store.get(DB + k)), put: (k, v) => store.set(DB + k, JSON.stringify(v)), now: () => Date.now(), password: () => 'demo-2026', secret: () => 'demo' };
    return JSON.parse(JSON.stringify(Core.create(db, sha256)(d)));
  }
  async function send(d) {
    if (!URL_) return demo(d);
    let res, j;
    try { res = await fetch(URL_, { method: 'POST', body: JSON.stringify(d) }); }
    catch (e) { throw Object.assign(new Error('Интернет байланысы жоқ. Қайталап көріңіз.'), { network: true }); }
    try { j = await res.json(); } catch (e) { throw Object.assign(new Error('Сервер жауап бермеді. Қайталап көріңіз.'), { network: true }); }
    if (j.error) throw new Error(j.error);
    return j;
  }
  window.API = {
    demo: !URL_, store,
    get token() { return store.get(KEY); },
    logout() { store.del(KEY); },
    async login(password) { store.set(KEY, (await send({ action: 'login', password })).token); },
    published: () => send({ action: 'published' }),
    async call(action, data) {
      try { return await send(Object.assign({ action, token: store.get(KEY) }, data)); }
      catch (e) { if (/^Сессия аяқталды/.test(e.message)) { store.del(KEY); e.session = true; } throw e; }
    }
  };
})();
