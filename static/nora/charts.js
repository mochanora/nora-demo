/* Small SVG charts for Nora. No library needed. Each chart reads its data
   from a <script type="application/json"> tag next to it. */
(function () {
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const day = s => { const d = new Date(s + 'T12:00:00'); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
  const data = id => { const el = document.getElementById(id); return el ? JSON.parse(el.textContent) : null; };

  function axes(W, H, L, R, T, B, min, max, step, y) {
    let g = '';
    for (let v = min; v <= max + 1e-9; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
    return g;
  }
  function niceRange(vals, floor0) {
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (floor0) lo = 0;
    const span = Math.max(1, hi - lo), raw = span / 4, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
    return { min: Math.floor(lo / step) * step, max: Math.ceil(hi / step) * step, step };
  }

  /* history + optional forecast with likely range + optional target line */
  function lineChart(el) {
    const d = data(el.dataset.src); if (!d || !d.history.length) { el.innerHTML = '<p class="empty">No deliveries recorded yet.</p>'; return; }
    const hist = d.history, fc = d.forecast || [], N = hist.length + fc.length;
    const W = Math.max(320, el.clientWidth || 700), H = +el.dataset.height || 230, L = 48, R = 14, T = 14, B = 26;
    const vals = hist.map(p => p[1]).concat(fc.map(p => p[3]), fc.map(p => p[2]), d.target ? [d.target] : []);
    const r = niceRange(vals, false);
    const x = i => L + i * (W - L - R) / Math.max(1, N - 1), y = v => T + (r.max - v) * (H - T - B) / (r.max - r.min || 1);
    let g = axes(W, H, L, R, T, B, r.min, r.max, r.step, y);
    const all = hist.map(p => p[0]).concat(fc.map(p => p[0]));
    [0, Math.floor((N - 1) / 4), Math.floor((N - 1) / 2), Math.floor(3 * (N - 1) / 4), N - 1].forEach((i, k) => {
      g += `<text x="${x(i)}" y="${H - 6}" text-anchor="${k === 0 ? 'start' : k === 4 ? 'end' : 'middle'}">${day(all[i])}</text>`;
    });
    const hp = hist.map((p, i) => `${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
    let extra = '';
    if (d.target) extra += `<line x1="${L}" x2="${W - R}" y1="${y(d.target)}" y2="${y(d.target)}" stroke="var(--ocre)" stroke-width="1.2" stroke-dasharray="3 4"/><text x="${L + 6}" y="${y(d.target) - 6}" style="font-size:10.5px">Break-even ${fmt(d.target)} L</text>`;
    if (fc.length) {
      const i0 = hist.length - 1, last = hist[i0];
      const pts = [[last[0], last[1], last[1], last[1]]].concat(fc);
      const up = pts.map((p, k) => `${x(i0 + k).toFixed(1)},${y(p[3]).toFixed(1)}`);
      const lo = pts.map((p, k) => `${x(i0 + k).toFixed(1)},${y(p[2]).toFixed(1)}`).reverse();
      const fp = pts.map((p, k) => `${x(i0 + k).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
      const e = pts[pts.length - 1];
      extra += `<polygon points="${up.concat(lo).join(' ')}" fill="var(--ocre)" opacity=".16"/>
        <line x1="${x(i0)}" x2="${x(i0)}" y1="${T}" y2="${H - B}" stroke="var(--muted)" stroke-dasharray="3 3"/><text x="${x(i0) + 6}" y="${T + 10}" style="font-size:10.5px">Today</text>
        <polyline points="${fp}" fill="none" stroke="var(--ocre)" stroke-width="2.4" stroke-dasharray="6 4"/>
        <circle cx="${x(N - 1)}" cy="${y(e[1])}" r="4.5" fill="var(--ocre)" stroke="var(--surface)" stroke-width="2"/>
        <text x="${x(N - 1) - 8}" y="${y(e[1]) - 12}" text-anchor="end" style="fill:var(--head);font-weight:700;font-size:12px">≈ ${fmt(e[1])} L</text>`;
    } else {
      const e = hist[hist.length - 1];
      extra += `<circle cx="${x(N - 1)}" cy="${y(e[1])}" r="4.5" fill="var(--ocre)" stroke="var(--surface)" stroke-width="2"/><text x="${x(N - 1) - 8}" y="${y(e[1]) - 10}" text-anchor="end" style="fill:var(--head);font-weight:700;font-size:12px">${fmt(e[1])} L</text>`;
    }
    const area = `M${x(0)},${y(r.min)} L${hp.replace(/ /g, ' L')} L${x(hist.length - 1)},${y(r.min)} Z`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none">
      <defs><linearGradient id="ar-${el.id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${css('--glace')}" stop-opacity=".5"/><stop offset="1" stop-color="${css('--glace')}" stop-opacity="0"/></linearGradient></defs>
      ${g}<path d="${area}" fill="url(#ar-${el.id})"/>
      <polyline points="${hp}" fill="none" stroke="var(--head)" stroke-width="2.2" stroke-linejoin="round"/>${extra}</svg>`;
  }

  /* cow lactation: milk tests vs breed expectation */
  function lactation(el) {
    const d = data(el.dataset.src); if (!d || !d.tests.length) { el.innerHTML = '<p class="empty">No milk tests yet. Record one from the centre screens.</p>'; return; }
    const W = Math.max(300, el.clientWidth || 380), H = 190, L = 30, R = 10, T = 10, B = 22;
    const maxDim = Math.max(305, ...d.tests.map(t => t[0])), maxL = Math.ceil(Math.max(...d.tests.map(t => t[1]), ...d.expected.map(t => t[1])) + 1);
    const x = v => L + v * (W - L - R) / maxDim, y = v => T + (maxL - v) * (H - T - B) / maxL;
    let g = ''; const st = Math.max(1, Math.ceil(maxL / 4));
    for (let v = 0; v <= maxL; v += st) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    for (let m = 0; m <= maxDim; m += 90) g += `<text x="${x(m)}" y="${H - 5}" text-anchor="middle">${m === 0 ? 'Calving' : 'Day ' + m}</text>`;
    const exp = d.expected.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
    const mine = d.tests.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
    const last = d.tests[d.tests.length - 1];
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" style="display:block">${g}
      <polyline points="${exp}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 4"/>
      <polyline points="${mine}" fill="none" stroke="var(--ocre)" stroke-width="2.4" stroke-linejoin="round"/>
      ${d.tests.map(p => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="2.6" fill="var(--ocre)"/>`).join('')}
      <circle cx="${x(last[0])}" cy="${y(last[1])}" r="4.5" fill="var(--ocre)" stroke="var(--surface)" stroke-width="2"/></svg>
      <div class="legend" style="margin-top:6px"><span><i style="background:var(--ocre)"></i>This cow, litres/day</span><span><i style="background:var(--muted)"></i>Expected for her breed</span></div>`;
  }

  /* sparkline for sensor tiles */
  function spark(el) {
    const vals = data(el.dataset.src); if (!vals || vals.length < 2) { el.innerHTML = ''; return; }
    const W = 120, H = 28, mx = Math.max(...vals), mn = Math.min(...vals), x = i => i * W / (vals.length - 1), y = v => H - 3 - (v - mn) / (mx - mn || 1) * (H - 6);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="display:block;width:100%;height:28px;margin-top:4px"><polyline points="${vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--head)" stroke-width="1.6"/><circle cx="${x(vals.length - 1)}" cy="${y(vals[vals.length - 1])}" r="2.6" fill="var(--ocre)"/></svg>`;
  }

  function drawAll() {
    document.querySelectorAll('[data-chart="line"]').forEach(lineChart);
    document.querySelectorAll('[data-chart="lactation"]').forEach(lactation);
    document.querySelectorAll('[data-chart="spark"]').forEach(spark);
  }
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(drawAll, 150); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', drawAll);
  document.addEventListener('DOMContentLoaded', drawAll);

})();
