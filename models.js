'use strict';
// The live models of Marknadsspelet. Each takes its card (#<station>-model) and returns
// { free, idle, set, note, get, chart }: free() is the explore state, set() shows a task, get() is read by
// live challenges. All drawing is plain SVG; all numbers are computed from the same formulas as the tasks.

// ---------- a price–quantity chart kit (price up the side, quantity along the bottom, as in economics) ----------
const niceMax = (v) => { if (v <= 0) return 1; const e = 10 ** Math.floor(Math.log10(v)); for (const m of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (m * e >= v) return m * e; return 10 * e; };
const CW = 400, CH = 280, CL = 46, CR = 14, CT = 26, CB = 40;
const cx = (q, qm) => CL + (CW - CL - CR) * q / qm;
const cy = (p, pm, lo = 0) => CT + (CH - CT - CB) * (1 - (p - lo) / (pm - lo));
function frame(uid, qm, pm, { qstep, pstep, qlab, plab, lo = 0 }) {
  let s = `<defs><clipPath id="${uid}-clip"><rect x="${CL}" y="${CT}" width="${CW - CL - CR}" height="${CH - CT - CB}"/></clipPath>
    <pattern id="${uid}-hatch" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)"><rect width="7" height="7" fill="#eceae4"/><line x1="0" y1="0" x2="0" y2="7" stroke="#8d8a80" stroke-width="2.5"/></pattern></defs>`;
  for (let p = lo; p <= pm + 1e-9; p += pstep) { const y = cy(p, pm, lo); s += `<line class="grid${p === 0 && lo < 0 ? ' zero' : ''}" x1="${CL}" x2="${CW - CR}" y1="${y}" y2="${y}"/><text class="ax" x="${CL - 5}" y="${y}" dy=".35em" text-anchor="end">${fmt(p)}</text>`; }
  for (let q = 0; q <= qm + 1e-9; q += qstep) { const x = cx(q, qm); s += `<line class="grid" x1="${x}" x2="${x}" y1="${CT}" y2="${CH - CB}"/><text class="ax" x="${x}" y="${CH - CB + 15}" text-anchor="middle">${fmt(q)}</text>`; }
  s += `<line class="axis" x1="${CL}" x2="${CL}" y1="${CT}" y2="${CH - CB}"/><line class="axis" x1="${CL}" x2="${CW - CR}" y1="${cy(Math.max(lo, 0), pm, lo)}" y2="${cy(Math.max(lo, 0), pm, lo)}"/>`;
  s += `<text class="axt" x="4" y="14">${plab}</text><text class="axt" x="${CW - CR}" y="${CH - 4}" text-anchor="end">${qlab}</text>`;
  return s;
}
// a straight curve Q = k + m·P drawn over all prices, clipped to the chart
function curve(uid, k, m, qm, pm, cls) {
  const P0 = -pm, P1 = 2 * pm;
  return `<line class="${cls}" clip-path="url(#${uid}-clip)" x1="${cx(k + m * P0, qm)}" y1="${cy(P0, pm)}" x2="${cx(k + m * P1, qm)}" y2="${cy(P1, pm)}"/>`;
}
// a curve's name: 'top' at its upper end (demand to the right of it, supply to the left), 'low' under the
// lower end of a falling demand curve (so the two names never meet at the top)
function curveTag(k, m, qm, pm, text, cls, mode) {
  let P = mode === 'low' ? pm * 0.1 : pm * 0.9, Q = k + m * P;
  if (Q < qm * 0.04) { Q = qm * 0.04; P = (Q - k) / m; }
  if (Q > qm * 0.96) { Q = qm * 0.96; P = (Q - k) / m; }
  const x = cx(Q, qm), y = cy(P, pm);
  if (mode === 'low') return `<text class="tag ${cls}" x="${x - 4}" y="${y + 18}" text-anchor="end">${text}</text>`;
  return `<text class="tag ${cls}" x="${x + (m < 0 ? 8 : -8)}" y="${y}" dy=".35em" text-anchor="${m < 0 ? 'start' : 'end'}">${text}</text>`;
}
const dot = (x, y, cls = 'eq') => `<circle class="${cls}" cx="${x}" cy="${y}" r="6"/>`;
const halo = (x, y, t, anchor = 'start', cls = 'val') => `<text class="${cls} haloed" x="${x}" y="${y}" text-anchor="${anchor}">${t}</text>`;

// =========================================================================================
// The market: supply and demand, with shifts and a test price (station 1)
// =========================================================================================
const GLASS = { a: 600, b: 10, c: -150, d: 15, qm: 800, pm: 60, qstep: 200, pstep: 10, item: 'glassar', per: 'per dag', title: 'Glass vid stranden' };
const EVENTS = [
  { k: 'heat', t: '☀ Värmebölja', dS: 150, sS: 0 },
  { k: 'rain', t: '☂ Regnvecka', dS: -150, sS: 0 },
  { k: 'cost', t: '↑ Grädden blir dyrare', dS: 0, sS: -150 },
  { k: 'kiosk', t: '+ Ny kiosk öppnar', dS: 0, sS: 100 },
];
function MarketModel(el) {
  const body = el.querySelector('.mbody'), uid = el.id;
  body.innerHTML = `<p class="tlabel mtitle"></p><div class="chartwrap"><svg class="chart" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="Utbud och efterfrågan: pris uppåt, antal åt höger"></svg></div>
    <div class="legend"><span><i class="sw line dem"></i>Efterfrågan</span><span><i class="sw line sup"></i>Utbud</span><span><i class="sw line test"></i>Testpris</span><span class="ghostkey" hidden><i class="sw line ghost"></i>Före ändringen</span></div>
    <p class="summary" aria-live="polite"></p>
    <div class="chips events">${EVENTS.map((e) => `<button type="button" class="chip ev" data-ev="${e.k}">${e.t}</button>`).join('')}<button type="button" class="chip reset" aria-label="Nollställ marknaden">↺ Nollställ</button></div>
    <div class="ctls"></div><p class="mnote"></p>`;
  const svg = body.querySelector('svg'), sum = body.querySelector('.summary'), note = body.querySelector('.mnote');
  let cur = { ...GLASS }, locked = [];
  const C = controls(body.querySelector('.ctls'), [
    { k: 'dS', label: 'Efterfrågan flyttas', min: -200, max: 200, step: 50, fmt: (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} st vid varje pris` : 'ingen ändring') },
    { k: 'sS', label: 'Utbudet flyttas', min: -200, max: 200, step: 50, fmt: (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} st vid varje pris` : 'ingen ändring') },
    { k: 'price', label: 'Testpris', min: 0, max: 60, step: 2, fmt: (v) => kr(v) },
  ], draw);
  const eq = (s) => { const P = (cur.a + s.dS - cur.c - s.sS) / (cur.b + cur.d); return { P, Q: cur.a + s.dS - cur.b * P }; };
  function draw() {
    const s = C.get(), { a, b, c, d, qm, pm } = cur, E = eq(s), E0 = eq({ dS: 0, sS: 0 });
    const shifted = s.dS || s.sS;
    let g = frame(uid, qm, pm, { qstep: cur.qstep, pstep: cur.pstep, plab: 'Pris (kr)', qlab: `Antal ${cur.item} ${cur.per}` });
    if (shifted) g += curve(uid, a, -b, qm, pm, 'cv ghost') + curve(uid, c, d, qm, pm, 'cv ghost');
    g += curve(uid, a + s.dS, -b, qm, pm, 'cv dem') + curve(uid, c + s.sS, d, qm, pm, 'cv sup');
    g += curveTag(a + s.dS, -b, qm, pm, 'Efterfrågan', 'dem', 'low') + curveTag(c + s.sS, d, qm, pm, 'Utbud', 'sup', 'top');
    // the test price: how much buyers want and sellers offer, and the gap between them
    const p = s.price, qd = Math.max(0, a + s.dS - b * p), qs = Math.max(0, c + s.sS + d * p), yp = cy(p, pm);
    g += `<line class="testline" x1="${CL}" x2="${CW - CR}" y1="${yp}" y2="${yp}"/>`;
    if (Math.abs(qd - qs) > 0.5) {
      const x1 = cx(Math.min(qd, qs, qm), qm), x2 = cx(Math.min(Math.max(qd, qs), qm), qm);
      g += `<line class="gap ${qd > qs ? 'short' : 'over'}" x1="${x1}" x2="${x2}" y1="${yp}" y2="${yp}"/>`;
      g += halo((x1 + x2) / 2, yp + (qd > qs ? (p < pm * 0.15 ? -8 : 20) : (p > pm * 0.85 ? 20 : -8)), `${qd > qs ? 'brist' : 'överskott'} ${fmt(Math.round(Math.abs(qd - qs)))}`, 'middle', `val ${qd > qs ? 'shortt' : 'overt'}`);
    }
    const ex = cx(E.Q, qm), ey = cy(E.P, pm);
    if (shifted) g += dot(cx(E0.Q, qm), cy(E0.P, pm), 'eq old');
    g += `<line class="drop" x1="${ex}" x2="${ex}" y1="${ey}" y2="${CH - CB}"/><line class="drop" x1="${CL}" x2="${ex}" y1="${ey}" y2="${ey}"/>` + dot(ex, ey);
    g += halo(ex + 9, ey + (E.P > pm * 0.75 ? 20 : -10), `${nd(E.P, 1)} kr · ${fmt(Math.round(E.Q))} st`, ex > CW * 0.62 ? 'end' : 'start');
    svg.innerHTML = g;
    body.querySelector('.ghostkey').hidden = !shifted;
    const gap = Math.round(qd - qs);
    sum.innerHTML = `<b>Jämvikt:</b> ${nd(E.P, 1)} kr och ${fmt(Math.round(E.Q))} ${cur.item} ${cur.per}${shifted ? ` (före: ${nd(E0.P, 1)} kr och ${fmt(Math.round(E0.Q))})` : ''}.`
      + `<br><b>Vid ${kr(p)}</b> vill köparna ha ${fmt(Math.round(qd))} och säljarna erbjuder ${fmt(Math.round(qs))}: ${gap > 0 ? `<b>brist på ${fmt(gap)}</b> – det tar slut, köer, priset pressas upp.` : gap < 0 ? `<b>överskott på ${fmt(-gap)}</b> – det blir över, säljarna sänker priset.` : '<b>det går jämnt ut</b> – det är jämviktspriset.'}`;
  }
  body.querySelector('.events').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || locked.length) return;
    if (b.classList.contains('reset')) { C.set({ dS: 0, sS: 0 }); draw(); return; }
    const ev = EVENTS.find((x) => x.k === b.dataset.ev); const s = C.get();
    const cl = (v) => Math.max(-200, Math.min(200, v));
    C.set({ dS: cl(s.dS + ev.dS), sS: cl(s.sS + ev.sS) }); G.tone(ev.dS + ev.sS > 0 ? 620 : 420, 0.07, 0.1); draw();
  });
  const title = () => { body.querySelector('.mtitle').textContent = `${cur.title} – ${cur.item} ${cur.per}`; };
  const lockEv = (on) => body.querySelectorAll('.events button').forEach((b) => { b.disabled = on; });
  return {
    free() { el.classList.remove('idle'); cur = { ...GLASS }; locked = []; C.lock([]); lockEv(false); C.set({ dS: 0, sS: 0, price: 40 }); title(); draw(); note.textContent = 'Tryck på en händelse eller dra i reglagen. Den gröna punkten är jämvikten, där köparna vill köpa lika många som säljarna vill sälja.'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(stt, { lock = [], curve: cv = null } = {}) { el.classList.remove('idle'); cur = { ...GLASS, ...(cv || {}) }; locked = lock; C.lock(lock); lockEv(lock.length > 0); C.set({ dS: 0, sS: 0, price: Math.round(eq({ dS: 0, sS: 0 }).P / 2) * 2, ...stt }); title(); draw(); note.textContent = lock.length ? 'Du kan ändra de reglage som inte är låsta.' : ''; },
    note(t) { note.textContent = t; },
    get() { const s = C.get(); return { ...s, ...eq(s) }; },
    chart: () => body.querySelector('.chartwrap'),
  };
}

// =========================================================================================
// Taxes and subsidies: a tax per item drives a wedge between what buyers pay and sellers get (station 2)
// The curves turn around the old equilibrium (30 kr, 300 st): Qd = 300 − b(P − 30), Qs = 300 + d(P − 30).
// =========================================================================================
const T0 = { P: 30, Q: 300 };
function taxOutcome(t, b, d) {
  let Q = T0.Q - b * d * t / (b + d), Pb = T0.P + d * t / (b + d);
  if (Q < 0) { Q = 0; Pb = T0.P + T0.Q / b; }
  return { Q, Pb, Ps: Pb - t, rev: t * Q, dwl: Math.abs(t) * Math.abs(T0.Q - Q) / 2, buyerShare: d / (b + d) };
}
function TaxModel(el) {
  const body = el.querySelector('.mbody'), uid = el.id;
  body.innerHTML = `<p class="tlabel">En vara på en marknad – styck per dag</p><div class="chartwrap"><svg class="chart" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="Skatt eller bidrag i ett diagram med utbud och efterfrågan"></svg></div>
    <div class="legend"><span><i class="sw line dem"></i>Efterfrågan</span><span><i class="sw line sup"></i>Utbud</span><span><i class="sw line sup dash"></i>Utbud med skatt</span><span><i class="sw tax"></i><span class="revkey">Skatt till staten</span></span><span><i class="sw hatchsw"></i>Förlorad handel</span></div>
    <p class="summary" aria-live="polite"></p><div class="ctls"></div><p class="mnote"></p>`;
  const svg = body.querySelector('svg'), sum = body.querySelector('.summary'), note = body.querySelector('.mnote');
  const C = controls(body.querySelector('.ctls'), [
    { k: 't', label: 'Skatt per styck (minus = bidrag)', min: -15, max: 45, step: 1, fmt: (v) => (v > 0 ? `skatt ${kr(v)}` : v < 0 ? `bidrag ${kr(-v)}` : 'ingen') },
    { k: 'b', label: 'Köparna: så många färre per krona dyrare', min: 5, max: 40, step: 5, fmt: (v) => `${v} st` },
    { k: 'd', label: 'Säljarna: så många fler per krona mer', min: 5, max: 40, step: 5, fmt: (v) => `${v} st` },
  ], draw);
  const qm = 600, pm = 60;
  function draw() {
    const { t, b, d } = C.get(), o = taxOutcome(t, b, d);
    let g = frame(uid, qm, pm, { qstep: 100, pstep: 10, plab: 'Pris (kr)', qlab: 'Styck per dag' });
    const xq = cx(o.Q, qm), yb = cy(o.Pb, pm), ys = cy(o.Ps, pm), x0 = cx(T0.Q, qm), y0 = cy(T0.P, pm);
    if (t && o.Q > 0) {
      g += `<rect class="taxrect" x="${CL}" y="${Math.min(yb, ys)}" width="${xq - CL}" height="${Math.abs(ys - yb)}"/>`;
      g += `<polygon fill="url(#${uid}-hatch)" class="dwl" points="${xq},${yb} ${xq},${ys} ${x0},${y0}"/>`;
    }
    g += curve(uid, T0.Q + b * T0.P, -b, qm, pm, 'cv dem') + curve(uid, T0.Q - d * T0.P, d, qm, pm, 'cv sup');
    if (t) g += curve(uid, T0.Q - d * (T0.P + t), d, qm, pm, 'cv sup shifted');
    g += curveTag(T0.Q + b * T0.P, -b, qm, pm, 'Efterfrågan', 'dem', 'low') + curveTag(T0.Q - d * T0.P, d, qm, pm, 'Utbud', 'sup', 'top');
    g += dot(x0, y0, t ? 'eq old' : 'eq');
    if (t) {
      g += `<line class="wedge" x1="${xq}" x2="${xq}" y1="${yb}" y2="${ys}"/>` + dot(xq, yb, 'eq buy') + dot(xq, ys, 'eq sell');
      g += halo(xq - 9, yb + (t > 0 ? -8 : 18), `köparna ${nd(o.Pb, 1)} kr`, 'end', 'val dem') + halo(xq - 9, ys + (t > 0 ? 18 : -8), `säljarna ${nd(o.Ps, 1)} kr`, 'end', 'val sup');
    }
    svg.innerHTML = g;
    body.querySelector('.revkey').textContent = t < 0 ? 'Bidrag från staten' : 'Skatt till staten';
    sum.innerHTML = !t ? `Utan skatt: ${kr(T0.P)} styck och ${fmt(T0.Q)} sålda per dag. Lägg på en skatt eller ett bidrag.`
      : o.Q <= 0 ? `Skatten på ${kr(t)} är så hög att <b>ingen handel blir av</b> – och staten får in 0 kr.`
        : `Köparna betalar <b>${nd(o.Pb, 1)} kr</b> (${o.Pb >= T0.P ? '+' : '−'}${nd(Math.abs(o.Pb - T0.P), 1)}), säljarna får <b>${nd(o.Ps, 1)} kr</b> (${o.Ps >= T0.P ? '+' : '−'}${nd(Math.abs(o.Ps - T0.P), 1)}). Antal: <b>${fmt(Math.round(o.Q))}</b> per dag.`
          + `<br>${t > 0 ? `Staten får in ${nd(t, 0)} · ${fmt(Math.round(o.Q))} = <b>${kr(o.rev)}</b> per dag.` : `Bidraget kostar staten ${nd(-t, 0)} · ${fmt(Math.round(o.Q))} = <b>${kr(-o.rev)}</b> per dag.`} Köparna märker ${nd(100 * o.buyerShare, 0)} % av ${t > 0 ? 'skatten' : 'bidraget'}, säljarna ${nd(100 - 100 * o.buyerShare, 0)} %.`;
  }
  return {
    free() { el.classList.remove('idle'); C.lock([]); C.set({ t: 0, b: 20, d: 10 }); draw(); note.textContent = 'Säljarna betalar in skatten. Lila ytan är statens pengar, den randiga triangeln är köp som aldrig blir av.'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(stt, { lock = [] } = {}) { el.classList.remove('idle'); C.set({ t: 0, b: 20, d: 10, ...stt }); C.lock(lock); draw(); note.textContent = lock.length ? 'Du kan ändra de reglage som inte är låsta.' : ''; },
    note(t) { note.textContent = t; },
    get() { const s = C.get(); return { ...s, ...taxOutcome(s.t, s.b, s.d) }; },
    chart: () => body.querySelector('.chartwrap'),
  };
}

// =========================================================================================
// Monopoly: the only ferry to an island chooses its price (station 3). Q = a − b·P, cost c per trip, fixed F a day.
// =========================================================================================
const FERRY = { a: 600, b: 10 };
const monoProfit = (P, c, F, a = FERRY.a, b = FERRY.b) => (P - c) * Math.max(0, a - b * P) - F;
function MonoModel(el) {
  const body = el.querySelector('.mbody'), uid = el.id;
  body.innerHTML = `<p class="tlabel">Färjan till ön – du är ensam om att köra</p><div class="chartwrap"><svg class="chart" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="Efterfrågan på resor, kostnaden per resa och vinsten"></svg></div>
    <div class="legend"><span><i class="sw line dem"></i>Efterfrågan</span><span><i class="sw line cost"></i>Kostnad per resa</span><span><i class="sw profit"></i>Pris minus kostnad, gånger antal</span></div>
    <p class="summary" aria-live="polite"></p>
    <p class="tlabel">Vinsten vid olika priser</p><div class="chartwrap"><svg class="chart small" viewBox="0 0 ${CW} 170" role="img" aria-label="Vinsten som funktion av priset"></svg></div>
    <div class="row tools"><button type="button" class="chip tog comp" aria-pressed="false">Jämför med konkurrens</button></div>
    <div class="ctls"></div><p class="mnote"></p>`;
  const [svg, svg2] = body.querySelectorAll('svg'), sum = body.querySelector('.summary'), note = body.querySelector('.mnote'), compBtn = body.querySelector('.comp');
  let comp = false, cur = { ...FERRY };
  const C = controls(body.querySelector('.ctls'), [
    { k: 'price', label: 'Ditt pris per resa', min: 0, max: 60, step: 1, fmt: (v) => kr(v) },
    { k: 'c', label: 'Kostnad per resenär', min: 0, max: 40, step: 2, fmt: (v) => kr(v) },
    { k: 'F', label: 'Fasta kostnader per dag', min: 0, max: 6000, step: 500, fmt: (v) => kr(v) },
  ], draw);
  const qm = 600, pm = 60;
  function draw() {
    const { price: P, c, F } = C.get(), { a, b } = cur, Q = Math.max(0, a - b * P), pr = monoProfit(P, c, F, a, b);
    let g = frame(uid, qm, pm, { qstep: 100, pstep: 10, plab: 'Pris (kr)', qlab: 'Resenärer per dag' });
    const xq = cx(Q, qm), yP = cy(P, pm), yc = cy(c, pm);
    if (Q > 0 && P !== c) g += `<rect class="${P > c ? 'profitrect' : 'lossrect'}" x="${CL}" y="${Math.min(yP, yc)}" width="${xq - CL}" height="${Math.abs(yc - yP)}"/>`;
    g += curve(uid, a, -b, qm, pm, 'cv dem') + `<line class="cv cost" x1="${CL}" x2="${CW - CR}" y1="${yc}" y2="${yc}"/>`;
    g += curveTag(a, -b, qm, pm, 'Efterfrågan', 'dem', 'top');
    if (comp) { const qc = Math.max(0, a - b * c), xc = cx(qc, qm); g += dot(xc, yc, 'eq comp') + halo(xc - 8, yc - 10, `konkurrens: ${kr(c)} · ${fmt(qc)} st`, 'end', 'val'); }
    g += `<line class="drop" x1="${xq}" x2="${xq}" y1="${yP}" y2="${CH - CB}"/>` + dot(xq, yP, 'eq you');
    g += halo(Math.min(xq + 9, CW - 150), yP - 10, `du: ${kr(P)} · ${fmt(Q)} st`, 'start');
    svg.innerHTML = g;
    // the profit curve: price along the bottom, profit up
    const lo = -Math.max(F, 1000), best = (a / b + c) / 2, hiV = Math.max(1000, monoProfit(best, c, F, a, b)), hi = niceMax(hiV), H2 = 170, T2 = 10, B2 = 26;
    const y2 = (v) => T2 + (H2 - T2 - B2) * (1 - (Math.max(lo, v) - lo) / (hi - lo)), x2 = (p) => CL + (CW - CL - CR) * p / pm;
    let h = `<line class="grid zero" x1="${CL}" x2="${CW - CR}" y1="${y2(0)}" y2="${y2(0)}"/><text class="ax" x="${CL - 5}" y="${y2(0)}" dy=".35em" text-anchor="end">0</text><text class="ax" x="${CL - 5}" y="${y2(hi)}" dy=".35em" text-anchor="end">${fmt(hi)}</text><text class="ax" x="${CL - 5}" y="${y2(lo)}" dy=".35em" text-anchor="end">−${fmt(-lo)}</text>`;
    for (let p = 0; p <= pm; p += 10) h += `<text class="ax" x="${x2(p)}" y="${H2 - 8}" text-anchor="middle">${p} kr</text>`;
    const pts = []; for (let p = 0; p <= pm; p += 0.5) pts.push(`${x2(p)},${y2(monoProfit(p, c, F, a, b))}`);
    h += `<polyline class="pline acc" points="${pts.join(' ')}"/>` + dot(x2(P), y2(pr), 'eq you');
    svg2.innerHTML = h;
    sum.innerHTML = `Pris <b>${kr(P)}</b> → <b>${fmt(Q)}</b> resenärer per dag. Intäkt ${fmt(P * Q)} kr − kostnad per resenär ${fmt(c * Q)} kr − fasta ${fmt(F)} kr = <b>${pr >= 0 ? 'vinst' : 'förlust'} ${kr(Math.abs(pr))}</b> per dag.`
      + (comp ? `<br>Med konkurrens pressas priset ner mot kostnaden: ${kr(c)} och ${fmt(Math.max(0, a - b * c))} resenärer.` : '');
  }
  compBtn.addEventListener('click', () => { comp = !comp; compBtn.setAttribute('aria-pressed', String(comp)); draw(); });
  return {
    free() { el.classList.remove('idle'); cur = { ...FERRY }; comp = false; compBtn.setAttribute('aria-pressed', 'false'); C.lock([]); C.set({ price: 50, c: 10, F: 2000 }); draw(); note.textContent = 'Dra i priset och se vinstkurvan. Var är toppen? Vad händer med toppen om kostnaderna ändras?'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(stt, { lock = [] } = {}) { el.classList.remove('idle'); cur = { ...FERRY }; comp = !!stt.comp; compBtn.setAttribute('aria-pressed', String(comp)); C.set({ price: 40, c: 10, F: 2000, ...stt }); C.lock(lock); draw(); note.textContent = lock.length ? 'Du kan ändra de reglage som inte är låsta.' : ''; },
    note(t) { note.textContent = t; },
    get() { const s = C.get(); return { ...s, Q: Math.max(0, cur.a - cur.b * s.price), profit: monoProfit(s.price, s.c, s.F) }; },
    chart: () => body.querySelector('.chartwrap'),
  };
}

// =========================================================================================
// The prisoner's dilemma: two cafés, ten weeks, high or low prices (station 4)
// =========================================================================================
const PD = { R: 3, T: 5, S: 0, P: 1 };                 // both high, you low alone, you high alone, both low
const pay = (me, them, M = PD) => (me === 'C' ? (them === 'C' ? M.R : M.S) : (them === 'C' ? M.T : M.P));
const OPP = {
  tft: { name: 'Härmaren', how: 'börjar med högt pris och gör sedan det du gjorde förra veckan' },
  grim: { name: 'Långsint', how: 'har högt pris tills du sänker en enda gång – sedan lågt pris resten av tiden' },
  nice: { name: 'Alltid snäll', how: 'har alltid högt pris' },
  mean: { name: 'Alltid hård', how: 'sänker alltid priset' },
  rnd: { name: 'Slumpen', how: 'singlar slant varje vecka' },
};
function oppMove(k, mine) {
  if (k === 'nice') return 'C';
  if (k === 'mean') return 'D';
  if (k === 'rnd') return Math.random() < 0.5 ? 'C' : 'D';
  if (k === 'tft') return mine.length ? mine[mine.length - 1] : 'C';
  return mine.includes('D') ? 'D' : 'C';
}
const WEEKS = 10;
const matrixHTML = (M = PD, hl = null) => `<table class="matrix" aria-label="Vinsttabell: din vinst och rivalens vinst i tusental kronor">
  <tr><th></th><th>Rivalen: högt pris</th><th>Rivalen: sänker</th></tr>
  <tr><th>Du: högt pris</th><td class="${hl === 'CC' ? 'hl' : ''}"><b>${M.R}</b> · ${M.R}</td><td class="${hl === 'CD' ? 'hl' : ''}"><b>${M.S}</b> · ${M.T}</td></tr>
  <tr><th>Du: sänker</th><td class="${hl === 'DC' ? 'hl' : ''}"><b>${M.T}</b> · ${M.S}</td><td class="${hl === 'DD' ? 'hl' : ''}"><b>${M.P}</b> · ${M.P}</td></tr></table>`;
function GameModel(el) {
  const body = el.querySelector('.mbody');
  body.innerHTML = `<p class="tlabel">Två kaféer på samma gata – vinst per vecka i tusental kronor (<b>din</b> · rivalens)</p><div class="mat"></div>
    <div class="chips opps">${Object.entries(OPP).map(([k, o]) => `<button type="button" class="chip tog opp" data-o="${k}" aria-pressed="false">${o.name}</button>`).join('')}</div>
    <p class="oppinfo"></p>
    <div class="row moves"><button type="button" class="secondary mv" data-m="C">▲ Behåll högt pris</button><button type="button" class="primary mv" data-m="D">▼ Sänk priset</button></div>
    <div class="weeks" aria-live="polite"></div><p class="summary"></p>
    <div class="row tools"><button type="button" class="chip again">↺ Ny match</button></div><p class="mnote"></p>`;
  const note = body.querySelector('.mnote'), sum = body.querySelector('.summary');
  let opp = 'tft', mine = [], theirs = [], locked = false, M = PD;
  function draw() {
    const last = mine.length ? mine[mine.length - 1] + theirs[theirs.length - 1] : null;
    body.querySelector('.mat').innerHTML = matrixHTML(M, last);
    body.querySelectorAll('.opp').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.o === opp)); b.disabled = locked; });
    body.querySelector('.oppinfo').innerHTML = `<b>${OPP[opp].name}</b> ${OPP[opp].how}.`;
    let me = 0, them = 0, cells = '';
    for (let w = 0; w < WEEKS; w++) {
      if (w < mine.length) { const a = pay(mine[w], theirs[w], M), b = pay(theirs[w], mine[w], M); me += a; them += b;
        cells += `<div class="wk"><span class="wn">v${w + 1}</span><span class="${mine[w]}">${mine[w] === 'C' ? '▲' : '▼'} ${a}</span><span class="${theirs[w]} them">${theirs[w] === 'C' ? '▲' : '▼'} ${b}</span></div>`;
      } else cells += `<div class="wk todo"><span class="wn">v${w + 1}</span><span>·</span><span>·</span></div>`;
    }
    body.querySelector('.weeks').innerHTML = `<div class="wk head"><span class="wn"></span><span>du</span><span>rival</span></div>${cells}`;
    body.querySelectorAll('.mv').forEach((b) => { b.disabled = mine.length >= WEEKS; });
    sum.innerHTML = mine.length ? `Efter ${mine.length} ${mine.length === 1 ? 'vecka' : 'veckor'}: <b>du ${me}</b>, rivalen ${them}, tillsammans ${me + them} (tusental kronor).${mine.length >= WEEKS ? ' Matchen är slut.' : ''}` : 'Välj högt eller lågt pris för vecka 1. Rivalen väljer samtidigt.';
    return { me, them };
  }
  body.querySelector('.moves').addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]'); if (!b || mine.length >= WEEKS) return;
    const t = oppMove(opp, mine); mine.push(b.dataset.m); theirs.push(t); G.tone(b.dataset.m === 'C' ? 620 : 380, 0.07, 0.1); draw();
  });
  body.querySelector('.opps').addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (!b || locked) return; opp = b.dataset.o; mine = []; theirs = []; draw(); });
  body.querySelector('.again').addEventListener('click', () => { mine = []; theirs = []; draw(); });
  return {
    free() { el.classList.remove('idle'); locked = false; M = PD; opp = 'tft'; mine = []; theirs = []; draw(); note.textContent = 'Spela tio veckor mot olika rivaler. Vilken plan ger dig mest – och vilken ger er mest tillsammans?'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(stt = {}, { lock = false } = {}) { el.classList.remove('idle'); locked = lock; M = stt.M || PD; opp = stt.opp || opp; mine = [...(stt.mine || [])]; theirs = []; for (let i = 0; i < mine.length; i++) theirs.push(oppMove(opp, mine.slice(0, i))); draw(); note.textContent = ''; },
    note(t) { note.textContent = t; },
    get() { const { me, them } = draw(); return { opp, n: mine.length, me, them, mine: [...mine] }; },
    chart: () => body.querySelector('.mat'),
  };
}

// =========================================================================================
// The circular flow and the multiplier: an order from the state goes round and round (station 5)
// =========================================================================================
function flowRounds(I, c, t, n = 60) { const r = []; let y = I; for (let k = 0; k < n; k++) { r.push(y); y *= (c / 100) * (1 - t / 100); } return r; }
const flowTotal = (I, c, t) => I / (1 - (c / 100) * (1 - t / 100));
function FlowModel(el) {
  const body = el.querySelector('.mbody'), uid = el.id;
  body.innerHTML = `<p class="tlabel">Kretsloppet – vart pengarna går första rundan (miljoner kronor)</p><div class="chartwrap"><svg class="chart flow" viewBox="0 0 400 250" role="img" aria-label="Kretsloppet mellan hushåll, företag, staten och banken"></svg></div>
    <p class="tlabel">Inkomsterna runda för runda</p><div class="chartwrap"><svg class="chart small" viewBox="0 0 ${CW} 170" role="img" aria-label="Inkomsterna i varje runda"></svg></div>
    <p class="summary" aria-live="polite"></p><div class="ctls"></div><p class="mnote"></p>`;
  const [svg, svg2] = body.querySelectorAll('svg'), sum = body.querySelector('.summary'), note = body.querySelector('.mnote');
  const C = controls(body.querySelector('.ctls'), [
    { k: 'I', label: 'Statens beställning', min: 10, max: 200, step: 10, fmt: (v) => `${v} Mkr` },
    { k: 'c', label: 'Köp: andel av det som är kvar', min: 50, max: 90, step: 5, fmt: (v) => pct(v) },
    { k: 't', label: 'Skatt på inkomsten', min: 0, max: 50, step: 5, fmt: (v) => pct(v) },
  ], draw);
  const box = (x, y, w, t, cls) => `<rect class="node ${cls}" x="${x}" y="${y}" width="${w}" height="40" rx="10"/><text class="nodet" x="${x + w / 2}" y="${y + 20}" dy=".35em" text-anchor="middle">${t}</text>`;
  const arrow = (x1, y1, x2, y2, v, I, label, lx, ly, cls = '', anchor = 'middle') => `<line class="flowl ${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${v === null ? 2.5 : 2 + 9 * v / I}" marker-end="url(#${uid}-arr)"/>`
    + `<text class="flowt haloed" x="${lx}" y="${ly}" text-anchor="${anchor}">${label}${v === null ? '' : ` ${nd(v, 1)}`}</text>`;
  function draw() {
    const { I, c, t } = C.get(), tax = I * t / 100, keep = I - tax, buy = keep * c / 100, save = keep - buy;
    let g = `<defs><marker id="${uid}-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="arrhead"/></marker></defs>`;
    g += box(150, 6, 100, 'Staten', 'st') + box(6, 104, 104, 'Hushållen', 'hh') + box(290, 104, 104, 'Företagen', 'fo') + box(150, 202, 100, 'Banken', 'ba');
    g += arrow(250, 30, 330, 100, I, I, 'Beställning', 300, 50, 'inj', 'start');
    g += arrow(288, 114, 114, 114, I, I, 'Löner', 200, 106);
    g += arrow(112, 136, 286, 136, buy, I, 'Köp', 200, 158);
    g += arrow(70, 102, 146, 34, tax, I, 'Skatt', 96, 52, 'leak', 'end');
    g += arrow(70, 146, 146, 214, save, I, 'Sparande', 96, 196, 'leak', 'end');
    g += arrow(252, 220, 330, 148, null, I, 'Lån', 300, 206, 'dash', 'start');
    svg.innerHTML = g;
    const rs = flowRounds(I, c, t, 10), Y = flowTotal(I, c, t), H2 = 170, T2 = 12, B2 = 26, ymax = niceMax(I);
    const bw = (CW - CL - CR) / 11, y2 = (v) => T2 + (H2 - T2 - B2) * (1 - v / ymax);
    let h = '';
    for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; h += `<line class="grid" x1="${CL}" x2="${CW - CR}" y1="${y2(v)}" y2="${y2(v)}"/><text class="ax" x="${CL - 5}" y="${y2(v)}" dy=".35em" text-anchor="end">${fmt(v)}</text>`; }
    rs.forEach((v, k) => { h += `<rect class="own" x="${CL + k * bw + 3}" y="${y2(v)}" width="${bw - 6}" height="${y2(0) - y2(v)}" rx="2"/><text class="ax" x="${CL + (k + 0.5) * bw}" y="${H2 - 8}" text-anchor="middle">${k + 1}</text>`; });
    const rest = Y - rs.reduce((a, b) => a + b, 0);
    h += `<text class="ax" x="${CL + 10.5 * bw}" y="${H2 - 8}" text-anchor="middle">…</text><text class="val" x="${CL + 10.5 * bw}" y="${y2(0) - 6}" text-anchor="middle">+${nd(rest, 0)}</text>`;
    svg2.innerHTML = h;
    sum.innerHTML = `Av varje inkomst blir ${100 - t} % kvar efter skatt, och hushållen handlar för ${c} % av det. Nästa runda blir därför <b>${nd(c / 100 * (1 - t / 100), 3)}</b> av den förra. Alla rundor tillsammans: <b>${nd(Y, 1)} Mkr</b> i inkomster – ${nd(Y / I, 2)} gånger beställningen.`
      + `<br>Totalt till staten i skatt: ${nd(Y * t / 100, 1)} Mkr. Totalt sparat: ${nd(Y * (1 - t / 100) * (1 - c / 100), 1)} Mkr.`;
  }
  return {
    free() { el.classList.remove('idle'); C.lock([]); C.set({ I: 100, c: 80, t: 0 }); draw(); note.textContent = 'Staten beställer något av företagen, som betalar löner. Hushållen skattar, sparar och handlar – och det de handlar för blir nya löner i nästa runda.'; },
    idle() { el.classList.add('idle'); note.textContent = 'Modellen vilar medan du tänker. Efter svaret visar den uppgiften.'; },
    set(stt, { lock = [] } = {}) { el.classList.remove('idle'); C.set({ I: 100, c: 80, t: 0, ...stt }); C.lock(lock); draw(); note.textContent = lock.length ? 'Du kan ändra de reglage som inte är låsta.' : ''; },
    note(t) { note.textContent = t; },
    get() { const s = C.get(); return { ...s, Y: flowTotal(s.I, s.c, s.t) }; },
    chart: () => body.querySelector('.chartwrap'),
  };
}
