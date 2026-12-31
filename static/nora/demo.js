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
        const v = canCode(V('code')), k = V('code') && (await allCans()).find(x => x.code === v);
        if (V('code') && !k) err('code', "Ce bidon n'est pas enregistré. Importez-le d'abord dans le tableau de bord, page « Milk cans ».");
        else if (k && k.h) err('code', `Ce bidon est déjà attribué à ${k.name}.`);
        if (!bad) { (st.canGive = st.canGive || {})[k.code] = { h: V('herder'), name: opt('herder'), on: 'Today' }; msgs = [['success', `Bidon ${k.code} (${k.cap} L) attribué à ${opt('herder')}.`]]; }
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
  }


  /* ---- milk cans: registered from Excel, then given to herders ---- */
  const canCode = v => String(v).toUpperCase().replace(/[\u2010-\u2015\u2212_]/g, '-').replace(/\s+/g, '');
  async function allCans() {
    const st = state(), give = st.canGive || {};
    const base = st.canEmpty ? [] : (await json('cans.json')).map(c => ({ code: c[0], cap: c[1], h: c[2], name: c[3], on: c[4] }));
    return base.concat((st.canAdd || []).map(c => ({ code: c[0], cap: c[1], h: '', name: '', on: '' })))
      .map(c => c.code in give ? { ...c, h: '', name: '', on: '', ...give[c.code] } : c).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
  }
  async function canCells() {
    const st = state(), page = document.body.dataset.page;
    if (!(st.canEmpty || st.canAdd || st.canGive) || !['herders', 'herder'].includes(page)) return;
    const cans = await allCans();
    if (page === 'herders') $$('tbody tr').forEach(r => {
      const id = r.querySelector('a').getAttribute('href').match(/(\d+)\/$/)[1], m = cans.filter(c => String(c.h) === id);
      r.cells[4].innerHTML = m.map(c => `<span>${esc(c.code)} · ${+c.cap} L</span>`).join(' ') || '–';
    });
    else {
      const id = location.pathname.match(/herders\/(\d+)\//)[1], m = cans.filter(c => String(c.h) === id), box = $('#cans');
      $('.meta', box).textContent = m.length;
      $('tbody', box).innerHTML = m.map(c => `<tr><td class="mono">${esc(c.code)}</td><td class="r">${+c.cap} L</td><td>${esc(c.on)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No can given yet.</td></tr>';
    }
  }
  async function canDatalist() {
    const i = $('#id_code'); if (!i) return;
    const dl = document.createElement('datalist'); dl.id = 'free-cans';
    dl.innerHTML = (await allCans()).filter(c => !c.h).map(c => `<option value="${esc(c.code)}">${+c.cap} L</option>`).join('');
    i.after(dl);
  }

  /* reads the first sheet that has a can number and a capacity column */
  async function readXlsx(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf); let e = u.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('This file could not be read. Open it in Excel and save it again as .xlsx.');
    const files = {}; let p = v.getUint32(e + 16, true);
    for (let i = 0, n = v.getUint16(e + 10, true); i < n; i++) {
      const nl = v.getUint16(p + 28, true); files[new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl))] = { m: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    const xml = async name => {
      const f = files[name]; if (!f) return null;
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = u.subarray(s, s + f.size);
      const t = f.m === 0 ? new TextDecoder().decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return new DOMParser().parseFromString(t, 'application/xml');
    };
    const tag = (n, t) => [...n.getElementsByTagNameNS('*', t)], text = n => tag(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
    const ss = await xml('xl/sharedStrings.xml'), shared = ss ? tag(ss, 'si').map(text) : [];
    const rels = {}; tag(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').forEach(r => { rels[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const sheets = [];
    for (const s of tag(await xml('xl/workbook.xml'), 'sheet')) {
      const t = rels[[...s.attributes].find(a => a.localName === 'id' && a.prefix).value], d = await xml(t.startsWith('/') ? t.slice(1) : 'xl/' + t);
      if (d) sheets.push(tag(d, 'row').map((r, k) => {
        const out = []; out.n = +r.getAttribute('r') || k + 1;
        tag(r, 'c').forEach((c, q) => {
          const ref = (c.getAttribute('r') || '').replace(/\d/g, ''), col = ref ? [...ref].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : q, ty = c.getAttribute('t'), val = tag(c, 'v')[0];
          out[col] = ty === 'inlineStr' ? text(c) : !val ? '' : ty === 's' ? shared[+val.textContent] : val.textContent;
        });
        return out;
      }));
    }
    return sheets;
  }
  function readCsv(buf) {
    let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('windows-1252').decode(buf); }
    const lines = t.replace(/^\ufeff/, '').split(/\r?\n/), first = lines.find(l => l.trim()) || '', sep = [';', '\t', ','].find(s => first.includes(s)) || ',';
    return [lines.map((l, i) => { const r = l.split(sep).map(x => x.trim().replace(/^"|"$/g, '')); r.n = i + 1; return r; })];
  }
  function findCans(sheets) {
    const norm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), like = /^[A-Z]{2}-?[A-Z]{2}-?\d+$/;
    for (const rows of sheets) {
      for (let i = 0; i < Math.min(rows.length, 20); i++) {
        const h = Array.from(rows[i], norm), cap = h.findIndex(x => /capacit|litre|liter|volume|taille|size|contenance/.test(x));
        let num = h.findIndex((x, k) => k !== cap && /numero|number|\bcode\b|\bid\b|^n[°ºo]|serie|serial|reference/.test(x));
        if (num < 0) num = h.findIndex((x, k) => k !== cap && /bidon|\bcans?\b/.test(x));
        if (cap >= 0 && num >= 0) return { rows: rows.slice(i + 1), num, cap };
        const c = Array.from(rows[i], canCode).findIndex(x => like.test(x));
        if (c >= 0) { const k = Array.from(rows[i]).findIndex((x, q) => q !== c && /^\d{1,3}([.,]0+)?\s*l?$/i.test(String(x || '').trim())); if (k >= 0) return { rows: rows.slice(i), num: c, cap: k }; }
      }
    }
    return null;
  }
  const capOf = x => { const m = String(x == null ? '' : x).trim().match(/^(\d{1,3})(?:[.,]0+)?\s*(?:l|litres?|liters?)?$/i); return m && +m[1] > 0 && +m[1] <= 100 ? +m[1] : null; };
  function checkCan(code, cap, known, seen) {
    if (!/^CH-SN-\d{4,}$/.test(code)) return code ? `“${code}” is not in the CH-SN-0001 format` : 'the can number is missing';
    if (seen.has(code)) return `${code} appears twice in the file`;
    if (known.has(code)) return `${code} is already registered`;
    return cap ? '' : `${code}: the capacity is missing or not between 1 and 100 litres`;
  }

  function cansPage() {
    if (document.body.dataset.page !== 'cans') return;
    const q = $('#cq'), cs = $('#cs'), cc = $('#cc'), body = $('#canRows'), pager = $('#canPager'), file = $('#canFile'), out = $('#canPreview'), empty = $('#canEmpty');
    let page = 1, cans = [], sheets = null, fname = '';
    if (state().canEmpty) empty.closest('label').remove();
    async function load() {
      cans = await allCans();
      const n = cans.length, given = cans.filter(c => c.h).length;
      $('#canTitle').textContent = `${n} can${n === 1 ? '' : 's'} registered, ${n - given} available`;
      const sizes = [...new Set(cans.map(c => c.cap))].sort((a, b) => a - b), old = cc.value;
      cc.innerHTML = '<option value="">All sizes</option>' + sizes.map(s => `<option value="${+s}">${+s} L (${cans.filter(c => c.cap === s).length})</option>`).join(''); cc.value = sizes.includes(+old) ? old : '';
      draw();
    }
    function draw() {
      const t = q.value.trim().toLowerCase(), hit = cans.filter(c => (!t || c.code.toLowerCase().includes(t) || c.name.toLowerCase().includes(t)) && (!cs.value || (cs.value === 'given') === !!c.h) && (!cc.value || c.cap === +cc.value));
      const pages = Math.max(1, Math.ceil(hit.length / 50)); page = Math.min(page, pages);
      body.innerHTML = hit.slice((page - 1) * 50, page * 50).map(c => `<tr><td class="mono">${esc(c.code)}</td><td class="r">${+c.cap} L</td><td>${c.h ? '<span class="pill info">With a herder</span>' : '<span class="pill good">Available</span>'}</td><td>${c.h ? `<a href="${new URL(`herders/${+c.h}/`, ROOT)}">${esc(c.name)}</a>` : '–'}</td><td>${esc(c.on || '–')}</td><td class="r">${c.h ? `<button class="btn small" data-back="${esc(c.code)}">Returned</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="6" class="empty">${cans.length ? 'No cans match. Clear the search or filters.' : 'No cans yet. Import your Excel list above.'}</td></tr>`;
      pager.innerHTML = pages < 2 ? '' : `${page > 1 ? '<button class="btn small" data-d="-1">Previous</button>' : ''} Page ${page} of ${pages} ${page < pages ? '<button class="btn small" data-d="1">Next</button>' : ''}`;
    }
    [q, cs, cc].forEach(x => x.addEventListener('input', () => { page = 1; draw(); }));
    $('#canFilters').addEventListener('submit', e => e.preventDefault());
    pager.addEventListener('click', e => { if (e.target.dataset.d) { page += +e.target.dataset.d; draw(); } });
    body.addEventListener('click', e => {
      const code = e.target.dataset.back; if (!code) return;
      const st = state(); (st.canGive = st.canGive || {})[code] = { h: '', name: '', on: '' }; save(st); show([['success', `${code} is back in stock.`]]); load();
    });
    async function preview() {
      if (!sheets) return;
      const f = findCans(sheets);
      if (!f) { out.innerHTML = `<ul class="messages"><li class="error">No can list found in “${esc(fname)}”. The file needs one column for the can number and one for the capacity.</li></ul>`; return; }
      const known = new Set(empty.isConnected && empty.checked ? [] : cans.map(c => c.code)), seen = new Set(), ok = [], bad = []; let dup = 0;
      f.rows.forEach(r => {
        const code = canCode(r[f.num] == null ? '' : r[f.num]), cap = capOf(r[f.cap]); if (!code && !String(r[f.cap] == null ? '' : r[f.cap]).trim()) return;
        const why = checkCan(code, cap, known, seen); if (/already registered/.test(why)) dup++;
        if (why) bad.push(`Row ${r.n}: ${why}`); else { seen.add(code); ok.push([code, cap]); }
      });
      const by = {}; ok.forEach(c => { by[c[1]] = (by[c[1]] || 0) + 1; });
      const odd = Object.keys(by).filter(c => c !== '20' && c !== '40'), s = n => n === 1 ? '' : 's';
      out.innerHTML = `<p style="margin:0 0 8px"><b>${ok.length} can${s(ok.length)} ready</b> from “${esc(fname)}”${ok.length ? ': ' + Object.keys(by).map(c => `${by[c]} × ${+c} L`).join(', ') : ''}.</p>`
        + (odd.length ? `<ul class="messages"><li class="warning">New size${s(odd.length)}: ${odd.map(c => `${+c} L`).join(', ')}. Check that this is right.</li></ul>` : '')
        + (bad.length ? `<ul class="messages"><li class="error"><b>${bad.length} row${s(bad.length)} will be skipped</b><br>${bad.slice(0, 8).map(esc).join('<br>')}${bad.length > 8 ? `<br>and ${bad.length - 8} more` : ''}</li></ul>` : '')
        + (dup && empty.isConnected && !empty.checked ? '<p style="margin:0 0 8px;font-size:13px">Those numbers are used by the demo cans. Tick “Remove the demo cans first” to load your own list.</p>' : '')
        + (ok.length ? `<button class="btn primary" id="canGo">Register ${ok.length} can${s(ok.length)}</button>` : '');
      const go = $('#canGo'); if (go) go.addEventListener('click', () => {
        const st = state(); if (empty.isConnected && empty.checked) { st.canEmpty = true; st.canAdd = []; st.canGive = {}; empty.closest('label').remove(); }
        st.canAdd = (st.canAdd || []).concat(ok); save(st); out.innerHTML = ''; sheets = null; q.value = cs.value = cc.value = ''; page = 1;
        show([['success', `${ok.length} can${s(ok.length)} registered.`]]); load();
      });
    }
    file.addEventListener('change', async () => {
      const f = file.files[0]; if (!f) return; fname = f.name; sheets = null;
      try {
        const buf = await f.arrayBuffer(), u = new Uint8Array(buf);
        if (u[0] === 0xD0 && u[1] === 0xCF) throw new Error('This is an old Excel file (.xls) or it has a password. Save it as .xlsx without a password and try again.');
        sheets = u[0] === 0x50 && u[1] === 0x4B ? await readXlsx(buf) : readCsv(buf); await preview();
      } catch (e) { out.innerHTML = `<ul class="messages"><li class="error">${esc(/^This/.test(e.message) ? e.message : 'This file could not be read. Open it in Excel and save it again as .xlsx.')}</li></ul>`; }
      file.value = '';
    });
    empty.addEventListener('change', preview);
    $('#canOne').addEventListener('submit', e => {
      e.preventDefault(); const code = canCode($('#one-code').value), cap = capOf($('#one-cap').value), why = checkCan(code, cap, new Set(cans.map(c => c.code)), new Set());
      if (why) return show([['error', why[0].toUpperCase() + why.slice(1) + '.']]);
      const st = state(); (st.canAdd = st.canAdd || []).push([code, cap]); save(st); e.target.reset(); show([['success', `${code} (${cap} L) registered.`]]); load();
    });
    load();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    await canCells(); lists(); actions(); askNora(); centreHome(); centreScope(); centreForm(); herderPhone(); cansPage(); canDatalist();
    const r = $('#demo-reset'); if (r) r.addEventListener('click', () => { try { sessionStorage.removeItem(KEY); } catch (e) { /* */ } mem = {}; go('./'); });
  });
})();
