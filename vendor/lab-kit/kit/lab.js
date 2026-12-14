/* lab kit — the fase-trantsizioak machinery (Lehen tanta), made reusable:
   LaTeX everywhere (MathJax SVG, one cached render per formula), responsive charts with LaTeX ticks,
   and the transport bar (play forward/back, steps, next stop, speed, pause at events, slow-down near stops),
   all driven by one animation loop with a clamped time step. Exposes window.LAB. */
(function () {
'use strict';
const LAB = window.LAB = {};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const approach = (x, t, s) => (Math.abs(t - x) <= s ? t : x + Math.sign(t - x) * s);
LAB.clamp = clamp; LAB.approach = approach;
LAB.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
LAB.lang = 'eu';

/* ---------- numbers for TeX: thin-space thousands, decimal comma in Basque ---------- */
LAB.num = (x, d = 0) => {
  if (!Number.isFinite(x)) return '\\infty';
  const s = Math.abs(x).toFixed(d), [i, f] = s.split('.');
  const ii = i.length > 4 ? i.replace(/\B(?=(\d{3})+(?!\d))/g, '\\,') : i;
  return (x < 0 ? '-' : '') + (f !== undefined ? ii + (LAB.lang === 'eu' ? '{,}' : '.') + f : ii);
};

/* ---------- LaTeX: MathJax SVG, one cached render per formula ---------- */
const TEX = LAB.TEX = { ready: false, cache: new Map(), hooks: [] };
function texGlyph(tex) {
  if (!TEX.ready) return null;
  let g = TEX.cache.get(tex);
  if (g) return g;
  try {
    const node = MathJax.tex2svg(tex, { display: false }), svg = node.querySelector('svg');
    if (!svg || node.querySelector('[data-mjx-error]')) throw new Error('tex: ' + tex);
    g = { vb: svg.getAttribute('viewBox').split(/[\s,]+/).map(Number), inner: svg.innerHTML, html: svg.outerHTML };
  } catch (e) { console.warn(e.message || e); g = { err: true }; }
  if (TEX.cache.size > 5000) TEX.cache.clear();
  TEX.cache.set(tex, g);
  return g;
}
const GREEK = { mu: 'μ', kappa: 'κ', Delta: 'Δ', rho: 'ρ', ell: 'ℓ', phi: 'φ', infty: '∞', to: '→', cdot: '·', approx: '≈', le: '≤', ge: '≥', circ: '°', degC: ' °C', times: '×', sum: 'Σ', ln: 'ln' };
const plain = tex => tex.replace(/\\(?:text|mathrm|un)\{([^}]*)\}/g, ' $1').replace(/\\([A-Za-z]+)/g, (m, w) => GREEK[w] ?? '').replace(/\\[,;: ]|\\quad/g, ' ').replace(/[{}^_]/g, '');
LAB.plain = plain;
/* inline TeX in HTML text */
LAB.mx = tex => { const g = texGlyph(tex); return g && !g.err ? `<span class="tx">${g.html}</span>` : `<i>${plain(tex)}</i>`; };
/* HTML text with \( … \) marking mathematics */
LAB.md = str => String(str).replace(/\\\(([\s\S]+?)\\\)/g, (_, t) => LAB.mx(t));
/* TeX label inside an SVG figure: baseline at (x, y), anchored like <text>; o.rot rotates about (x, y) */
LAB.tl = function (x, y, tex, o = {}) {
  const size = o.size || 13, col = o.color || 'var(--ink-2)', an = o.anchor || 'start', g = texGlyph(tex);
  const X = o.rot ? 0 : x, Y = o.rot ? 0 : y;
  let out;
  if (g && !g.err) {
    const k = size / 1000, w = g.vb[2] * k, h = g.vb[3] * k, dx = an === 'middle' ? -w / 2 : an === 'end' ? -w : 0;
    out = `<svg x="${(X + dx).toFixed(1)}" y="${(Y + g.vb[1] * k).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="${g.vb.join(' ')}" overflow="visible" style="color:${col}">${g.inner}</svg>`;
  } else out = `<text x="${X}" y="${Y}" text-anchor="${an}" style="font:italic ${size}px var(--serif);fill:${col}">${plain(tex)}</text>`;
  return o.rot ? `<g transform="translate(${x} ${y}) rotate(${o.rot})">${out}</g>` : out;
};
/* plain words inside a figure (region names, captions): sans, like the original */
LAB.word = (x, y, s, o = {}) => `<text x="${x}" y="${y}" text-anchor="${o.anchor || 'start'}" style="font:${o.weight || 400} ${o.size || 12}px var(--sans);fill:${o.color || 'var(--muted)'}">${s}</text>`;
LAB.onTex = fn => { TEX.hooks.push(fn); if (TEX.ready) fn(); };
function texReady() { if (TEX.ready) return; TEX.ready = true; TEX.cache.clear(); TEX.hooks.forEach(f => f()); }
window.__labTexReady = texReady;
if (window.__texReady) texReady();

/* ---------- colours from the palette (for canvas and computed fills) ---------- */
LAB.token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* ---------- charts ---------- */
LAB.ticks = function (a, b, n) {
  const s0 = (b - a) / n, mag = 10 ** Math.floor(Math.log10(s0)), e = s0 / mag;
  const st = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag, out = [];
  for (let t = Math.ceil(a / st - 1e-9) * st; t <= b + 1e-9; t += st) out.push(+t.toFixed(10));
  return out;
};
LAB.decades = (a, b) => { const out = []; for (let e = Math.ceil(Math.log10(a) - 1e-9); e <= Math.log10(b) + 1e-9; e++) out.push(10 ** e); return out; };
class Chart {
  /* o: { aspect, minH, maxH, m:{l,r,t,b}, xlog, ylog } */
  constructor(svg, o) { this.svg = typeof svg === 'string' ? document.getElementById(svg) : svg; this.o = o; this.id = this.svg.id || ('c' + Math.random().toString(36).slice(2)); }
  layout() {
    const w = Math.max(240, Math.round(this.svg.getBoundingClientRect().width || this.svg.parentNode.clientWidth));
    const h = Math.round(clamp(w * this.o.aspect, this.o.minH, this.o.maxH));
    this.W = w; this.H = h;
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`); this.svg.style.height = h + 'px';
    const m = this.o.m; this.x0 = m.l; this.x1 = w - m.r; this.y0 = h - m.b; this.y1 = m.t;
    return this;
  }
  dom(xa, xb, ya, yb) { this.xa = xa; this.xb = xb; this.ya = ya; this.yb = yb; return this; }
  fx(x) { return this.o.xlog ? Math.log10(x) : x; }
  fy(y) { return this.o.ylog ? Math.log10(y) : y; }
  sx(x) { return this.x0 + (this.fx(x) - this.fx(this.xa)) / (this.fx(this.xb) - this.fx(this.xa)) * (this.x1 - this.x0); }
  sy(y) { return this.y0 - (this.fy(y) - this.fy(this.ya)) / (this.fy(this.yb) - this.fy(this.ya)) * (this.y0 - this.y1); }
  ix(px) { const f = this.fx(this.xa) + (px - this.x0) / (this.x1 - this.x0) * (this.fx(this.xb) - this.fx(this.xa)); return this.o.xlog ? 10 ** f : f; }
  path(pts) {
    let d = '', pen = false;
    for (const [x, y] of pts) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || (this.o.ylog && y <= 0)) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + this.sx(x).toFixed(1) + ' ' + this.sy(y).toFixed(1); pen = true;
    }
    return d;
  }
  clip() { return `url(#${this.id}clip)`; }
  /* grid, axes, LaTeX ticks and axis titles; xt/yt: tick values (or [value, tex] pairs) */
  frame(xl, yl, opt = {}) {
    const c = this, T = LAB.tl;
    const xt = opt.xt || (c.o.xlog ? LAB.decades(c.xa, c.xb) : LAB.ticks(c.xa, c.xb, opt.nx || 6));
    const yt = opt.yt || (c.o.ylog ? LAB.decades(c.ya, c.yb) : LAB.ticks(c.ya, c.yb, opt.ny || 5));
    const tk = { size: 11.5, color: 'var(--muted)' };
    const lab = (v, f) => Array.isArray(v) ? v[1] : (f ? f(v) : LAB.num(v, Math.max(0, -Math.floor(Math.log10(Math.abs(v) || 1)))));
    const val = v => Array.isArray(v) ? v[0] : v;
    let s = `<defs><clipPath id="${c.id}clip"><rect x="${c.x0}" y="${c.y1}" width="${c.x1 - c.x0}" height="${c.y0 - c.y1}"/></clipPath></defs>`;
    for (const t of yt) { const y = c.sy(val(t)); if (opt.grid !== false) s += `<line class="grid" x1="${c.x0}" x2="${c.x1}" y1="${y}" y2="${y}"/>`; s += T(c.x0 - 6, y + 4, lab(t, opt.yf), { ...tk, anchor: 'end' }); }
    for (const t of xt) { const x = c.sx(val(t)); if (opt.grid !== false) s += `<line class="grid" y1="${c.y1}" y2="${c.y0}" x1="${x}" x2="${x}"/>`; s += T(x, c.y0 + 16, lab(t, opt.xf), { ...tk, anchor: 'middle' }); }
    s += `<line class="ax" x1="${c.x0}" x2="${c.x1}" y1="${c.y0}" y2="${c.y0}"/><line class="ax" x1="${c.x0}" x2="${c.x0}" y1="${c.y1}" y2="${c.y0}"/>`;
    if (xl) s += T(c.x1, c.y0 + 33, xl, { size: 14.5, anchor: 'end' });
    if (yl) s += opt.yTop ? T(c.x0, c.y1 - 9, yl, { size: 13.5, anchor: 'start' }) : T(c.x0 - (opt.yOff || 36), c.y1 + 2, yl, { size: 14.5, anchor: 'end', rot: -90 });
    return s;
  }
}
LAB.Chart = Chart;

/* ---------- one animation loop for the whole page ---------- */
const LOOP = { fns: [], tPrev: null, running: false };
LAB.onFrame = fn => { LOOP.fns.push(fn); startLoop(); };
function frame(now) {
  if (LOOP.tPrev === null) LOOP.tPrev = now;
  const dt = Math.min(0.05, Math.max(0, (now - LOOP.tPrev) / 1000)); LOOP.tPrev = now;   // clamped: never negative, never a jump
  for (const f of LOOP.fns) { try { f(dt, now); } catch (e) { console.error(e); } }
  requestAnimationFrame(frame);
}
function startLoop() { if (LOOP.running) return; LOOP.running = true; requestAnimationFrame(frame); }

/* ---------- transport bar ---------- */
const I18N = {
  eu: { start: 'Bidearen hasierara (Home)', back: '◀ Atzera', pause: 'Gelditu (espazioa)', fwd: 'Aurrera ▶', stepB: 'Pauso bat atzera (←)', stepF: 'Pauso bat aurrera (→)',
    next: 'Hurrengo geldialdia ⇥', nextT: 'Hurrengo geldialdiraino joan eta gelditu (N)', auto: 'Gelditu gertaeretan', speed: 'Abiadura', scrub: 'Bidea: arrastatu egoera mugitzeko',
    idle: 'Geldirik', idleTxt: '▶ aurrera · ◀ atzera · ‹ › pausoka · ⇥ hurrengo geldialdia · edo arrastatu bidea.', stop: 'Geldialdia', explain: 'Azaldu, eta sakatu ▶ jarraitzeko.',
    end: 'Amaiera', endTxt: 'Bidearen muturrean. ◀ atzera, edo aukeratu beste bide bat.', playing: 'gertaera bakoitzean geldituko da.', playingNo: 'gelditu gabe.', toNext: 'hurrengo geldialdiraino…',
    begin: '\\text{hasiera}', finish: '\\text{amaiera}' },
  en: { start: 'To the start of the road (Home)', back: '◀ Back', pause: 'Pause (space)', fwd: 'Forward ▶', stepB: 'One step back (←)', stepF: 'One step forward (→)',
    next: 'Next stop ⇥', nextT: 'Go to the next stop and pause (N)', auto: 'Pause at events', speed: 'Speed', scrub: 'The road: drag to move the state',
    idle: 'Stopped', idleTxt: '▶ forward · ◀ back · ‹ › step by step · ⇥ next stop · or drag along the road.', stop: 'Stop', explain: 'Explain it, then press ▶ to go on.',
    end: 'End', endTxt: 'At the end of the road. ◀ to go back, or choose another road.', playing: 'it will pause at every event.', playingNo: 'without pausing.', toNext: 'to the next stop…',
    begin: '\\text{start}', finish: '\\text{end}' },
};
LAB.I18N = I18N;
const TRANSPORTS = [];
let ACTIVE = null;
class Transport {
  /* o: { rate (path fraction per second at ×1), slowNear, slowFactor, label(): text above the track,
          stops: [{ s, tex, txt() }], seg(s) -> CSS colour of the track at s, dot(s) -> colour of the state,
          onMove(s), fwd(), back(): button texts (optional) } */
  constructor(el, o) {
    this.el = typeof el === 'string' ? document.getElementById(el) : el;
    this.o = Object.assign({ rate: 1 / 14, slowNear: 0.03, slowFactor: 0.35, stops: [], seg: () => 'var(--accent)', dot: null, onMove: () => {}, label: () => '' }, o);
    this.s = 0; this.sT = 0; this.play = 0; this.lastPlay = 1; this.playTo = null; this.pauseMsg = null;
    this.speed = 1; this.autoPause = true; this.dirty = true; this.key = ''; this.statusKey = '';
    this.build(); TRANSPORTS.push(this); if (!ACTIVE) ACTIVE = this;
    LAB.onFrame(dt => { this.step(dt); this.render(); });
  }
  t(k) { return I18N[LAB.lang][k]; }
  build() {
    const id = this.el.id || ('tr' + TRANSPORTS.length);
    this.el.classList.add('transport');
    this.el.innerHTML = `<div class="tb">
      <button class="btn ic" data-a="start">⏮</button><button class="btn" data-a="back"></button>
      <button class="btn ic" data-a="pause">❚❚</button><button class="btn primary" data-a="fwd"></button>
      <button class="btn ic" data-a="stepB">‹</button><button class="btn ic" data-a="stepF">›</button>
      <button class="btn" data-a="next"></button></div>
      <div class="tscrub"><div class="tpath"></div><svg class="scrub"></svg></div>
      <div class="topt"><select data-a="speed"><option value="0.25">×0.25</option><option value="0.5">×0.5</option><option value="1" selected>×1</option><option value="2">×2</option></select>
      <label class="chk"><input type="checkbox" data-a="auto" checked> <span data-a="autoL"></span></label></div>
      <div class="tstatus" aria-live="polite"></div>`;
    const $ = a => this.el.querySelector(`[data-a="${a}"]`);
    this.$ = $; this.svg = this.el.querySelector('.scrub'); this.statusEl = this.el.querySelector('.tstatus'); this.pathEl = this.el.querySelector('.tpath');
    $('fwd').onclick = () => (this.play > 0 ? this.pause() : this.go(1));
    $('back').onclick = () => (this.play < 0 ? this.pause() : this.go(-1));
    $('pause').onclick = () => this.pause();
    $('start').onclick = () => this.goTo(0, true);
    $('stepB').onclick = () => this.goTo(this.s - 0.01);
    $('stepF').onclick = () => this.goTo(this.s + 0.01);
    $('next').onclick = () => this.nextStop();
    $('speed').onchange = e => { this.speed = +e.target.value; };
    $('auto').onchange = e => { this.autoPause = e.target.checked; this.dirty = true; };
    this.el.addEventListener('pointerdown', () => { ACTIVE = this; });
    this.el.addEventListener('focusin', () => { ACTIVE = this; });
    let scr = false;
    const pick = e => { const r = this.svg.getBoundingClientRect(); this.goTo(clamp((e.clientX - r.left - 16) / (r.width - 32), 0, 1)); };
    this.svg.addEventListener('pointerdown', e => { scr = true; this.svg.setPointerCapture(e.pointerId); pick(e); });
    this.svg.addEventListener('pointermove', e => { if (scr) pick(e); });
    this.svg.addEventListener('pointerup', () => { scr = false; });
    this.relabel();
  }
  relabel() {
    const $ = this.$;
    $('start').title = this.t('start'); $('pause').title = this.t('pause'); $('stepB').title = this.t('stepB'); $('stepF').title = this.t('stepF');
    $('next').textContent = this.t('next'); $('next').title = this.t('nextT'); $('speed').title = this.t('speed'); $('autoL').textContent = this.t('auto');
    this.svg.setAttribute('aria-label', this.t('scrub'));
    this.key = ''; this.statusKey = ''; this.dirty = true;
  }
  setPath(o) { Object.assign(this.o, o); this.s = this.sT = 0; this.play = 0; this.playTo = null; this.pauseMsg = null; this.key = ''; this.dirty = true; this.o.onMove(0); }
  set(s) { this.s = this.sT = clamp(s, 0, 1); this.dirty = true; this.o.onMove(this.s); }
  go(dir) { ACTIVE = this; if ((dir > 0 && this.s >= 1) || (dir < 0 && this.s <= 0)) this.set(dir > 0 ? 0 : 1); this.play = dir; this.lastPlay = dir; this.playTo = null; this.pauseMsg = null; this.dirty = true; }
  pause(msg) { this.play = 0; this.playTo = null; this.pauseMsg = msg || null; this.sT = this.s; this.dirty = true; }
  goTo(s, now) { ACTIVE = this; this.play = 0; this.playTo = null; this.pauseMsg = null; this.sT = clamp(s, 0, 1); if (now) this.set(this.sT); this.dirty = true; }
  nextStop() {
    const dir = this.play || this.lastPlay || 1, s0 = this.s;
    const mk = this.o.stops.map(m => m.s).filter(x => (x - s0) * dir > 0.002).sort((a, b) => dir * (a - b));
    this.go(dir); this.playTo = mk.length ? mk[0] : (dir > 0 ? 1 : 0);
  }
  step(dt) {
    if (this.play) this.sT = this.playTo !== null ? this.playTo : (this.play > 0 ? 1 : 0);
    const near = this.play && this.o.stops.some(m => Math.abs(m.s - this.s) < this.o.slowNear);
    const rate = this.play ? this.speed * (near ? this.o.slowFactor : 1) * this.o.rate : 1.5;   // slow down near each stop
    const prev = this.s, s = approach(prev, this.sT, rate * dt);
    if (s === prev) { if (this.play && s === this.sT) this.pause(this.playTo === null ? 'end' : null); return; }
    let next = s, hit = null;
    if (this.play && this.autoPause && this.playTo === null)
      for (const m of this.o.stops) if (m.s !== prev && (m.s - prev) * (m.s - s) <= 0) { next = m.s; hit = m; break; }
    this.s = next; this.dirty = true; this.o.onMove(next);
    if (hit) this.pause(hit);
    else if (this.play && this.s === this.sT) this.pause(this.playTo === null ? 'end' : (this.o.stops.find(m => Math.abs(m.s - this.s) < 1e-9) || null));
  }
  render() {
    if (!this.dirty) return; this.dirty = false;
    const $ = this.$, f = this.o.fwd ? this.o.fwd() : this.t('fwd'), b = this.o.back ? this.o.back() : this.t('back');
    if ($('fwd').textContent !== f) $('fwd').textContent = f;
    if ($('back').textContent !== b) $('back').textContent = b;
    $('fwd').classList.toggle('on', this.play > 0); $('back').classList.toggle('on', this.play < 0);
    const lab = this.o.label(), lk = lab + TEX.ready; if (this.pathEl.dataset.k !== lk) { this.pathEl.innerHTML = LAB.md(lab); this.pathEl.dataset.k = lk; }
    this.drawScrub();
    const T = k => this.t(k), md = LAB.md;
    let msg;
    if (this.pauseMsg && this.pauseMsg.s !== undefined) msg = `<b>${T('stop')} · ${LAB.mx(this.pauseMsg.tex)}</b>${md(this.pauseMsg.txt())} ${T('explain')}`;
    else if (this.pauseMsg === 'end') msg = `<b>${T('end')}</b>${md(this.o.endTxt ? this.o.endTxt() : T('endTxt'))}`;
    else if (this.play) msg = `<b>${this.play > 0 ? f : b}</b>${this.playTo !== null ? T('toNext') : (this.autoPause ? T('playing') : T('playingNo'))}`;
    else msg = `<b>${T('idle')}</b>${T('idleTxt')}`;
    if (msg !== this.statusKey) { this.statusEl.innerHTML = msg; this.statusKey = msg; }
  }
  drawScrub() {
    const svg = this.svg, W = Math.max(200, Math.round(svg.getBoundingClientRect().width)), H = 46, X0 = 16, x1 = W - X0, X = s => X0 + s * (x1 - X0), y = 30;
    const key = [W, TEX.ready, LAB.lang, this.o.stops.map(m => m.s + m.tex).join(), this.o.segKey || ''].join('|');
    if (key !== this.key) {
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      let s = `<rect x="${X0}" y="${y - 4}" width="${x1 - X0}" height="8" rx="4" fill="var(--line-2)"/>`;
      const n = 200; let start = 0, prev = null;
      for (let i = 0; i <= n; i++) {
        const u = i / n, c = i < n ? this.o.seg(u) : null;
        if (c !== prev) { if (prev) s += `<rect x="${X(start).toFixed(1)}" y="${y - 4}" width="${Math.max(1, X(u) - X(start)).toFixed(1)}" height="8" fill="${prev}" opacity=".85"/>`; start = u; prev = c; }
      }
      for (const m of this.o.stops) s += `<line x1="${X(m.s)}" x2="${X(m.s)}" y1="${y - 10}" y2="${y + 6}" stroke="var(--ink)" stroke-width="1.4"/>` + LAB.tl(X(m.s), y - 13, m.tex, { size: 13, anchor: 'middle', color: 'var(--ink)' });
      const near = e => this.o.stops.some(m => Math.abs(X(m.s) - e) < 40);   // an end label never sits on a marker
      if (!near(X0)) s += LAB.tl(X0, y - 13, this.o.begin || this.t('begin'), { size: 12.5, color: 'var(--muted)' });
      if (!near(x1)) s += LAB.tl(x1, y - 13, this.o.finish || this.t('finish'), { size: 12.5, anchor: 'end', color: 'var(--muted)' });
      this.base = s; this.key = key;
    }
    const col = (this.o.dot || this.o.seg)(this.s);
    svg.innerHTML = this.base + `<circle cx="${X(this.s).toFixed(1)}" cy="${y}" r="8" fill="${col}" stroke="var(--surface)" stroke-width="2.5"/>`;
  }
}
LAB.Transport = Transport;
LAB.relabelTransports = () => TRANSPORTS.forEach(t => t.relabel());
/* keys act on the transport used last: space play/pause, ← → step (Shift: ×5), N next stop, Home start */
document.addEventListener('keydown', e => {
  const tr = ACTIVE; if (!tr) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if (/INPUT|SELECT|TEXTAREA/.test(tag)) return;
  if (e.code === 'Space' && tag !== 'BUTTON') { e.preventDefault(); tr.play ? tr.pause() : tr.go(tr.lastPlay || 1); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tr.goTo(tr.s + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.05 : 0.01)); }
  else if (e.key === 'n' || e.key === 'N') tr.nextStop();
  else if (e.key === 'Home') tr.goTo(0, true);
});
})();
