'use strict';
// Marknadsspelet – market economics for the most able pupils in åk 7–9: supply and demand, taxes and
// subsidies, competition and monopoly, game theory (the prisoner's dilemma) and the circular flow.
// core.js (stations, stars, sound, result) stays as it is. This file is the engine: levels (Nivå 1–3 and
// Kluring), hints in three steps, repetition of missed tasks and a live model per station. The models and
// the tasks live in models.js and tasks.js. Every number shown is computed, so answers and explanations agree.

// ---------- numbers ----------
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const nd = (x, d = 2) => { const r = Math.round(x * 10 ** d) / 10 ** d; return (Object.is(r, -0) ? 0 : r).toLocaleString('sv-SE', { maximumFractionDigits: d }); };
const kr = (x, d = 0) => `${nd(x, d)} kr`;
const st = (x) => `${nd(x, 0)} st`;
const pct = (x, d = 0) => `${nd(x, d)} %`;

// ---------- levels ----------
const LV = [null, ['Nivå 1', 'åk 7'], ['Nivå 2', 'åk 8'], ['Nivå 3', 'åk 9'], ['Kluring', 'gymnasiet']];
const lvName = (l) => `${LV[l][0]} · ${LV[l][1]}`;

// ---------- the number pad (touch first; digits, comma, minus, Backspace and Enter work on a keyboard too) ----------
let activePad = null;
document.addEventListener('keydown', (e) => {
  if (!activePad || activePad.off || !activePad.host.isConnected) return;
  if (/^[0-9]$/.test(e.key)) activePad.press(e.key);
  else if (e.key === ',' || e.key === '.') activePad.press(',');
  else if (e.key === '-') activePad.press('-');
  else if (e.key === 'Backspace') activePad.press('del');
  else if (e.key === 'Enter') { e.preventDefault(); activePad.press('ok'); }
});
function numpad(host, { onSubmit, comma = false, minus = false, unit = '', maxLen = 8 }) {
  let val = '', neg = false;
  const extra = (comma ? '<button type="button" class="key" data-k="," aria-label="Decimalkomma">,</button>' : '') + (minus ? '<button type="button" class="key" data-k="-" aria-label="Minus">±</button>' : '');
  host.innerHTML = `<div class="pad"><div class="padrow"><output class="padout">?</output><span class="unit">${unit}</span>${extra}</div>
    <div class="keys">${['1', '2', '3', '4', '5', 'del', '6', '7', '8', '9', '0', 'ok'].map((k) => `<button type="button" class="key${k === 'ok' ? ' ok' : ''}" data-k="${k}" aria-label="${k === 'del' ? 'Sudda' : k === 'ok' ? 'Svara' : k}">${k === 'del' ? '⌫' : k === 'ok' ? 'Svara' : k}</button>`).join('')}</div></div>`;
  const out = host.querySelector('.padout');
  const show = () => {
    if (!val) { out.textContent = neg ? '−?' : '?'; return; }
    const [a, b] = val.split(','); const int = a === '' ? '0' : (+a).toLocaleString('sv-SE');
    out.textContent = (neg ? '−' : '') + int + (b !== undefined ? ',' + b : '');
  };
  const pad = { host, off: false,
    press(k) {
      if (pad.off) return;
      if (k === 'del') { if (val) val = val.slice(0, -1); else neg = false; }
      else if (k === 'ok') { if (val !== '' && val !== ',') onSubmit((neg ? -1 : 1) * Number(val.replace(',', '.'))); return; }
      else if (k === ',') { if (comma && !val.includes(',')) val = (val || '0') + ','; }
      else if (k === '-') { if (minus) neg = !neg; }
      else if (val.length < maxLen) val = (val === '0' ? '' : val) + k;
      show();
    },
    clear() { val = ''; neg = false; show(); },
    lock() { pad.off = true; host.querySelectorAll('button').forEach((b) => { b.disabled = true; }); },
  };
  host.querySelector('.pad').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) pad.press(b.dataset.k); });
  activePad = pad; show();
  return pad;
}

// ---------- sliders with − and + (exact values are easy to hit with a finger) ----------
function controls(host, defs, onChange) {
  host.innerHTML = defs.map((d) => `<div class="ctl" data-k="${d.k}"><div class="ctlhead"><span>${d.label}</span><output></output></div>
    <div class="ctlrow"><button type="button" class="key step" data-d="-1" aria-label="${d.label}: minska">−</button>
    <input type="range" min="${d.min}" max="${d.max}" step="${d.step}" aria-label="${d.label}"><button type="button" class="key step" data-d="1" aria-label="${d.label}: öka">+</button></div></div>`).join('');
  const C = {};
  for (const d of defs) {
    const box = host.querySelector(`[data-k="${d.k}"]`), inp = box.querySelector('input'), out = box.querySelector('output');
    C[d.k] = { d, box, inp, out, show() { out.textContent = d.fmt(+inp.value); } };
    inp.addEventListener('input', () => { C[d.k].show(); onChange(); });
    box.querySelectorAll('.step').forEach((b) => b.addEventListener('click', () => {
      const v = Math.min(d.max, Math.max(d.min, Math.round((+inp.value + +b.dataset.d * d.step) * 1000) / 1000));
      if (v !== +inp.value) { inp.value = v; C[d.k].show(); onChange(); }
    }));
  }
  return {
    get() { const o = {}; for (const k in C) o[k] = +C[k].inp.value; return o; },
    set(vals) { for (const k in vals) if (C[k]) { C[k].inp.value = vals[k]; C[k].show(); } },
    lock(keys = []) { for (const k in C) { const off = keys.includes(k); C[k].box.classList.toggle('locked', off); C[k].inp.disabled = off; C[k].box.querySelectorAll('button').forEach((b) => { b.disabled = off; }); } },
  };
}


// ---------- screens ----------
const myStore = makeStore('marknadsspelet:');
const reached = myStore.get('reached', {});
const klar = myStore.get('klar', {});
const SIDS = ['marknad', 'skatt', 'monopol', 'dilemma', 'kretslopp', 'quiz'];
for (const s of document.querySelectorAll('section.st')) {
  s.innerHTML = `<div class="head"><h2>${s.dataset.title}</h2><span class="lvl" id="${s.id}-lvl"></span></div>
    <div class="prog" id="${s.id}-prog"></div>
    <div class="split"><div class="taskbox card" id="${s.id}-task"></div>${s.classList.contains('nomodel') ? '' : `<div class="model card" id="${s.id}-model"><div class="mbody"></div><div class="livebar" hidden><p class="livegoal"></p><button type="button" class="primary livecheck">Kontrollera</button><p class="livefb" aria-live="polite"></p></div></div>`}</div>`;
}
function showReach() {
  for (const id of SIDS) {
    const el = $('reach-' + id); if (!el) continue;
    el.textContent = reached[id] ? `Högsta nivå: ${LV[reached[id]][0]}${klar[id] ? ' · klar ✓' : ''}` : '';
  }
}

// ---------- the round: explore first, then six tasks that climb ----------
function round({ sid, gens, n = 6, model = null, explore = null, learned = '', discuss = '' }) {
  const box = $(sid + '-task'), prog = $(sid + '-prog'), badge = $(sid + '-lvl');
  const livebar = model ? $(sid + '-model').querySelector('.livebar') : null;
  const startLevel = Math.max(1, Math.min(3, (reached[sid] || 1) - 1));
  let level = sid === 'quiz' ? Math.max(2, startLevel) : startLevel;
  let top = level, got = 0, hintsAll = 0, streak = 0, bestStreak = 0, idx = 0, extras = 0, lastGen = null, alive = true;
  const plan = Array.from({ length: n }, () => ({ scored: true, res: null }));
  G.cleanups.push(() => { alive = false; activePad = null; if (livebar) { livebar.hidden = true; const mb = $(sid + '-model').querySelector('.mbody'); mb.oninput = mb.onclick = null; } });
  const setBadge = (l) => { badge.textContent = lvName(l); badge.classList.toggle('kluring', l === 4); };
  function drawProg() {
    const sym = { first: '✓', late: '↻', shown: '–' };
    prog.innerHTML = plan.map((s, k) => {
      const cls = s.res || (k === idx ? 'cur' : 'todo');
      const label = `${s.scored ? 'Uppgift' : 'Repetition'} ${k + 1}: ${s.res === 'first' ? 'rätt på första försöket' : s.res === 'late' ? 'rätt efter flera försök' : s.res === 'shown' ? 'lösningen visades' : k === idx ? 'nu' : 'kommer'}`;
      return `<span class="dot ${cls}${s.scored ? '' : ' rep'}" role="img" aria-label="${label}">${s.res ? sym[s.res] : k === idx ? '▸' : '·'}</span>`;
    }).join('') + (streak >= 2 ? `<span class="streak">🔥 ${streak} i rad</span>` : '');
  }
  function pickGen(lv) { const list = gens[lv]; let g = pick(list); if (list.length > 1 && g === lastGen) g = pick(list.filter((x) => x !== lastGen)); return g; }

  function showTask() {
    if (!alive) return;
    const slot = plan[idx];
    if (!slot.level) slot.level = level;
    if (!slot.gen) slot.gen = pickGen(slot.level);
    lastGen = slot.gen;
    const lv = slot.level; const t = slot.gen(lv);
    if (window.__msDebug) window.__msDebug.t = t;   // read only by the automated test run
    top = Math.max(top, lv); setBadge(lv); drawProg();
    if (model) { if (livebar) livebar.hidden = true; if (t.model) t.model(model); else model.idle(); }
    const no = plan.slice(0, idx + 1).filter((s) => s.scored).length;
    box.innerHTML = `<p class="kicker">${slot.scored ? `Uppgift ${no} av ${n}` : '↻ Repetition: en liknande uppgift igen (räknas inte)'}${lv === 4 ? ' · <span class="klu">Kluring</span>' : ''}${t.kind === 'live' ? ' · <span class="klu">Utmaning</span>' : ''}</p>
      <div class="prompt">${t.prompt}</div><div class="answer"></div><div class="hints"></div>
      <p class="feedback" aria-live="polite"></p>
      <div class="row actions"><button type="button" class="ghost hintbtn"></button><button type="button" class="primary next" hidden>Nästa</button></div>`;
    const ans = box.querySelector('.answer'), fb = box.querySelector('.feedback'), hb = box.querySelector('.hintbtn'), nx = box.querySelector('.next'), hl = box.querySelector('.hints');
    let attempts = 0, hints = 0, over = false, pad = null;
    const H = (h) => (typeof h === 'function' ? h() : h);
    const hintLabel = () => { hb.textContent = `💡 Ledtråd ${hints + 1} av ${t.hints.length}`; hb.hidden = hints >= t.hints.length; };
    hintLabel();
    hb.onclick = () => { if (over) return; hl.insertAdjacentHTML('beforeend', `<p class="hint"><b>Ledtråd ${hints + 1}:</b> ${H(t.hints[hints])}</p>`); hints++; hintsAll++; sk('hint'); hintLabel(); };
    const liveSay = (ok, html) => { if (!livebar) return; const p = livebar.querySelector('.livefb'); p.className = 'livefb ' + (ok ? 'ok' : 'no'); p.innerHTML = html; };
    function lockAll() { over = true; hb.hidden = true; pad?.lock(); ans.querySelectorAll('button').forEach((b) => { b.disabled = true; }); if (livebar) livebar.querySelector('.livecheck').disabled = true; }
    function right() {
      if (over) return; lockAll(); G.feedback(fb, true, `<b>✓ Rätt!</b> ${H(t.why)}`);
      if (t.kind === 'live') liveSay(true, '✓ Det fungerar! Läs förklaringen vid uppgiften.');
      end(attempts === 0 ? 'first' : 'late');
    }
    function wrong(msg) {
      if (over) return; attempts++; sk('hint');
      const limit = t.kind === 'live' ? 3 : 2;
      if (attempts >= limit) {
        lockAll(); t.reveal?.(model || ans);
        G.feedback(fb, false, `<b>✗ ${msg || 'Inte riktigt.'}</b><br><b>Lösning:</b> ${H(t.solution) || ''} ${H(t.why)}`);
        if (t.kind === 'live') liveSay(false, `✗ ${msg} Modellen visar nu en lösning.`);
        end('shown');
      } else {
        G.feedback(fb, false, `<b>✗ ${msg || 'Inte riktigt.'}</b> Prova igen – eller ta en ledtråd.`);
        if (t.kind === 'live') liveSay(false, `✗ ${msg} Prova igen.`);
      }
      pad?.clear();
    }
    function end(res) {
      slot.res = res;
      if (slot.scored && res === 'first') got++;
      if (res === 'first') { streak++; bestStreak = Math.max(bestStreak, streak); } else streak = 0;
      if (res === 'first' && hints <= 1) level = Math.min(4, lv + 1);
      else if (res === 'shown' || attempts >= 2) level = Math.max(1, lv - 1);
      else level = lv;
      if (slot.scored && res !== 'first' && extras < 2) { plan.push({ scored: false, level: lv, gen: slot.gen, res: null }); extras++; }
      if (model && t.show && t.kind !== 'live') { t.show(model); model.note('Modellen visar uppgiften nu – ändra gärna och se vad som händer.'); }
      drawProg();
      nx.hidden = false; nx.textContent = idx < plan.length - 1 ? 'Nästa uppgift →' : 'Se resultatet';
      nx.onclick = () => { idx++; if (idx < plan.length) showTask(); else done(); };
    }
    const checkNum = (v) => { const r = t.check(v); return r === true ? right() : wrong(r); };
    if (t.kind === 'num') pad = numpad(ans, { comma: t.comma, minus: t.minus, unit: t.unit || '', onSubmit: checkNum });
    else if (t.kind === 'choice') {
      ans.innerHTML = '<div class="choices"></div>'; const c = ans.firstChild;
      const opts = t.options.map((o, k) => ({ ...(typeof o === 'string' ? { t: o } : o), ok: k === 0 }));
      for (const o of shuffle(opts)) {
        const b = document.createElement('button'); b.type = 'button'; b.innerHTML = o.t; b.dataset.ok = o.ok ? '1' : '';
        b.onclick = () => {
          if (over || b.classList.contains('wrong')) return;
          if (o.ok) { b.classList.add('right'); right(); } else { b.classList.add('wrong'); wrong(o.miss); if (over) c.querySelector('[data-ok="1"]').classList.add('right'); }
        };
        c.append(b);
      }
    } else if (t.kind === 'live') {
      ans.innerHTML = `<p class="tip">${t.tip || 'Ändra i modellen och tryck <b>Kontrollera</b> när du tror att du har en lösning. Det finns mer än en väg.'}</p>`;
      livebar.hidden = false; liveSay(true, ''); livebar.querySelector('.livefb').className = 'livefb';
      livebar.querySelector('.livegoal').innerHTML = `<b>Mål:</b> ${t.prompt.replace(/^Utmaning: /, '')}`;
      const mb = $(sid + '-model').querySelector('.mbody'); mb.oninput = mb.onclick = () => { if (!over) liveSay(true, ''); };
      const btn = livebar.querySelector('.livecheck'); btn.disabled = false;
      btn.onclick = () => { if (over) return; const r = t.check(model.get()); r === true ? right() : wrong(r); };
    } else if (t.kind === 'steps') {
      let k = 0, miss = 0, helped = false; t._k = 0;
      ans.innerHTML = '<div class="lines"></div><div class="steppad"></div>';
      const lines = ans.querySelector('.lines');
      const draw = () => { lines.innerHTML = t.steps.map((s, j) => (j < k ? `<p class="line done">✓ ${s.done}</p>` : j === k ? `<p class="line cur">${s.ask}</p>` : '')).join(''); };
      const step = () => {
        k++; miss = 0; t._k = k; draw(); pad.clear();
        if (k < t.steps.length) return;
        if (helped) { lockAll(); G.feedback(fb, false, `<b>Klart – men några steg fick du hjälp med.</b> ${H(t.why)}`); end('shown'); } else right();
      };
      draw();
      pad = numpad(ans.querySelector('.steppad'), { unit: t.unit || 'kr', comma: !!t.comma, onSubmit: (v) => {
        if (over) return; const s = t.steps[k];
        if (Math.abs(v - s.answer) < 1e-6) { fb.className = 'feedback'; fb.innerHTML = ''; G.tone(700, 0.1, 0.12); step(); return; }
        attempts++; miss++; sk('hint');
        if (miss >= 2) { helped = true; G.feedback(fb, false, `<b>✗ ${s.miss(v)}</b> Rätt svar är ${nd(s.answer, 2)}${t.unit ? ' ' + t.unit : ''} – vi fortsätter.`); step(); } else { G.feedback(fb, false, `<b>✗ ${s.miss(v)}</b> Prova igen.`); pad.clear(); }
      } });
    }
  }

  function done() {
    const bonus = hintsAll === 0 && got >= n - 2 ? 1 : 0;
    reached[sid] = Math.max(reached[sid] || 0, top); myStore.set('reached', reached);
    if (bestStreak >= 4) { klar[sid] = true; myStore.set('klar', klar); }
    badge.textContent = `Högsta nivå: ${LV[top][0]}`; drawProg();
    if (model) { model.free(); if (livebar) livebar.hidden = true; }
    G.finish(sid, got + bonus, n + 1, box, `stjärnor<br><span class="sub">${got} av ${n} rätt på första försöket${bonus ? ' + 1 ⭐ för att du klarade dig utan ledtrådar' : hintsAll ? ` · ${hintsAll} ${hintsAll === 1 ? 'ledtråd' : 'ledtrådar'}` : ''}. Högsta nivå: <b>${lvName(top)}</b>.${bestStreak >= 4 ? ' Stationen är klar ✓ (minst fyra rätt i rad).' : ' Fyra rätt i rad gör stationen klar.'}</span>
      <p class="learned"><b>Det här kan du nu:</b> ${learned}</p>${discuss ? `<p class="discuss"><b>Diskutera:</b> ${discuss}</p>` : ''}`);
    showReach();
  }

  function startExplore() {
    model.free(); badge.textContent = 'Utforska'; badge.classList.remove('kluring'); prog.innerHTML = '';
    box.innerHTML = `<p class="kicker">Utforska först</p><div class="prompt">${explore.text}</div>
      <div class="predict"><p class="pq"><b>Förutsäg innan du testar:</b> ${explore.q}</p><div class="choices"></div><p class="feedback" aria-live="polite"></p></div>
      <button type="button" class="primary go">Starta utmaningen →</button>`;
    const c = box.querySelector('.choices'), fb = box.querySelector('.feedback'); let said = false;
    explore.options.forEach((o, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.innerHTML = o; b.dataset.ok = k ? '' : '1';
      b.onclick = () => {
        if (said) return; said = true;
        c.querySelectorAll('button').forEach((x) => { x.disabled = true; if (x.dataset.ok) x.classList.add('right'); });
        if (k) b.classList.add('wrong');
        fb.className = 'feedback ' + (k ? 'no' : 'ok');
        fb.innerHTML = `${k ? '<b>Inte riktigt – men bra att du gissade först.</b>' : '<b>✓ Bra förutsägelse!</b>'} ${explore.why}`;
        explore.show?.(model);
        if (explore.example) fb.insertAdjacentHTML('afterend', `<div class="example"><b>Exempel – så räknar man:</b> ${explore.example}</div>`);
      };
      c.append(b);
    });
    shuffle([...c.children]).forEach((b) => c.append(b));
    box.querySelector('.go').onclick = () => showTask();
  }
  if (explore && model) startExplore(); else showTask();
}

// ---------- tasks: helpers ----------
// a number answer; ok(v) may widen what is accepted, miss(v) explains a typical mistake
function numT({ prompt, ans: ans0, tol = 0, ok = null, unit = '', comma = false, minus = false, hints, why, sol, miss = null, model = null, show = null }) {
  const ans = Math.round(ans0 * 100) / 100;
  return { kind: 'num', prompt, answer: ans, unit, comma, minus, hints, why, solution: sol ?? '', model, show,
    check(v) { if ((ok && ok(v)) || Math.abs(v - ans) <= tol + 1e-9) return true; return (miss && miss(v)) || 'Inte riktigt.'; } };
}
const choiceT = ({ prompt, options, hints, why, sol = '', model = null, show = null }) => ({ kind: 'choice', prompt, options, hints, why, solution: sol, model, show });
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
