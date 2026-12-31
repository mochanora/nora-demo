/* Nora AI online demo: stands in for the server. Everything a visitor does
   stays in this browser tab (sessionStorage) and is never sent anywhere. */
(function () {
  const ROOT = new URL('../../', document.currentScript.src), KEY = 'nora-demo';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let mem = {};
  const state = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return mem; } };
  const save = s => { mem = s; try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ } };
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const go = p => { location.href = new URL(p, ROOT); };
  const json = p => fetch(new URL('static/nora/' + p, ROOT)).then(r => r.json());

  function show(msgs) {
    const main = $('main'); let ul = $(':scope > .messages', main);
    if (ul) ul.remove();
    if (!msgs || !msgs.length) return;
    ul = document.createElement('ul'); ul.className = 'messages'; ul.setAttribute('role', 'status');
    ul.innerHTML = msgs.map(m => `<li class="${m[0]}">${esc(m[1])}</li>`).join('');
    main.prepend(ul); scrollTo({ top: 0 });
  }

  /* ---- tables with filters and pages ---- */
  function table(tbody, match, onCount) {
    const rows = $$('tr', tbody).filter(r => !$('.empty', r)), cols = tbody.parentNode.tHead.rows[0].cells.length;
    const none = document.createElement('tr'); none.innerHTML = `<td colspan="${cols}" class="empty">Nothing matches. Clear the search or filters.</td>`;
    const pager = document.createElement('div'); pager.className = 'pager'; tbody.closest('.tscroll').after(pager);
    let page = 1;
    function draw() {
      const hit = rows.filter(match), pages = Math.max(1, Math.ceil(hit.length / 50)); page = Math.min(page, pages);
      tbody.replaceChildren(...(hit.length ? hit.slice((page - 1) * 50, page * 50) : [none]));
      pager.innerHTML = pages < 2 ? '' : `${page > 1 ? '<button class="btn small" data-d="-1">Previous</button>' : ''} Page ${page} of ${pages} ${page < pages ? '<button class="btn small" data-d="1">Next</button>' : ''}`;
      if (onCount) onCount(hit.length);
    }
    pager.addEventListener('click', e => { const d = e.target.dataset.d; if (d) { page += +d; draw(); tbody.closest('.panel').scrollIntoView(); } });
    draw();
    return () => { page = 1; draw(); };
  }

  function lists() {
    const f = $('form.filters[method=get]'), P = new URLSearchParams(location.search);
    if (f) {
      const c = $('#centre', f), g = $('#grade', f), q = $('#q', f), herd = !!g, col = herd ? 5 : 1;
      if (!herd) (state().cans || []).forEach(k => { const a = $$('tbody a').find(x => x.getAttribute('href').endsWith(`/${+k.h}/`)); if (a) a.closest('tr').cells[4].insertAdjacentHTML('beforeend', `<span>${esc(k.code)} · ${+k.cap} L</span> `); });
      c.value = P.get('centre') || ''; if (g) g.value = P.get('grade') || ''; if (q) q.value = P.get('q') || '';
      const match = r => (!c.value || r.cells[col].textContent.trim() === c.selectedOptions[0].text)
        && (!g || !g.value || r.cells[1].textContent.trim() === g.value)
        && (!q || !q.value.trim() || (herd ? [0, 3, 4] : [0, 4]).some(i => r.cells[i].textContent.toLowerCase().includes(q.value.trim().toLowerCase())));
      const redraw = table($('tbody'), match, n => {
        if (herd) $('.sub').textContent = $('.sub').textContent.replace(/^[\d,]+ active cows?/, `${n} active cow${n === 1 ? '' : 's'}`);
        else $('h1').textContent = `${n} active herder${n === 1 ? '' : 's'}`;
      });
      [c, g].forEach(s => { if (s) { s.removeAttribute('onchange'); s.onchange = redraw; } });
      if (q) q.addEventListener('input', redraw);
      f.addEventListener('submit', e => { e.preventDefault(); redraw(); });
    }
    if (document.body.dataset.page === 'sms') {
      const tb = $$('tbody')[1]; let dir = P.get('dir') || '';
      (state().sms || []).forEach(m => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td class="num">Just now</td><td><span class="pill good">Out</span></td><td><a href="${new URL(`herders/${+m.h}/`, ROOT)}">${esc(m.name)}</a></td><td>Delivery receipt</td><td class="why" style="max-width:520px">${esc(m.body)}</td><td>Sent</td>`;
        tb.prepend(tr);
      });
      const redraw = table(tb, r => !dir || r.cells[1].textContent.trim() === (dir === 'in' ? 'In' : 'Out'));
      $$('.panel-head .row-actions a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); dir = new URLSearchParams(a.getAttribute('href').slice(1)).get('dir') || ''; redraw(); }));
    }
  }

  /* ---- buttons on alerts and herder requests ---- */
  function applyRequests(root) {
    const st = state(), fr = document.documentElement.lang === 'fr';
    $$('form[data-alert]', root).forEach(f => { if ((st.alerts || {})[f.dataset.alert]) f.closest('tr').remove(); });
    $$('form[data-request]', root).forEach(f => {
      const v = (st.requests || {})[f.dataset.request]; if (!v) return;
      const box = f.closest('tr') || f.closest('.alert');
      if (v !== 'scheduled') return box.remove();
      const p = $('.pill', box); p.className = 'pill info'; p.textContent = fr ? 'Prévue' : 'Scheduled';
      const b = $('[value=scheduled]', f); if (b) b.remove();
    });
  }
  function actions() {
    applyRequests(document);
    const al = $('form[data-alert]'), rq = $('form[data-request]');
    const meta = () => {
      const h = $$('.panel-head').find(p => /Cows at risk|Requests to follow/.test(p.textContent)); if (!h) return;
      const m = $('.meta', h), st = state();
      if (/most urgent/.test(m.textContent)) { m.dataset.n = m.dataset.n || parseInt(m.textContent); m.textContent = `${m.dataset.n - Object.keys(st.alerts || {}).length} open · most urgent first`; }
      else m.textContent = `${$$('form[data-request]').length} open`;
    };
    if (al || rq) meta();
    document.addEventListener('submit', e => {
      const f = e.target; if (!f.dataset.alert && !f.dataset.request) return;
      e.preventDefault();
      const v = e.submitter.value, st = state(), box = f.closest('tr') || f.closest('.alert');
      if (f.dataset.alert) {
        (st.alerts = st.alerts || {})[f.dataset.alert] = v; save(st);
        show([['success', `“${$('b', box).textContent}” marked ${v === 'ack' ? 'seen' : 'done'}.`]]);
      } else {
        (st.requests = st.requests || {})[f.dataset.request] = v; save(st);
        if (box.tagName === 'TR') show([['success', `Request from ${box.cells[1].textContent.trim()} marked ${v}.`]]);
      }
      applyRequests(document); meta();
    });
  }

  /* ---- Ask Nora (same routing as intelligence/ask.py) ---- */
  function askNora() {
    const form = $('#askForm'); if (!form) return;
    const A = JSON.parse($('#ask-answers').textContent), out = $('#askA'), input = $('#askIn');
    const has = (q, w) => w.some(x => q.includes(x));
    function answer(text) {
      const q = text.toLowerCase();
      for (const c in A.centres) if (q.includes(c) && has(q, ['down', 'lower', 'drop', 'why', 'baisse', 'pourquoi'])) return A.centres[c];
      for (const [w, a] of A.intents) if (has(q, w)) return a;
      return A.fallback;
    }
    const ask = q => {
      const who = '<div class="who"><svg><use href="#sun"/></svg>NORA</div>';
      out.innerHTML = who + '<span style="color:var(--muted)">Looking through your herds…</span>';
      setTimeout(() => { out.innerHTML = who + answer(q); }, 450);
    };
    form.addEventListener('submit', e => { e.preventDefault(); if (input.value.trim()) ask(input.value.trim()); });
    $$('#askQs button').forEach(b => b.addEventListener('click', () => {
      $$('#askQs button').forEach(x => x.setAttribute('aria-pressed', x === b)); input.value = b.textContent; ask(b.textContent);
    }));
  }

  /* ---- centre screens (French) ---- */
  const frn = v => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, ' ');
  const gsm = s => s.replace(/œ/g, 'oe').replace(/[êëâäîïôöûüçÊÂÎÔÛ]/g, c => c.normalize('NFD')[0]);
  const lit = v => (v >= 20 || Number.isInteger(v)) ? v.toFixed(0) : v.toFixed(1).replace('.', ',');

  function centreHome() {
    if (document.body.dataset.page !== 'centre-home') return;
    const main = $('main');
    function draw() {
      const st = state(), t = document.getElementById('centre-' + (st.centre || '')) || document.getElementById('centre-');
      main.replaceChildren(t.content.cloneNode(true));
      const mine = (st.deliveries || []).filter(d => !st.centre || d.c === st.centre), h1 = $('h1'), sub = $('.sub');
      if (mine.length) {
        const ok = mine.filter(d => d.ok).reduce((s, d) => s + d.l, 0), n = +t.dataset.n + mine.length, r = +t.dataset.r + mine.filter(d => !d.ok).length;
        h1.textContent = `Aujourd'hui : ${frn(+t.dataset.l + ok)} L reçus`;
        sub.textContent = `${n} livraison${n > 1 ? 's' : ''}${r ? `, dont ${r} refusée${r > 1 ? 's' : ''}` : ''}.${st.centre ? '' : ' Choisissez votre centre pour filtrer les éleveurs.'}`;
        const tb = $('tbody'); if ($('.empty', tb)) tb.replaceChildren();
        mine.forEach(d => {
          const tr = document.createElement('tr');
          tr.innerHTML = `<td>${esc(d.t)}</td><td>${esc(d.name)}</td><td class="r">${d.l.toFixed(1)}</td><td class="r">${esc(d.fat || '–')}</td><td>${d.ab === 'pos' ? '<span class="pill crit">Positif</span>' : d.ab === 'neg' ? 'OK' : '–'}</td><td>${d.ok ? `<span class="pill good">${d.g}</span>` : '<span class="pill crit">Refusé</span>'}</td>`;
          tb.prepend(tr);
        });
        $$('tr', tb).slice(8).forEach(x => x.remove());
      }
      const left = JSON.parse(t.dataset.req).filter(id => !(st.requests || {})[id]).length, b = $('.badge');
      if (b) left ? b.textContent = left : b.remove();
      const s = $('#centre-pick'); s.removeAttribute('onchange'); s.value = st.centre || '';
      s.onchange = () => { const x = state(); x.centre = s.value; save(x); draw(); };
    }
    draw();
  }

  function centreScope() {
    const eb = $('.eyebrow'), st = state(), id = document.body.dataset.page || '';
    if (!st.centre || !/^centre-(form|requests)/.test(id)) return;
    const C = JSON.parse($('#centres').textContent);
    eb.append(` · ${C[st.centre]}`);
    const h = $('#id_herder'); if (h) $$('option[data-c]', h).forEach(o => { if (o.dataset.c !== st.centre) o.remove(); });
    const c = $('#id_centre'); if (c) c.value = st.centre;
    $$('.alert[data-c]').forEach(a => { if (a.dataset.c !== st.centre) a.remove(); });
  }

  function centreForm() {
    if (document.body.dataset.page !== 'centre-form') return;
    const f = $('form.card'), kind = f.dataset.form, V = n => (f.elements[n] ? f.elements[n].value.trim() : ''), st0 = state();
    if (st0.flash) { show(st0.flash); delete st0.flash; save(st0); }
    const n = new Date(), today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
    if (f.elements.date) f.elements.date.value = today;
    const cows = f.elements.tag ? json('cows.json') : null;
    f.addEventListener('submit', async e => {
      e.preventDefault(); $$('.err', f).forEach(x => x.remove()); let bad = null;
      const err = (name, t) => { const el = f.elements[name], s = document.createElement('span'); s.className = 'err'; s.textContent = t; el.closest('.field').append(s); bad = bad || el; };
      $$('[required]', f).forEach(el => { if (el.type === 'checkbox' ? !el.checked : !el.value.trim()) err(el.name, 'Ce champ est obligatoire.'); });
      const num = (name, lo, hi, t) => { const v = V(name); if (v && !(+v >= lo && +v <= hi)) err(name, t || `Entre ${lo} et ${hi}.`); };
      let cow = null;
      if (cows && V('tag')) {
        const v = V('tag'), d = v.replace(/\D/g, '');
        cow = (await cows).find(c => d.length >= 12 ? c[1] === d : c[0].toLowerCase() === v.toLowerCase());
        if (!cow) err('tag', "Boucle inconnue. Vérifiez le numéro ou enregistrez la vache d'abord.");
      }
      const opt = name => f.elements[name].selectedOptions[0].text, st = state(); let msgs = [];
      if (kind === 'delivery') {
        const l = +V('litres'); if (V('litres') && !(l > 0 && l <= 500)) err('litres', 'Entre 0 et 500 litres.');
        num('fat_pct', 0, 99); num('protein_pct', 0, 99);
        if (!bad) {
          const o = f.elements.herder.selectedOptions[0], ab = V('antibiotic'), alc = f.elements.alcohol_test_passed.checked;
          const reason = ab === 'pos' ? 'antibiotiques' : !alc ? "test a l'alcool" : '', fat = V('fat_pct'), pr = V('protein_pct');
          const g = fat && +fat >= 4 && (!pr || +pr >= 3.1) ? 'A' : 'B', t = n.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Dakar' });
          (st.deliveries = st.deliveries || []).push({ c: o.dataset.c, name: o.text, l, fat, ab, ok: !reason, g, t });
          const body = gsm(reason ? `NORA - Livraison refusee : ${lit(l)} L. Raison : ${reason}. Appelez le centre si besoin.`
            : `NORA - Livraison recue : ${lit(l)} L. Matiere grasse ${fat ? (+fat).toFixed(1).replace('.', ',') : '-'} %. Antibiotiques : ${ab === 'neg' ? 'OK' : 'non teste'}. Merci ${o.text.split(' ')[0]}.`);
          (st.sms = st.sms || []).push({ h: o.value, name: o.text, body, t });
          msgs.push(reason ? ['error', `Livraison REFUSÉE (${reason}) : ${l} L de ${o.text}. L'éleveur a été prévenu par SMS.`] : ['success', `Livraison enregistrée : ${l} L de ${o.text}. Qualité ${g}. Reçu envoyé par SMS.`]);
          const u = +o.dataset.u; if (u && l > 3 * u) msgs.push(['warning', `À vérifier : ${l} L, plus de 3 fois le volume habituel de cet éleveur (${Math.round(u)} L).`]);
        }
      } else if (kind === 'milk_test') { num('litres', 0, 60); if (!bad) msgs = [['success', `Pesée enregistrée : ${cow[0]}, ${V('litres')} L.`]]; }
      else if (kind === 'health') {
        if (V('kind') === 'treatment' && !V('withdrawal_until') && V('product').toLowerCase().includes('antibio')) err('withdrawal_until', "Indiquez la fin du délai d'attente pour un antibiotique.");
        if (!bad) { const w = V('withdrawal_until').split('-'); msgs = [['success', `Enregistré pour ${cow[0]} : ${opt('kind').toLowerCase()}.${w[2] ? ` Lait interdit jusqu'au ${w[2]}/${w[1]}.` : ''}`]]; }
      } else if (kind === 'breeding') { if (!bad) msgs = [['success', `Enregistré pour ${cow[0]} : ${opt('kind').toLowerCase()}.`]]; }
      else if (kind === 'condition') { num('body_condition', 1, 5); if (!bad) msgs = [['success', `Note d'état enregistrée pour ${cow[0]} : ${V('body_condition')}.`]]; }
      else if (kind === 'new_cow') {
        if (V('tag_eid') && V('tag_eid').replace(/\D/g, '').length !== 15) err('tag_eid', 'Le numéro électronique doit avoir 15 chiffres.');
        const y = +V('birth_year'); if (V('birth_year') && !(y >= n.getFullYear() - 25 && y <= n.getFullYear())) err('birth_year', 'Année peu probable.');
        if (!bad) msgs = [['success', `Vache ${V('visual_id').toUpperCase()} enregistrée pour ${opt('herder')}.`]];
      } else if (kind === 'new_herder') {
        const p = V('phone').replace(/[^\d+]/g, ''); if (V('phone') && !/^(\+\d{9,15}|00\d{9,15}|\d{9})$/.test(p)) err('phone', 'Numéro invalide.');
        if (!bad) msgs = [['success', `Éleveur ${V('name')} enregistré.`]];
      }
      else if (kind === 'cans') {
        const k = +V('n'); if (V('n') && !(Number.isInteger(k) && k >= 1 && k <= 10)) err('n', 'Entre 1 et 10.');
        if (!bad) {
          st.cans = st.cans || []; const h = V('herder'), first = +f.dataset.last + st.cans.length + 1;
          const codes = Array.from({ length: k }, (_, i) => `CH-SN-${String(first + i).padStart(4, '0')}`), s = k > 1 ? 's' : '';
          codes.forEach(code => st.cans.push({ h, code, cap: +V('capacity_l') }));
          msgs = [['success', `${k} bidon${s} de ${V('capacity_l')} L attribué${s} à ${opt('herder')} : ${codes.join(', ')}.`]];
        }
      }
      if (bad) return bad.focus();
      st.flash = msgs; save(st); location.reload();
    });
  }

  /* a receipt recorded at the centre shows up on the herder's phone */
  function herderPhone() {
    const th = $('#thread'), id = (location.pathname.match(/herders\/(\d+)\//) || [])[1]; if (!th || !id) return;
    (state().sms || []).filter(m => m.h === id).forEach(m => th.insertAdjacentHTML('beforeend', `<div class="msg">${esc(m.body)}<span class="tm">${esc(m.t)}</span></div>`));
    th.scrollTop = th.scrollHeight;
    const mine = (state().cans || []).filter(k => k.h === id), box = $('#cans');
    if (mine.length) {
      const e = $('.empty', box); if (e) e.closest('tr').remove();
      mine.forEach(k => $('tbody', box).insertAdjacentHTML('beforeend', `<tr><td class="mono">${esc(k.code)}</td><td class="r">${+k.cap} L</td><td>Just now</td></tr>`));
      $('.meta', box).textContent = $$('tbody tr', box).length;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    lists(); actions(); askNora(); centreHome(); centreScope(); centreForm(); herderPhone();
    const r = $('#demo-reset'); if (r) r.addEventListener('click', () => { try { sessionStorage.removeItem(KEY); } catch (e) { /* */ } mem = {}; go('./'); });
  });
})();
