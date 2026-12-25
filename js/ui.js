// Ортақ көмекші функциялар
(function () {
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let toastT;
  function toast(msg, bad) {
    const t = document.getElementById('toast'); t.textContent = I18n.msg(msg); t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastT); toastT = setTimeout(() => t.className = '', bad ? 6000 : 3000);
  }
  async function busy(btn, fn, label) {
    if (btn && btn.disabled) return;
    const old = btn && btn.textContent;
    if (btn) { btn.disabled = true; if (label) btn.textContent = label; }
    try { return await fn(); } catch (e) { console.warn(e); toast(e.message, true); }
    finally { if (btn) { btn.disabled = false; if (label) btn.textContent = old; } }
  }
  // Диалог: { v: батырма мәні, f: форма }, Esc немесе «Болдырмау» → null
  function dialog(html, buttons, onOpen) {
    return new Promise(res => {
      const d = document.createElement('dialog');
      d.innerHTML = `<form method="dialog">${html}<div class="btns">${buttons.map(b => `<button type="${b.v === null || b.skip ? 'button' : 'submit'}" class="btn ${b.c || ''}" data-v="${esc(b.v)}" ${b.v === null ? 'data-x' : b.skip ? 'data-skip' : ''}>${esc(b.t)}</button>`).join('')}</div></form>`;
      document.body.appendChild(d);
      const form = d.querySelector('form'), close = v => { const f = Object.fromEntries(new FormData(form)); d.close(); d.remove(); res(v === null ? null : { v, f }); };
      d.addEventListener('cancel', e => { e.preventDefault(); close(null); });
      d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => close(null));
      d.querySelectorAll('[data-skip]').forEach(b => b.onclick = () => close(b.dataset.v));
      form.addEventListener('submit', e => { e.preventDefault(); close(e.submitter ? e.submitter.dataset.v : 'ok'); });
      d.showModal(); onOpen && onOpen(d);
    });
  }
  const confirm = (title, body, ok) => dialog(`<h2>${esc(title)}</h2><p>${esc(body)}</p>`, [{ t: tr`Болдырмау`, v: null, c: 'ghost' }, { t: ok, v: 'ok' }]).then(Boolean);
  const date = s => { const d = new Date(s); return s && !isNaN(d) ? d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
  function download(data, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  window.UI = { root: () => document.getElementById('app'), esc, toast, busy, dialog, confirm, date, download };
})();
