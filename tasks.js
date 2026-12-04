'use strict';
// The tasks of Marknadsspelet: generators per station and level (1 = åk 7, 2 = åk 8, 3 = åk 9, 4 = Kluring),
// then the stations themselves. A generator returns a task for the engine in app.js: numT, choiceT, a live goal
// in the model, or steps. Every number in a prompt, a hint or an explanation is computed from the same formula.

const eqD = (a, b) => `Q = ${fmt(a)} − ${b}P`;
const eqS = (c, d) => (c < 0 ? `Q = ${d}P − ${fmt(-c)}` : c > 0 ? `Q = ${d}P + ${fmt(c)}` : `Q = ${d}P`);
const tk = (v) => `${nd(v, 1)} tkr`;
const stepsT = ({ prompt, steps, hints, why, unit = '', comma = false, model = null, show = null }) => ({ kind: 'steps', prompt, steps: steps.map((x) => ({ ...x, answer: Math.round(x.answer * 100) / 100 })), hints, why, unit, comma, model, show, solution: '' });

// =========================================================================================
// Station 1: Marknaden – supply and demand
// =========================================================================================
const ITEMS = [
  { item: 'kanelbullar', per: 'per dag', title: 'Kaféet', one: 'kanelbulle' },
  { item: 'smoothies', per: 'per dag', title: 'Gymmets bar', one: 'smoothie' },
  { item: 'liter jordgubbar', per: 'per dag', title: 'Torget i juni', one: 'liter' },
  { item: 'mackor', per: 'per dag', title: 'Skolcaféet', one: 'macka' },
];
function mkMarket() {
  for (;;) {
    const it = pick(ITEMS), P = pick([12, 14, 16, 18, 20, 24, 26, 30]), b = pick([2, 3, 4, 5, 8, 10]), d = pick([2, 3, 4, 5, 6, 10].filter((x) => x !== b)), Q = pick([60, 80, 100, 120, 150, 200]);
    const a = Q + b * P, c = Q - d * P;
    if (c <= 0) { const qm = niceMax(2 * Q); return { ...it, P, Q, a, b, c, d, qm, pm: 60, qstep: qm / 4, pstep: 10 }; }
  }
}
const curveOf = (m) => ({ a: m.a, b: m.b, c: m.c, d: m.d, qm: m.qm, pm: m.pm, qstep: m.qstep, pstep: m.pstep, item: m.item, per: m.per, title: m.title });
const SHIFTS = [
  { t: 'En värmebölja drar in över landet.', k: 'dem', dir: 1, why: 'Fler vill köpa glass vid varje pris – <b>efterfrågan ökar</b> (kurvan flyttas åt höger).' },
  { t: 'Det regnar och blåser hela veckan.', k: 'dem', dir: -1, why: 'Färre vill köpa glass vid varje pris – <b>efterfrågan minskar</b> (kurvan flyttas åt vänster).' },
  { t: 'En populär influencer gör reklam för strandglass i en vecka.', k: 'dem', dir: 1, why: 'Fler vill ha glass vid varje pris – <b>efterfrågan ökar</b>.' },
  { t: 'Priset på grädde och socker stiger kraftigt.', k: 'sup', dir: -1, why: 'Det blir dyrare att göra glass, så säljarna erbjuder färre vid varje pris – <b>utbudet minskar</b> (kurvan flyttas åt vänster).' },
  { t: 'Två nya glasskiosker öppnar på stranden.', k: 'sup', dir: 1, why: 'Fler säljare erbjuder glass vid varje pris – <b>utbudet ökar</b> (kurvan flyttas åt höger).' },
  { t: 'En ny maskin gör det mycket billigare att tillverka glass.', k: 'sup', dir: 1, why: 'Lägre kostnader gör att säljarna erbjuder fler vid varje pris – <b>utbudet ökar</b>.' },
];
const OUT = { 'dem1': 'up,up', 'dem-1': 'down,down', 'sup1': 'down,up', 'sup-1': 'up,down' };
const OUTTXT = { 'up,up': 'Priset stiger och det säljs fler', 'down,down': 'Priset sjunker och det säljs färre', 'down,up': 'Priset sjunker och det säljs fler', 'up,down': 'Priset stiger och det säljs färre' };
const OUTWHY = { 'up,up': 'efterfrågan ökar', 'down,down': 'efterfrågan minskar', 'down,up': 'utbudet ökar', 'up,down': 'utbudet minskar' };
function gShiftDir() {
  const s = pick(SHIFTS), right = OUT[s.k + s.dir], E = { dS: s.k === 'dem' ? 150 * s.dir : 0, sS: s.k === 'sup' ? 150 * s.dir : 0 };
  const P = 30 + (E.dS - E.sS) / 25, Q = 600 + E.dS - 10 * P;
  return choiceT({ prompt: `Marknaden för glass vid stranden. <b>${s.t}</b> Vad händer med priset och antalet sålda glassar?`,
    options: [OUTTXT[right], ...Object.keys(OUTTXT).filter((k) => k !== right).map((k) => ({ t: OUTTXT[k], miss: `Så blir det när ${OUTWHY[k]}. Fråga dig först: är det köparna eller säljarna som ändrar sig?` }))],
    hints: ['Är det köparna (efterfrågan) eller säljarna (utbudet) som påverkas?', s.why, `Vid det gamla priset blir det nu ${s.dir * (s.k === 'dem' ? 1 : -1) > 0 ? 'brist' : 'överskott'}. Åt vilket håll pressas priset då?`],
    why: `${s.why} Ny jämvikt i modellen: ${nd(P, 0)} kr och ${fmt(Q)} glassar (förut 30 kr och 300).`, show: (m) => m.set({ ...E, price: 30 }) });
}
function gShortage() {
  const below = Math.random() < 0.6, p = below ? pick([16, 18, 20, 22, 24, 26]) : pick([36, 40, 44, 48]), qd = 600 - 10 * p, qs = 15 * p - 150, gap = Math.abs(qd - qs);
  return numT({ prompt: `Glass vid stranden. Efterfrågan: <b>${eqD(600, 10)}</b>. Utbud: <b>${eqS(-150, 15)}</b> (P är priset i kronor, Q antal glassar per dag). Kiosken tar <b>${p} kr</b>. Hur många glassar blir det för många eller för få per dag?`, ans: gap, unit: 'st',
    hints: ['Räkna ut hur många köparna vill ha vid priset – och hur många säljarna vill sälja.', `Köparna: 600 − 10 · ${p} = ${qd}. Säljarna: 15 · ${p} − 150 = ${qs}.`, `Skillnaden: ${Math.max(qd, qs)} − ${Math.min(qd, qs)}.`],
    why: `Köparna vill ha ${qd}, säljarna erbjuder ${qs}: <b>${below ? `brist på ${gap}` : `överskott på ${gap}`}</b>. ${below ? 'Priset är under jämviktspriset 30 kr, så glassen tar slut och priset pressas upp.' : 'Priset är över jämviktspriset 30 kr, så glass blir över och säljarna sänker priset.'}`, sol: st(gap),
    miss: (v) => (v === qd ? 'Det är vad köparna vill ha. Jämför med säljarna.' : v === qs ? 'Det är vad säljarna erbjuder. Jämför med köparna.' : null), show: (m) => m.set({ price: p }) });
}
function gMoveVsShift() {
  return choiceT({ prompt: 'Grädden blir dyrare och glasspriset stiger. Folk köper då färre glassar. En kompis säger: <i>»Efterfrågan på glass har minskat.»</i> Stämmer det?',
    options: ['Nej – efterfrågan (kurvan) är densamma. Det är utbudet som minskat; man köper färre för att priset steg.', { t: 'Ja – folk köper ju färre glassar.', miss: 'Färre köps – men för att priset steg. Vill folk ha lika mycket glass vid varje pris som förut?' }, { t: 'Ja – både utbudet och efterfrågan har minskat.', miss: 'Har köparna ändrat sig? Det var grädden som blev dyrare.' }],
    hints: ['Vem har ändrat sig: köparna eller säljarna?', 'Efterfrågan är hela kurvan: hur många som vill köpa vid <i>varje</i> pris. Den ändras bara när köparna ändrar sig.', 'När priset stiger rör man sig uppåt längs samma efterfrågekurva.'],
    why: 'Ekonomer skiljer på att <b>kurvan flyttas</b> (köparna vill ha mer eller mindre vid varje pris) och en <b>rörelse längs kurvan</b> (priset ändras). Här flyttas utbudskurvan åt vänster, priset stiger och man glider uppåt längs efterfrågekurvan.',
    show: (m) => m.set({ sS: -150, price: 36 }) });
}
const PAIRS = [
  { t: 'Priset på kaffe stiger kraftigt. Vad händer med efterfrågan på <b>te</b>?', up: true, why: 'Te och kaffe kan ersätta varandra (<b>substitut</b>). När kaffe blir dyrt byter en del till te.' },
  { t: 'Bensinpriset stiger mycket. Vad händer med efterfrågan på <b>busskort</b>?', up: true, why: 'Buss och bil kan ersätta varandra (<b>substitut</b>). Dyrare bensin får fler att åka buss.' },
  { t: 'Spelkonsoler blir mycket billigare. Vad händer med efterfrågan på <b>spel till konsolen</b>?', up: true, why: 'Konsol och spel används tillsammans (<b>komplement</b>). Fler konsoler säljs – och då vill fler köpa spel.' },
  { t: 'Bläckpatronerna till en skrivare blir mycket dyrare. Vad händer med efterfrågan på <b>skrivaren</b>?', up: false, why: 'Skrivare och bläck hör ihop (<b>komplement</b>). Dyrare bläck gör skrivaren mindre lockande.' },
  { t: 'Biljetterna till ett gym blir mycket billigare. Vad händer med efterfrågan på <b>gymmet bredvid</b>?', up: false, why: 'Två gym ersätter varandra (<b>substitut</b>). När det ena blir billigare går fler dit i stället.' },
];
function gSubst() {
  const s = pick(PAIRS), U = 'Den ökar – kurvan flyttas åt höger', D = 'Den minskar – kurvan flyttas åt vänster';
  return choiceT({ prompt: s.t, options: [s.up ? U : D, { t: s.up ? D : U, miss: 'Tänk efter: används varorna tillsammans, eller kan den ena ersätta den andra?' }, { t: 'Ingenting – det är ju en annan varas pris som ändrats', miss: 'Andra varors priser är just sådant som flyttar efterfrågekurvan.' }],
    hints: ['Hänger de två varorna ihop – används de tillsammans, eller väljer man den ena i stället för den andra?', 'Substitut ersätter varandra. Komplement används tillsammans.', 'Om den andra varan blir dyrare: substitutet vinner köpare, komplementet förlorar.'],
    why: `${s.why} Priset på varan själv har inte ändrats – det är hela efterfrågekurvan som flyttas.` });
}
function gShiftPrice(lv) {
  const dem = Math.random() < 0.5, X = pick([50, 100, 150, 200]), dir = pick([1, -1]), E = { dS: dem ? dir * X : 0, sS: dem ? 0 : dir * X };
  const P = 30 + (E.dS - E.sS) / 25, Q = 600 + E.dS - 10 * P;
  const what = dem ? `<b>efterfrågan ${dir > 0 ? 'ökar' : 'minskar'} med ${X} glassar</b> vid varje pris (Q = ${600 + E.dS} − 10P)` : `<b>utbudet ${dir > 0 ? 'ökar' : 'minskar'} med ${X} glassar</b> vid varje pris (${eqS(-150 + E.sS, 15)})`;
  return numT({ prompt: `Glass: efterfrågan <b>${eqD(600, 10)}</b>, utbud <b>${eqS(-150, 15)}</b>. Jämvikten är 30 kr. Nu ${what}. Vilket blir det nya jämviktspriset?`, ans: P, unit: 'kr',
    hints: ['Ställ upp den nya efterfrågan och det nya utbudet – och sätt dem lika.', dem ? `${600 + E.dS} − 10P = 15P − 150` : `600 − 10P = ${eqS(-150 + E.sS, 15).slice(4)}`, dem ? `${600 + E.dS + 150} = 25P` : `${600 + 150 - E.sS} = 25P`],
    why: `Nytt pris: ${nd(P, 0)} kr och ${fmt(Q)} glassar. Lägg märke till mönstret: priset ändras med ${X} / 25 = ${nd(X / 25, 0)} kr. 25 är summan av lutningarna (10 + 15).`, sol: kr(P),
    miss: (v) => (v === Q ? 'Det är antalet. Frågan gäller priset.' : null), show: (m) => m.set({ ...E, price: Math.round(P / 2) * 2 }) });
}
function gEqPrice() {
  const m = mkMarket();
  return numT({ prompt: `${m.title}: efterfrågan på ${m.item} är <b>${eqD(m.a, m.b)}</b> och utbudet <b>${eqS(m.c, m.d)}</b> (P i kronor, Q ${m.item} ${m.per}). Vilket är jämviktspriset?`, ans: m.P, unit: 'kr',
    hints: ['I jämvikt vill köparna köpa lika många som säljarna vill sälja.', `Sätt ${fmt(m.a)} − ${m.b}P = ${eqS(m.c, m.d).slice(4)}.`, `Samla P på ena sidan: ${fmt(m.a - m.c)} = ${m.b + m.d}P.`],
    why: `${fmt(m.a)} − ${m.b}P = ${eqS(m.c, m.d).slice(4)} ger ${fmt(m.a - m.c)} = ${m.b + m.d}P, så P = ${m.P} kr. Då säljs ${fmt(m.Q)} ${m.item}.`, sol: kr(m.P),
    miss: (v) => (v === m.Q ? 'Det är antalet. Frågan gäller priset.' : near(v, (m.a + m.c) / (m.b + m.d), 0.01) ? 'Titta på tecknet när du flyttar talet i utbudet till andra sidan.' : null),
    show: (mm) => mm.set({ price: m.P }, { curve: curveOf(m) }) });
}
function gEqBoth() {
  const m = mkMarket();
  return stepsT({ prompt: `${m.title}: efterfrågan <b>${eqD(m.a, m.b)}</b>, utbud <b>${eqS(m.c, m.d)}</b> (P i kronor, Q ${m.item} ${m.per}). Räkna ut jämvikten i två steg.`,
    steps: [{ ask: 'Jämviktspriset (kr):', answer: m.P, done: `Priset: ${m.b + m.d}P = ${fmt(m.a - m.c)} ger P = ${m.P} kr`, miss: (v) => (v === m.Q ? 'Det låter som antalet – börja med priset.' : 'Sätt efterfrågan lika med utbudet och lös ut P.') },
      { ask: `Antal ${m.item} ${m.per}:`, answer: m.Q, done: `Antalet: ${fmt(m.a)} − ${m.b} · ${m.P} = ${fmt(m.Q)}`, miss: () => 'Sätt in priset i efterfrågan (eller utbudet – det ska bli samma).' }],
    hints: ['Sätt efterfrågan lika med utbudet.', `${m.b + m.d}P = ${fmt(m.a - m.c)}.`, 'Sätt in priset i båda uttrycken som kontroll – de ska ge samma antal.'],
    why: `Jämvikt: ${m.P} kr och ${fmt(m.Q)} ${m.item}. Kontroll: utbudet ger ${m.d} · ${m.P} ${m.c < 0 ? '−' : '+'} ${fmt(Math.abs(m.c))} = ${fmt(m.Q)}.`,
    show: (mm) => mm.set({ price: m.P }, { curve: curveOf(m) }) });
}
function gCeiling() {
  const p = pick([20, 22, 24, 26]), qd = 600 - 10 * p, qs = 15 * p - 150;
  return numT({ prompt: `Glass: efterfrågan <b>${eqD(600, 10)}</b>, utbud <b>${eqS(-150, 15)}</b>. Kommunen bestämmer ett <b>maxpris på ${p} kr</b> (jämvikten är 30 kr). Hur många glassar <b>säljs</b> per dag?`, ans: qs, unit: 'st',
    hints: [`Vid ${p} kr – hur många vill köpa, och hur många vill säljarna sälja?`, 'Man kan inte köpa glass som ingen säljer.', `Säljarna: 15 · ${p} − 150.`],
    why: `Köparna vill ha ${qd} men säljarna erbjuder bara ${qs}. Det är <b>${qs}</b> som säljs – och det blir brist på ${qd - qs}. Maxpriset gör glassen billigare för dem som får tag på en, men det säljs färre än utan maxpris (300).`, sol: st(qs),
    miss: (v) => (v === qd ? 'Så många vill köpa – men säljs de? Vad erbjuder säljarna?' : v === 300 ? 'Det är jämvikten utan maxpris.' : null), show: (m) => m.set({ price: p }) });
}
const BOTH = [
  { t: 'efterfrågan <b>ökar</b> och utbudet <b>ökar</b>', right: 'Det säljs fler – men priset kan både stiga och sjunka', ex: [{ dS: 100, sS: 100 }, { dS: 150, sS: 50 }, { dS: 50, sS: 150 }] },
  { t: 'efterfrågan <b>ökar</b> och utbudet <b>minskar</b>', right: 'Priset stiger – men antalet kan både öka och minska', ex: [{ dS: 100, sS: -100 }, { dS: 150, sS: -50 }, { dS: 50, sS: -150 }] },
  { t: 'efterfrågan <b>minskar</b> och utbudet <b>ökar</b>', right: 'Priset sjunker – men antalet kan både öka och minska', ex: [{ dS: -100, sS: 100 }, { dS: -50, sS: 150 }, { dS: -150, sS: 50 }] },
];
function gBoth() {
  const b = pick(BOTH), eqs = b.ex.map((e) => ({ ...e, P: 30 + (e.dS - e.sS) / 25, Q: 600 + e.dS - 10 * (30 + (e.dS - e.sS) / 25) }));
  const others = ['Det säljs fler – men priset kan både stiga och sjunka', 'Priset stiger – men antalet kan både öka och minska', 'Priset sjunker – men antalet kan både öka och minska', 'Både priset och antalet stiger, alltid'].filter((x) => x !== b.right).slice(0, 3);
  return choiceT({ prompt: `Samtidigt händer två saker på glassmarknaden: ${b.t}. Vad kan du säga <b>säkert</b>?`,
    options: [b.right, ...others.map((t) => ({ t, miss: 'Testa med olika stora ändringar – händer samma sak varje gång?' }))],
    hints: ['Ta en ändring i taget. Vad gör den första med pris och antal? Och den andra?', 'Där båda ändringarna drar åt samma håll vet du svaret. Där de drar åt olika håll beror det på vilken som är störst.', 'Prova i modellen med lika stora och olika stora ändringar.'],
    why: `${eqs.map((e) => `Efterfrågan ${e.dS > 0 ? '+' : '−'}${Math.abs(e.dS)}, utbud ${e.sS > 0 ? '+' : '−'}${Math.abs(e.sS)}: ${nd(e.P, 0)} kr och ${fmt(e.Q)} st.`).join(' ')} Ett exempel räcker inte för att säga att något <i>alltid</i> gäller – ett motexempel räcker för att säga att det inte gör det.`,
    show: (m) => m.set({ dS: b.ex[1].dS, sS: b.ex[1].sS, price: 30 }) });
}
function gTargetPrice(lv) {
  const T = lv >= 3 ? pick([34, 26]) : pick([34, 36, 26, 24]), need = 25 * (T - 30), N = lv >= 3 ? 400 : 0, grid = [-200, -150, -100, -50, 0, 50, 100, 150, 200];
  const ok = (dS, sS) => dS - sS === need && 600 + dS - 10 * T >= N;
  const all = grid.flatMap((dS) => grid.filter((sS) => ok(dS, sS)).map((sS) => ({ dS, sS })));
  const target = all.reduce((a, b) => (Math.abs(b.dS) + Math.abs(b.sS) < Math.abs(a.dS) + Math.abs(a.sS) ? b : a));
  const sg = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
  return { kind: 'live', prompt: `Utmaning: få glassens <b>jämviktspris till exakt ${T} kr</b>${N ? ` och samtidigt <b>minst ${N} sålda glassar</b> per dag` : ''}. Använd reglagen för efterfrågan och utbud.`,
    model: (m) => m.set({ dS: 0, sS: 0, price: 30 }, { lock: ['price'] }), target, reveal: (m) => m.set({ ...target, price: T }, { lock: ['price'] }),
    check: (s) => (Math.abs(s.P - T) > 1e-9 ? `Jämviktspriset är ${nd(s.P, 1)} kr, inte ${T} kr.` : s.Q < N - 1e-9 ? `Rätt pris – men bara ${fmt(Math.round(s.Q))} glassar.` : true),
    hints: ['Vilken ändring höjer priset – och vilken sänker det?', `Priset ändras med (efterfrågans flytt − utbudets flytt) / 25. Du behöver skillnaden ${sg(need)}.`, N ? `För att det ska säljas minst ${N} måste efterfrågan flyttas minst ${N - 600 + 10 * T} åt höger.` : `Till exempel efterfrågan ${sg(need)} och utbudet oförändrat. Det finns fler sätt.`],
    why: `Priset ${T} kr kräver att efterfrågans flytt minus utbudets flytt blir ${sg(need)}${N ? `, och ${N} glassar att efterfrågan flyttas minst ${N - 600 + 10 * T}` : ''}. ${all.length > 1 ? `Alla lösningar med reglagen (efterfrågan, utbud): ${all.map((x) => `(${sg(x.dS)}, ${sg(x.sS)})`).join(', ')}.` : `Med reglagen finns bara en lösning: efterfrågan ${sg(target.dS)} och utbud ${sg(target.sS)}.`}`,
    solution: 'Modellen visar en möjlig lösning.' };
}
function gFormula() {
  return choiceT({ prompt: 'Efterfrågan är <b>Q = a − bP</b> och utbudet <b>Q = c + dP</b> (a, b, c och d är positiva tal eller noll, utom c som kan vara negativt). Vilket uttryck ger alltid jämviktspriset?',
    options: ['P = (a − c) / (b + d)', { t: 'P = (a + c) / (b + d)', miss: 'Vad händer med c när du flyttar det till andra sidan?' }, { t: 'P = (a − c) / (b − d)', miss: 'Vad händer med −bP när du samlar P-termerna på samma sida?' }, { t: 'P = (a − c) / (d − b)', miss: 'Pröva med glassen: a = 600, b = 10, c = −150, d = 15. Blir det 30?' }],
    hints: ['Sätt a − bP = c + dP.', 'Flytta alla P till högerled och allt annat till vänsterled.', 'a − c = bP + dP = (b + d)P.'],
    why: 'a − bP = c + dP ger a − c = (b + d)P. Kontroll med glassen: (600 − (−150)) / (10 + 15) = 750 / 25 = 30. Formeln visar också mönstret från modellen: flyttas efterfrågan k steg (a blir a + k) stiger priset med k / (b + d).' });
}
function gBothNum() {
  const opts = [-150, -100, -50, 50, 100, 150], dS = pick(opts), sS = pick(opts.filter((x) => x !== dS)), P = 30 + (dS - sS) / 25, Q = 600 + dS - 10 * P;
  return stepsT({ prompt: `Glass: efterfrågan <b>${eqD(600, 10)}</b>, utbud <b>${eqS(-150, 15)}</b>. Samtidigt ${dS > 0 ? 'ökar' : 'minskar'} efterfrågan med <b>${Math.abs(dS)}</b> och ${sS > 0 ? 'ökar' : 'minskar'} utbudet med <b>${Math.abs(sS)}</b> glassar vid varje pris.`,
    steps: [{ ask: 'Nya jämviktspriset (kr):', answer: P, done: `${600 + dS} − 10P = 15P ${-150 + sS < 0 ? '−' : '+'} ${Math.abs(-150 + sS)} ger P = ${nd(P, 0)} kr`, miss: () => 'Ställ upp de nya uttrycken och sätt dem lika.' },
      { ask: 'Nya antalet glassar per dag:', answer: Q, done: `Antal: ${600 + dS} − 10 · ${nd(P, 0)} = ${fmt(Q)}`, miss: () => 'Sätt in det nya priset i den nya efterfrågan.' }],
    hints: [`Ny efterfrågan: Q = ${600 + dS} − 10P. Nytt utbud: ${eqS(-150 + sS, 15)}.`, `${600 + dS - (-150 + sS)} = 25P.`, 'Genväg: priset ändras med (efterfrågans flytt − utbudets flytt) / 25.'],
    why: `(${dS > 0 ? '+' : '−'}${Math.abs(dS)} − (${sS > 0 ? '+' : '−'}${Math.abs(sS)})) / 25 = ${nd((dS - sS) / 25, 0)} kr ändring → ${nd(P, 0)} kr och ${fmt(Q)} glassar.`,
    show: (m) => m.set({ dS, sS, price: Math.round(P / 2) * 2 }) });
}
function gExact() {
  const g = [-100, -50, 0, 50, 100, 150, 200]; let dS, sS, P, Q;
  do { dS = pick(g); sS = pick(g); P = 30 + (dS - sS) / 25; Q = 600 + dS - 10 * P; } while (dS === sS || dS === 0 || sS === 0);
  return { kind: 'live', prompt: `Utmaning (Kluring): efter två händelser är jämvikten <b>exakt ${nd(P, 0)} kr och ${fmt(Q)} glassar</b> per dag. Hur mycket flyttades efterfrågan och utbudet? Ställ in det.`,
    model: (m) => m.set({ dS: 0, sS: 0, price: 30 }, { lock: ['price'] }), target: { dS, sS }, reveal: (m) => m.set({ dS, sS, price: Math.round(P / 2) * 2 }, { lock: ['price'] }),
    check: (s) => (Math.abs(s.P - P) > 1e-9 ? `Priset är ${nd(s.P, 1)} kr, inte ${nd(P, 0)} kr.` : Math.abs(s.Q - Q) > 1e-9 ? `Rätt pris – men ${fmt(Math.round(s.Q))} glassar, inte ${fmt(Q)}.` : true),
    hints: ['Två okända och två villkor – ett ekvationssystem.', `Priset ger skillnaden: efterfrågans flytt − utbudets flytt = 25 · (${nd(P, 0)} − 30) = ${dS - sS}.`, `Antalet ger efterfrågans flytt: ${fmt(Q)} = 600 + flytten − 10 · ${nd(P, 0)}.`],
    why: `Efterfrågan ${dS > 0 ? '+' : '−'}${Math.abs(dS)} och utbud ${sS > 0 ? '+' : '−'}${Math.abs(sS)}. Priset bestämmer skillnaden mellan flyttarna (${dS - sS}), antalet bestämmer sedan efterfrågans flytt: ${fmt(Q)} − 600 + 10 · ${nd(P, 0)} = ${dS}.`,
    solution: 'Modellen visar lösningen.' };
}

// =========================================================================================
// Station 2: Skatten – taxes and subsidies
// =========================================================================================
// pairs (b, d) and taxes t that give whole numbers; the curves turn round 30 kr and 300 st
const TAXSETS = [{ b: 20, d: 10, ts: [3, 6, 9, 12] }, { b: 10, d: 10, ts: [4, 6, 8, 10] }, { b: 20, d: 20, ts: [4, 6, 8, 10] }, { b: 10, d: 30, ts: [4, 8, 12] }, { b: 30, d: 10, ts: [4, 8, 12] }];
const dEq = (b) => eqD(T0.Q + b * T0.P, b), sEq = (d) => eqS(T0.Q - d * T0.P, d);
function taxSet() { const s = pick(TAXSETS), t = pick(s.ts); return { ...s, t, ...taxOutcome(t, s.b, s.d) }; }
const ITEM2 = 'varan';
function gTaxDir() {
  const s = taxSet();
  return choiceT({ prompt: `Staten inför en skatt på <b>${s.t} kr per styck</b> av en vara. Säljarna betalar in skatten. Före skatten kostade varan 30 kr. Vad händer med priset för köparna?`,
    options: [`Det stiger, men med mindre än ${s.t} kr`, { t: `Det stiger med hela ${s.t} kr`, miss: `Höjer säljarna priset med hela skatten tappar de många köpare. Var landar priset i modellen?` }, { t: 'Inget – det är ju säljarna som betalar skatten', miss: 'Säljarna får mindre kvar per styck och vill sälja färre – det påverkar priset.' }, { t: 'Det sjunker', miss: 'Skatten gör det dyrare att sälja. Åt vilket håll flyttas utbudet?' }],
    hints: ['Skatten gör att säljarna får behålla mindre per styck. Vill de sälja lika många då?', 'Utbudskurvan flyttas uppåt med skatten. Var hamnar den nya jämvikten?', 'Köparna och säljarna delar på skatten – hur mycket var beror på vem som har lättast att ändra sig.'],
    why: `I modellen: köparna betalar ${nd(s.Pb, 1)} kr (+${nd(s.Pb - 30, 1)}), säljarna får ${nd(s.Ps, 1)} kr (−${nd(30 - s.Ps, 1)}). Tillsammans är det ${s.t} kr – skatten delas.`, show: (m) => m.set({ t: s.t, b: s.b, d: s.d }) });
}
function gRev1() {
  const s = taxSet();
  return numT({ prompt: `Utan skatt säljs 300 styck per dag. Staten inför en skatt på <b>${s.t} kr per styck</b>, och då säljs <b>${fmt(s.Q)}</b> per dag. Hur mycket får staten in per dag?`, ans: s.t * s.Q, unit: 'kr',
    hints: ['Skatten betalas för varje vara som säljs.', 'Vilket antal gäller när skatten finns?', `${s.t} · ${fmt(s.Q)}.`],
    why: `${s.t} kr · ${fmt(s.Q)} = ${kr(s.t * s.Q)} per dag. Skatten betalas bara för det som faktiskt säljs – och skatten gör att det säljs färre än förut.`, sol: kr(s.t * s.Q),
    miss: (v) => (v === s.t * 300 ? 'Det säljs inte 300 längre – skatten minskar antalet.' : null), show: (m) => m.set({ t: s.t, b: s.b, d: s.d }) });
}
function gSubsidyDir() {
  const s = pick([{ b: 20, d: 10, t: -6 }, { b: 10, d: 10, t: -6 }, { b: 10, d: 30, t: -8 }]), o = taxOutcome(s.t, s.b, s.d);
  return choiceT({ prompt: `Kommunen ger ett <b>bidrag på ${-s.t} kr</b> till säljarna för varje fruktsallad som säljs i skolcaféet. Före bidraget kostade en sallad 30 kr. Vad händer?`,
    options: ['Priset för köparna sjunker och det säljs fler', { t: `Priset sjunker med hela ${-s.t} kr och det säljs lika många`, miss: 'Om det blir billigare – vill köparna fortfarande ha lika många?' }, { t: 'Inget – säljarna stoppar bidraget i fickan', miss: 'Bidraget gör att säljarna vill sälja fler. Då måste de få fler att köpa.' }, { t: 'Det säljs färre', miss: 'Ett bidrag är en skatt baklänges. Vad gör en skatt med antalet?' }],
    hints: ['Ett bidrag är som en skatt baklänges.', 'Säljarna får mer per sallad och vill sälja fler – utbudet flyttas åt höger.', 'Fler sallader till salu: vad händer med priset och antalet?'],
    why: `Köparna betalar ${nd(o.Pb, 1)} kr, säljarna får ${nd(o.Ps, 1)} kr, och det säljs ${fmt(o.Q)} i stället för 300. Bidraget kostar ${-s.t} · ${fmt(o.Q)} = ${kr(-s.t * o.Q)} per dag. Så kan det offentliga få fler att välja något som anses bra – här frukt.`, show: (m) => m.set({ t: s.t, b: s.b, d: s.d }) });
}
function gBuyerPrice() {
  const s = taxSet();
  return numT({ prompt: `Efterfrågan: <b>${dEq(s.b)}</b>. Utbud utan skatt: <b>${sEq(s.d)}</b> (P i kronor). Staten inför en skatt på <b>${s.t} kr per styck</b> som säljarna betalar in. Vilket pris betalar köparna nu?`, ans: s.Pb, unit: 'kr', comma: true,
    hints: ['Säljarna får behålla P − skatten. Det är det beloppet som styr hur många de vill sälja.', `Byt P mot (P − ${s.t}) i utbudet: ${sEq(s.d).slice(4).replace('P', `(P − ${s.t})`)}.`, `Sätt lika med efterfrågan och lös ut P.`],
    why: `${dEq(s.b).slice(4)} = ${sEq(s.d).slice(4).replace('P', `(P − ${s.t})`)} ger P = ${nd(s.Pb, 2)} kr. Säljarna får ${nd(s.Ps, 2)} kr. Köparna betalar ${nd(s.Pb - 30, 2)} kr av skatten, säljarna ${nd(30 - s.Ps, 2)} kr.`, sol: kr(s.Pb, 2),
    miss: (v) => (near(v, 30 + s.t) ? 'Då skulle köparna betala hela skatten. Räkna med P − skatten i utbudet.' : near(v, s.Ps) ? 'Det är vad säljarna får behålla. Vad betalar köparna?' : null), show: (m) => m.set({ t: s.t, b: s.b, d: s.d }) });
}
function gShare(lv) {
  const sets = [{ b: 30, d: 10 }, { b: 10, d: 30 }, { b: 40, d: 10 }, { b: 10, d: 40 }], s = pick(sets), buyers = s.d > s.b, t = 8, o = taxOutcome(t, s.b, s.d);
  return choiceT({ prompt: `En skatt på ${t} kr per styck. Köparna köper <b>${s.b} färre</b> för varje krona dyrare. Säljarna säljer <b>${s.d} fler</b> för varje krona mer de får. Vem bär den största delen av skatten?`,
    options: [buyers ? 'Köparna – de har svårast att ändra sig' : 'Säljarna – de har svårast att ändra sig', { t: buyers ? 'Säljarna – det är de som betalar in skatten' : 'Köparna – det är de som betalar i kassan', miss: 'Vem som betalar in skatten avgör inte vem som bär den. Vem kan lättast backa ur?' }, { t: 'Hälften var – alltid', miss: 'Prova att ändra köparnas och säljarnas reglage i modellen. Blir det hälften varje gång?' }],
    hints: ['Den som lätt kan sluta köpa (eller sälja) slipper undan en stor del av skatten.', `Köparnas andel är säljarnas tal delat med summan: ${s.d} / (${s.b} + ${s.d}).`, `Det blir ${nd(100 * s.d / (s.b + s.d), 0)} % för köparna.`],
    why: `Köparna betalar ${nd(o.Pb - 30, 1)} kr av ${t} kr (${nd(100 * o.buyerShare, 0)} %), säljarna ${nd(30 - o.Ps, 1)} kr. Den sida som har svårast att ändra sig bär mest. Det är en anledning till att skatter på sådant som folk köper ändå, som bensin och tobak, ger staten mycket pengar.`,
    show: (m) => m.set({ t, b: s.b, d: s.d }) });
}
function gNewQ() {
  const s = taxSet();
  return numT({ prompt: `Efterfrågan: <b>${dEq(s.b)}</b>. Utbud utan skatt: <b>${sEq(s.d)}</b>. Med en skatt på <b>${s.t} kr</b> betalar köparna <b>${nd(s.Pb, 2)} kr</b>. Hur många säljs nu per dag?`, ans: s.Q, unit: 'st',
    hints: ['Köparnas pris bestämmer hur många som köps.', `Sätt in P = ${nd(s.Pb, 2)} i efterfrågan.`, `${fmt(T0.Q + s.b * T0.P)} − ${s.b} · ${nd(s.Pb, 2)}.`],
    why: `${fmt(T0.Q + s.b * T0.P)} − ${s.b} · ${nd(s.Pb, 2)} = ${fmt(s.Q)}. Kontroll med säljarnas pris ${nd(s.Ps, 2)} kr i utbudet: samma antal. ${fmt(300 - s.Q)} färre affärer än utan skatt.`, sol: st(s.Q),
    miss: (v) => (v === 300 ? 'Det är antalet utan skatt.' : null), show: (m) => m.set({ t: s.t, b: s.b, d: s.d }) });
}
function gRevGoal(lv) {
  const R = lv >= 3 ? 2400 : 1800, N = lv >= 3 ? 180 : 200, rev = (t) => taxOutcome(t, 20, 10).rev, Q = (t) => taxOutcome(t, 20, 10).Q;
  let tt = 0; while (!(rev(tt) >= R && Q(tt) >= N) && tt < 45) tt++;
  return { kind: 'live', prompt: `Utmaning: staten vill få in <b>minst ${fmt(R)} kr per dag</b> i skatt men att det ändå säljs <b>minst ${N} styck</b> per dag. Ställ in en skatt som klarar båda.`,
    model: (m) => m.set({ t: 0, b: 20, d: 10 }, { lock: ['b', 'd'] }), target: { t: tt }, reveal: (m) => m.set({ t: tt, b: 20, d: 10 }, { lock: ['b', 'd'] }),
    check: (s) => (s.t <= 0 ? 'Det behövs en skatt, inte ett bidrag.' : s.rev < R - 1e-6 ? `Staten får bara ${kr(s.rev)}.` : s.Q < N - 1e-6 ? `Bara ${fmt(Math.round(s.Q))} säljs.` : true),
    hints: ['En högre skatt ger mer per styck – men färre säljs.', 'Hitta först den lägsta skatt som ger tillräckligt med pengar. Hitta sedan den högsta som ger tillräckligt många sålda.', `Allt från ${tt} kr och uppåt en bit fungerar.`],
    why: (() => { let hi = tt; while (rev(hi + 1) >= R && Q(hi + 1) >= N) hi++; return `Alla skatter från ${tt} kr till ${hi} kr fungerar – flera lösningar. Lägre ger för lite pengar, högre ger för få affärer.`; })(),
    solution: 'Modellen visar en möjlig lösning.' };
}
function gRevSteps() {
  const s = taxSet();
  return stepsT({ prompt: `Efterfrågan: <b>${dEq(s.b)}</b>. Utbud utan skatt: <b>${sEq(s.d)}</b>. Staten inför en skatt på <b>${s.t} kr per styck</b>. Hur mycket får staten in?`,
    steps: [{ ask: 'Köparnas pris (kr):', answer: s.Pb, done: `Köparna betalar ${nd(s.Pb, 2)} kr`, miss: () => `Byt P mot (P − ${s.t}) i utbudet och sätt lika med efterfrågan.` },
      { ask: 'Antal sålda per dag:', answer: s.Q, done: `Det säljs ${fmt(s.Q)} per dag`, miss: () => 'Sätt in köparnas pris i efterfrågan.' },
      { ask: 'Statens intäkt per dag (kr):', answer: s.t * s.Q, done: `Staten får ${s.t} · ${fmt(s.Q)} = ${kr(s.t * s.Q)}`, miss: () => 'Skatten gånger antalet som säljs.' }],
    hints: ['Säljarna får P − skatten.', `${dEq(s.b).slice(4)} = ${sEq(s.d).slice(4).replace('P', `(P − ${s.t})`)}.`, 'Intäkten är skatten gånger det nya antalet.'],
    why: `${nd(s.Pb, 2)} kr, ${fmt(s.Q)} styck och ${kr(s.t * s.Q)} till staten. Utan att antalet minskade hade det varit ${kr(s.t * 300)} – men en skatt minskar alltid handeln när både köpare och säljare kan ändra sig.`, comma: true,
    show: (m) => m.set({ t: s.t, b: s.b, d: s.d }) });
}
function gSubCost() {
  const s = pick([{ b: 20, d: 10, s: 6 }, { b: 10, d: 10, s: 6 }, { b: 20, d: 20, s: 4 }, { b: 10, d: 30, s: 4 }]), o = taxOutcome(-s.s, s.b, s.d), cost = s.s * o.Q;
  return numT({ prompt: `Efterfrågan: <b>${dEq(s.b)}</b>. Utbud: <b>${sEq(s.d)}</b>. Kommunen ger säljarna ett <b>bidrag på ${s.s} kr</b> per såld vara. Då säljs <b>${fmt(o.Q)}</b> per dag i stället för 300. Vad kostar bidraget kommunen per dag?`, ans: cost, unit: 'kr',
    hints: ['Bidraget betalas för varje vara som säljs.', 'Vilket antal gäller med bidraget?', `${s.s} · ${fmt(o.Q)}.`],
    why: `${s.s} · ${fmt(o.Q)} = ${kr(cost)}. Med 300 hade det blivit ${kr(s.s * 300)} – men bidraget gör att det säljs fler, så det blir dyrare än man först tror.`, sol: kr(cost),
    miss: (v) => (v === s.s * 300 ? 'Bidraget gör att fler säljs – räkna med det nya antalet.' : null), show: (m) => m.set({ t: -s.s, b: s.b, d: s.d }) });
}
function gMust() {
  return choiceT({ prompt: 'En medicin som patienterna <b>måste</b> ha: de köper lika många vad den än kostar. Staten lägger en skatt på 10 kr per förpackning. Vem bär skatten?',
    options: ['Patienterna – priset stiger med hela 10 kr', { t: 'Säljarna – de betalar in den', miss: 'Säljarna kan höja priset utan att tappa en enda köpare. Gör de det?' }, { t: 'Hälften var', miss: 'Hälften var blir det bara när båda sidor är lika känsliga för priset.' }],
    hints: ['Hur många färre köps om priset stiger? Titta på köparnas reglage i modellen.', 'Köparnas andel = säljarnas tal / (köparnas tal + säljarnas tal). Vad blir det om köparnas tal är 0?', 'd / (0 + d) = 1.'],
    why: 'Köparnas andel är d / (b + d). När köparna inte kan ändra sig (b = 0) blir den 1 – hela skatten. Därför är det ett etiskt val vad man lägger skatt på: det som folk måste ha drabbar köparna fullt ut.' });
}
function gMaxRev() {
  const rev = (t) => taxOutcome(t, 20, 10).rev; let best = 0; for (let t = 0; t <= 45; t++) best = Math.max(best, rev(t));
  return { kind: 'live', prompt: 'Utmaning (Kluring): hitta den skatt per styck som ger staten <b>så mycket pengar som möjligt</b>. Köparnas och säljarnas reglage är låsta.',
    model: (m) => m.set({ t: 6, b: 20, d: 10 }, { lock: ['b', 'd'] }), target: { t: 22 }, reveal: (m) => m.set({ t: 22, b: 20, d: 10 }, { lock: ['b', 'd'] }),
    check: (s) => (s.rev < best - 0.01 ? `Staten får ${kr(s.rev)} – det går att få in mer.` : true),
    hints: ['Prova en låg och en hög skatt. Vad händer med intäkten?', 'Intäkten = skatt · antal. Antalet är 300 − 20 · 10 / 30 · skatt = 300 − (20/3) · skatt.', 'Intäkten är 0 vid skatten 0 och vid 45 kr (då säljs inget). En sådan kurva har sin topp mitt emellan.'],
    why: `Toppen ligger mitt emellan 0 och 45: 22,5 kr. Med hela kronor ger 22 kr och 23 kr båda ${kr(best)}. En högre skatt ger <i>mindre</i> pengar, eftersom handeln krymper mer än skatten växer.`,
    solution: 'Modellen visar 22 kr.' };
}
function gDWL() {
  const s = taxSet(), dw = s.t * (300 - s.Q) / 2;
  return numT({ prompt: `Med en skatt på <b>${s.t} kr</b> minskar handeln från 300 till <b>${fmt(s.Q)}</b> styck per dag. Affärerna som försvann var värda något för både köpare och säljare. Ekonomer mäter förlusten som triangeln i diagrammet: bas = skatten, höjd = antal affärer som försvann. Hur stor är förlusten i kronor per dag?`, ans: dw, unit: 'kr', comma: true,
    hints: ['Triangelns area = bas · höjd / 2.', `Basen är skatten (${s.t} kr), höjden är 300 − ${fmt(s.Q)} = ${fmt(300 - s.Q)}.`, `${s.t} · ${fmt(300 - s.Q)} / 2.`],
    why: `${s.t} · ${fmt(300 - s.Q)} / 2 = ${kr(dw, 1)} per dag. Det är värde som varken köpare, säljare eller staten får – därför kallas det <b>dödviktsförlust</b>. Skatten är ändå ofta värd det, om pengarna gör nytta eller om varan skadar andra.`, sol: kr(dw, 1),
    show: (m) => m.set({ t: s.t, b: s.b, d: s.d }) });
}
function gDouble() {
  const t = pick([6, 9]), r1 = taxOutcome(t, 20, 10).rev, r2 = taxOutcome(2 * t, 20, 10).rev;
  return choiceT({ prompt: `Skatten är ${t} kr per styck och ger staten ${kr(r1)} per dag. Staten fördubblar skatten till ${2 * t} kr. Fördubblas intäkten?`,
    options: [`Nej – den blir mindre än dubbelt så stor (${kr(r2)})`, { t: `Ja – dubbel skatt ger ${kr(2 * r1)}`, miss: 'Säljs lika många när skatten är dubbelt så hög?' }, { t: 'Den blir mer än dubbelt så stor', miss: 'Intäkten = skatt · antal. Skatten dubblas – vad händer med antalet?' }],
    hints: ['Intäkten är skatt gånger antal.', 'När skatten stiger minskar antalet.', `Antalet vid ${2 * t} kr: ${fmt(taxOutcome(2 * t, 20, 10).Q)}.`],
    why: `${2 * t} · ${fmt(taxOutcome(2 * t, 20, 10).Q)} = ${kr(r2)}, inte ${kr(2 * r1)}. Varje höjning krymper handeln – och över 22,5 kr ger en höjning till och med <i>mindre</i> pengar.`, show: (m) => m.set({ t: 2 * t, b: 20, d: 10 }) });
}

// =========================================================================================
// Station 3: Monopolet – the only ferry, and what competition would do
// =========================================================================================
function gProfitAt() {
  const P = pick([20, 25, 30, 40, 45, 50]), c = pick([5, 10, 15]), F = pick([1000, 2000]), Q = 600 - 10 * P, pr = (P - c) * Q - F;
  return stepsT({ prompt: `Färjan till ön: efterfrågan <b>${eqD(600, 10)}</b> (resenärer per dag). Varje resenär kostar rederiet <b>${c} kr</b>, och de fasta kostnaderna är <b>${fmt(F)} kr</b> per dag. Biljetten kostar <b>${P} kr</b>.`,
    steps: [{ ask: 'Antal resenärer per dag:', answer: Q, done: `600 − 10 · ${P} = ${Q} resenärer`, miss: () => 'Sätt in priset i efterfrågan.' },
      { ask: 'Intäkt per dag (kr):', answer: P * Q, done: `Intäkt ${P} · ${Q} = ${fmt(P * Q)} kr`, miss: () => 'Pris gånger antal resenärer.' },
      { ask: 'Vinst per dag (kr):', answer: pr, done: `Vinst ${fmt(P * Q)} − ${c} · ${Q} − ${fmt(F)} = ${fmt(pr)} kr`, miss: () => 'Dra av kostnaden för alla resenärer och de fasta kostnaderna.' }],
    hints: ['Hur många reser vid det priset?', 'Intäkt = pris · antal.', 'Vinst = intäkt − kostnad per resenär · antal − fasta kostnader.'],
    why: `${Q} resenärer, intäkt ${fmt(P * Q)} kr, vinst ${fmt(pr)} kr. Samma sak kortare: (pris − kostnad) · antal − fasta = (${P} − ${c}) · ${Q} − ${fmt(F)}.`, unit: '',
    show: (m) => m.set({ price: P, c, F }) });
}
function gHigher() {
  const c = 10, F = 2000, [P1, P2] = pick([[30, 40], [40, 50], [20, 30], [35, 45], [25, 35]]), p1 = monoProfit(P1, c, F), p2 = monoProfit(P2, c, F), diff = p2 - p1;
  const right = diff > 0 ? `Ja – vinsten ökar med ${kr(diff)}` : diff < 0 ? `Nej – vinsten minskar med ${kr(-diff)}` : 'Den blir exakt lika stor';
  const all = [`Ja – vinsten ökar med ${kr(Math.abs(diff) || 1000)}`, `Nej – vinsten minskar med ${kr(Math.abs(diff) || 1000)}`, 'Den blir exakt lika stor'];
  return choiceT({ prompt: `Färjan: efterfrågan ${eqD(600, 10)}, kostnad ${c} kr per resenär, fasta kostnader ${fmt(F)} kr per dag. Du höjer biljettpriset från <b>${P1} kr</b> till <b>${P2} kr</b>. Ökar vinsten?`,
    options: [right, ...all.filter((x) => !x.startsWith(right.slice(0, 3))).map((t) => ({ t, miss: 'Räkna ut vinsten vid båda priserna: (pris − kostnad) · antal − fasta.' }))],
    hints: ['Ett högre pris ger mer per resenär – men färre resenärer.', `Vid ${P1} kr: (${P1} − ${c}) · ${600 - 10 * P1} − ${fmt(F)}.`, `Vid ${P2} kr: (${P2} − ${c}) · ${600 - 10 * P2} − ${fmt(F)}.`],
    why: `${P1} kr ger ${kr(p1)} i vinst, ${P2} kr ger ${kr(p2)}. ${diff === 0 ? 'Lika! Priserna ligger lika långt från toppen (35 kr) – vinstkurvan är symmetrisk.' : diff > 0 ? 'Du närmar dig toppen vid 35 kr.' : 'Du har passerat toppen vid 35 kr: resenärerna som försvinner kostar mer än du tjänar på priset.'}`,
    show: (m) => m.set({ price: P2, c, F }) });
}
const COMPQ = [
  { t: 'Ett nytt rederi börjar köra samma sträcka som din färja. Vad händer troligen med biljettpriset?', r: 'Det pressas nedåt – rederierna tävlar om resenärerna', w: [['Det stiger – det blir fler som delar på kostnaderna', 'Varför skulle resenärerna välja den som är dyrast?'], ['Ingenting – priset är redan bestämt', 'Om du har 35 kr och den andra 30 kr – vem väljer resenärerna?']], why: 'Med konkurrens kan resenärerna välja. Den som sänker priset lite tar många kunder, så priset pressas ner mot vad en resa kostar att köra. Monopolet förlorar sin vinst.' },
  { t: 'Varför kan ett monopol ta ett högre pris än företag på en marknad med konkurrens?', r: 'Kunderna kan inte välja någon annan', w: [['Det har alltid högre kostnader', 'Kostnaden behöver inte vara högre – det är priset som är det.'], ['Det är förbjudet att sänka priset', 'Det är inte förbjudet – det lönar sig bara inte för monopolet.']], why: 'Ett monopol har ingen som kan ta kunderna om priset är högt. Det väljer det pris som ger mest vinst – högre än kostnaden, och med färre kunder än vid konkurrens.' },
];
function gComp() {
  const q2 = pick(COMPQ);
  return choiceT({ prompt: q2.t, options: [q2.r, ...q2.w.map(([t, miss]) => ({ t, miss }))], hints: ['Tänk dig att du är resenär. Vad gör du om det finns två färjor?', 'Den som har lägst pris får flest kunder.', 'Hur lågt kan priset gå innan det inte lönar sig att köra?'], why: q2.why, show: (m) => m.set({ price: 35, c: 10, F: 2000, comp: true }) });
}
function gTable() {
  const c = pick([0, 10, 20]), best = (60 + c) / 2, prices = shuffle([...new Set([best, best - 10, best + 10, best - 5, best + 5 + (c === 20 ? 0 : 10)])]).filter((p) => p > c && p < 60).slice(0, 4);
  if (!prices.includes(best)) prices[0] = best;
  const rows = [...prices].sort((a, b) => a - b).map((p) => `<tr><td>${p} kr</td><td>${600 - 10 * p}</td></tr>`).join('');
  return choiceT({ prompt: `Färjan: kostnaden är <b>${c} kr per resenär</b>. Tabellen visar hur många som reser vid olika priser. Vilket av priserna ger störst vinst? <table class="tbl small"><tr><th>Pris</th><th>Resenärer</th></tr>${rows}</table>`,
    options: [`${best} kr`, ...prices.filter((p) => p !== best).map((p) => ({ t: `${p} kr`, miss: `Vid ${p} kr: (${p} − ${c}) · ${600 - 10 * p} = ${fmt((p - c) * (600 - 10 * p))} kr före fasta kostnader. Jämför med de andra.` }))],
    hints: ['De fasta kostnaderna är lika vid alla priser – de påverkar inte vilket pris som är bäst.', 'Räkna (pris − kostnad) · resenärer för varje rad.', `Vid ${best} kr: (${best} − ${c}) · ${600 - 10 * best} = ${fmt((best - c) * (600 - 10 * best))}.`],
    why: `(${best} − ${c}) · ${600 - 10 * best} = ${fmt((best - c) * (600 - 10 * best))} kr är störst. Det bästa priset ligger mitt emellan kostnaden (${c} kr) och priset där ingen reser (60 kr).`, show: (m) => m.set({ price: best, c, F: 2000 }) });
}
function gRevProfit() {
  return choiceT({ prompt: 'Färjan: efterfrågan Q = 600 − 10P, kostnad 10 kr per resenär. Ger samma pris störst <b>intäkt</b> och störst <b>vinst</b>?',
    options: ['Nej – störst intäkt vid 30 kr, störst vinst vid 35 kr', { t: 'Ja – mest pengar in betyder mest vinst', miss: 'Varje resenär kostar 10 kr. Lönar sig den sista resenären som kommer med när du sänker från 35 kr till 30 kr?' }, { t: 'Nej – störst vinst vid 30 kr, störst intäkt vid 35 kr', miss: 'Räkna intäkten P · (600 − 10P) vid 30 kr och vid 35 kr.' }],
    hints: ['Intäkt = P · (600 − 10P). Vinst = (P − 10) · (600 − 10P) − fasta.', 'Båda är 0 vid P = 60. Intäkten är 0 vid P = 0, vinsten (före fasta) vid P = 10.', 'Toppen ligger mitt emellan nollställena.'],
    why: 'Intäkten 30 · 300 = 9 000 kr är störst vid 30 kr (mitt emellan 0 och 60). Men varje resenär kostar 10 kr, så vinsten är störst vid 35 kr (mitt emellan 10 och 60): 25 · 250 = 6 250 kr före fasta kostnader, mot 20 · 300 = 6 000 kr vid 30 kr.', show: (m) => m.set({ price: 35, c: 10, F: 2000 }) });
}
function gCompQ() {
  const c = pick([10, 14, 20, 24]), qc = 600 - 10 * c, qm = qc / 2;
  return numT({ prompt: `Färjan: efterfrågan <b>${eqD(600, 10)}</b>, kostnad <b>${c} kr</b> per resenär. Om det i stället fanns <b>full konkurrens</b> skulle priset pressas ner till kostnaden. Hur många skulle då resa per dag?`, ans: qc, unit: 'st',
    hints: ['Vid konkurrens blir priset lika med kostnaden per resenär.', `P = ${c}.`, `600 − 10 · ${c}.`],
    why: `${qc} resenärer. Monopolet väljer priset ${(60 + c) / 2} kr och får ${qm} resenärer – exakt hälften. Resten blir aldrig av, fast de hade varit villiga att betala mer än resan kostar.`, sol: st(qc), show: (m) => m.set({ price: c, c, F: 2000 }) });
}
function gBestPrice() {
  const ab = pick([[600, 10], [400, 10], [800, 10], [300, 5], [900, 15]]), [a, b] = ab, top = a / b, c = pick([0, 4, 10, 20].filter((x) => x < top - 8)), P = (top + c) / 2;
  return numT({ prompt: `Ett företag är ensamt om att sälja en vara. Efterfrågan: <b>${eqD(a, b)}</b>. Varje vara kostar <b>${c} kr</b> att göra. Vilket pris ger störst vinst?`, ans: P, unit: 'kr', comma: true,
    hints: ['Vid vilka två priser blir vinsten (före fasta kostnader) exakt 0?', `När priset är ${c} kr (ingen marginal) och när ingen köper: ${fmt(a)} − ${b}P = 0 ger P = ${nd(top, 1)} kr.`, `Vinstkurvan är en parabel och symmetrisk – toppen ligger mitt emellan: (${c} + ${nd(top, 1)}) / 2.`],
    why: `(${c} + ${nd(top, 1)}) / 2 = ${nd(P, 1)} kr. Vinsten (P − ${c})(${fmt(a)} − ${b}P) är en andragradsfunktion med nollställena ${c} och ${nd(top, 1)}, och toppen ligger mitt emellan.`, sol: kr(P, 1),
    miss: (v) => (near(v, top / 2) ? 'Det priset ger störst intäkt. Glöm inte kostnaden per vara.' : near(v, c) ? 'Då blir vinsten noll – det är priset vid full konkurrens.' : null),
    show: a === 600 && b === 10 ? (m) => m.set({ price: Math.round(P), c, F: 0 }) : null });
}
function gFixed() {
  return choiceT({ prompt: 'Hyran för färjans brygga höjs med 3 000 kr per dag (en <b>fast</b> kostnad – den är lika stor hur många som än reser). Vad är klokt att göra med biljettpriset?',
    options: ['Behålla det – det bästa priset ändras inte, bara vinsten minskar', { t: 'Höja det för att täcka den nya kostnaden', miss: 'Prova i modellen: flytta toppen på vinstkurvan när de fasta kostnaderna ändras?' }, { t: 'Sänka det för att få fler resenärer', miss: 'Fler resenärer ändrar inte hyran. Var ligger toppen på vinstkurvan?' }],
    hints: ['Vinst = (P − kostnad per resenär) · antal − fasta.', 'De fasta kostnaderna dras av lika mycket vid alla priser.', 'Hela vinstkurvan flyttas ner 3 000 kr – toppen ligger kvar vid samma pris.'],
    why: 'En fast kostnad flyttar hela vinstkurvan nedåt men inte i sidled: 35 kr är fortfarande bäst. Bara kostnader <i>per resenär</i> påverkar priset. (Blir vinsten negativ vid bästa priset kan det i stället löna sig att sluta köra.)', show: (m) => m.set({ price: 35, c: 10, F: 5000 }) });
}
function gProfitGoal(lv) {
  const X = lv >= 4 ? 3000 : 3500, prof = (P) => monoProfit(P, 10, 2000);
  let lo = 0; while (prof(lo) < X) lo++;
  const most = lv >= 4;
  return { kind: 'live', prompt: most ? `Utmaning (Kluring): få <b>minst ${fmt(X)} kr</b> i vinst per dag – med <b>så många resenärer som möjligt</b>. Kostnaderna är låsta.` : `Utmaning: få <b>minst ${fmt(X)} kr</b> i vinst per dag. Kostnaderna är låsta.`,
    model: (m) => m.set({ price: 55, c: 10, F: 2000 }, { lock: ['c', 'F'] }), target: { price: lo }, reveal: (m) => m.set({ price: lo, c: 10, F: 2000 }, { lock: ['c', 'F'] }),
    check: (s) => (s.profit < X - 1e-6 ? `Vinsten är ${kr(s.profit)}.` : most && s.price > lo ? `Det fungerar – men du kan få fler resenärer. Går det med ett lägre pris?` : true),
    hints: ['Dra i priset och titta på vinstkurvan.', most ? 'Fler resenärer betyder lägre pris. Sänk priset så länge vinsten räcker.' : 'Alla priser där vinstkurvan ligger över målet fungerar.', `Lägsta pris som räcker: ${lo} kr.`],
    why: (() => { let hi = lo; while (prof(hi + 1) >= X) hi++; return most ? `${lo} kr ger ${kr(prof(lo))} och ${600 - 10 * lo} resenärer. ${lo - 1} kr ger bara ${kr(prof(lo - 1))}. Ett företag kan välja att ta lite mindre vinst för att fler ska kunna åka.` : `Alla priser från ${lo} kr till ${hi} kr fungerar – flera vägar. Lägre pris ger fler resenärer, högre pris färre.`; })(),
    solution: 'Modellen visar en möjlig lösning.' };
}
function gPassOn() {
  const c1 = pick([4, 10, 16]), k = pick([4, 8, 10]), P1 = (60 + c1) / 2, P2 = (60 + c1 + k) / 2;
  return numT({ prompt: `Färjan: efterfrågan ${eqD(600, 10)}. Kostnaden per resenär stiger från <b>${c1} kr</b> till <b>${c1 + k} kr</b> (dyrare bränsle). Rederiet väljer alltid det pris som ger störst vinst. Hur många kronor höjs biljettpriset?`, ans: P2 - P1, unit: 'kr', comma: true,
    hints: ['Bästa priset ligger mitt emellan kostnaden och 60 kr.', `Före: (${c1} + 60) / 2 = ${nd(P1, 1)} kr.`, `Efter: (${c1 + k} + 60) / 2.`],
    why: `${nd(P1, 1)} kr → ${nd(P2, 1)} kr: en höjning med ${nd(P2 - P1, 1)} kr, alltså <b>hälften</b> av kostnadsökningen. Mönster: med rak efterfrågan för monopolet över halva kostnadsökningen till kunderna – resten tar det själv.`, sol: kr(P2 - P1, 1),
    miss: (v) => (v === k ? 'Då skulle hela ökningen läggas på priset. Lönar det sig, när fler då slutar åka?' : null), show: (m) => m.set({ price: Math.round(P2), c: c1 + k, F: 2000 }) });
}
function gHalf() {
  return choiceT({ prompt: 'I alla exempel här säljer monopolet <b>hälften så mycket</b> som en marknad med full konkurrens. Gäller det <b>alltid</b> när efterfrågan är en rät linje Q = a − bP och kostnaden per styck är fast (c kr)?',
    options: ['Ja – monopolet säljer (a − bc)/2 och konkurrensen a − bc', { t: 'Nej – det var en slump i de här exemplen', miss: 'Räkna allmänt: vilket pris väljer monopolet, och hur många köper då?' }, { t: 'Nej – ett monopol säljer alltid fler, det har ju ingen konkurrens', miss: 'Monopolet tjänar på att hålla priset uppe – då köper färre.' }],
    hints: ['Vid konkurrens är priset c, så det säljs a − bc.', 'Monopolets pris är mitt emellan c och a/b: (c + a/b)/2.', 'Sätt in det i efterfrågan: a − b · (c + a/b)/2 = (a − bc)/2.'],
    why: 'a − b(c + a/b)/2 = a − bc/2 − a/2 = (a − bc)/2 – exakt hälften av konkurrensens a − bc, för alla a, b och c. Det är ett <i>bevis</i>, inte bara exempel. (Med en krokig efterfrågekurva behöver det inte bli exakt hälften.)' });
}

// =========================================================================================
// Station 4: Fångarnas dilemma – game theory
// =========================================================================================
function mkPD() { const R = pick([3, 4, 5, 6]), P = ri(1, R - 1), T = R + ri(1, 3); return { R, T, S: 0, P }; }
function gBestReply() {
  const M = mkPD(), rh = Math.random() < 0.5;
  const mine = rh ? [M.T, M.R] : [M.P, M.S];
  return choiceT({ prompt: `Vinsttabellen visar er vinst per vecka i tusental kronor (<b>din</b> · rivalens). Du får veta att rivalen <b>${rh ? 'behåller sitt höga pris' : 'sänker priset'}</b> den här veckan. Vad ger <b>dig</b> mest?${matrixHTML(M)}`,
    options: [`Sänka priset – du får ${mine[0]} i stället för ${mine[1]}`, { t: `Behålla högt pris – du får ${mine[1]}`, miss: `Titta i kolumnen där rivalen ${rh ? 'har högt pris' : 'sänker'}. Vilken rad ger dig mest?` }, { t: 'Det spelar ingen roll', miss: 'Jämför de två talen i din kolumn – de är inte lika.' }],
    hints: [`Titta bara i kolumnen »Rivalen: ${rh ? 'högt pris' : 'sänker'}».`, 'Det fetstilta talet är ditt.', `Jämför ${mine[0]} och ${mine[1]}.`],
    why: `${mine[0]} > ${mine[1]}. Och ${rh ? `om rivalen i stället sänker får du ${M.P} mot ${M.S}` : `om rivalen i stället har högt pris får du ${M.T} mot ${M.R}`} – att sänka är bäst <i>vad rivalen än gör</i>. Det kallas en <b>dominant strategi</b>.`, show: (m) => m.set({ M, mine: [] }) });
}
function gDominant() {
  const M = mkPD();
  return choiceT({ prompt: `Finns det ett val som är bäst för dig <b>vad rivalen än gör</b>?${matrixHTML(M)}`,
    options: [`Ja – att sänka priset (${M.T} > ${M.R} och ${M.P} > ${M.S})`, { t: `Ja – att behålla högt pris (då kan ni båda få ${M.R})`, miss: `Högt pris är bäst för er <i>tillsammans</i>. Men om rivalen har högt pris – vad ger <i>dig</i> mest?` }, { t: 'Nej – det beror på vad rivalen gör', miss: 'Jämför raderna kolumn för kolumn. Vinner samma rad båda gångerna?' }],
    hints: ['Gå igenom en kolumn i taget.', `Rivalen har högt pris: ${M.R} eller ${M.T}? Rivalen sänker: ${M.S} eller ${M.P}?`, 'Vinner samma val i båda kolumnerna?'],
    why: `Sänka vinner i båda kolumnerna. Men om båda sänker får ni ${M.P} var i stället för ${M.R}. Det är <b>fångarnas dilemma</b>: det som är smart för var och en blir dåligt för båda.`, show: (m) => m.set({ M, mine: [] }) });
}
function gTogether() {
  const M = mkPD();
  return numT({ prompt: `Båda kaféerna sänker priset, eftersom det är bäst för var och en. Hur mycket <b>mer</b> skulle de tjäna <b>tillsammans</b> per vecka om båda i stället höll högt pris? Svara i tusental kronor.${matrixHTML(M)}`, ans: 2 * (M.R - M.P), unit: 'tkr',
    hints: ['Hur mycket får de tillsammans när båda sänker?', `Båda sänker: ${M.P} + ${M.P}. Båda högt: ${M.R} + ${M.R}.`, `${2 * M.R} − ${2 * M.P}.`],
    why: `Tillsammans ${2 * M.R} i stället för ${2 * M.P}: ${2 * (M.R - M.P)} tusen kronor mer per vecka. Men ingen av dem kan lita på att den andra håller sitt pris.`, sol: tk(2 * (M.R - M.P)),
    miss: (v) => (v === M.R - M.P ? 'Det är för ett kafé. Frågan gäller båda tillsammans.' : null), show: (m) => m.set({ M, mine: [] }) });
}
const PLAYS = [
  { opp: 'nice', plan: 'alltid sänker priset', mine: () => Array(10).fill('D') },
  { opp: 'tft', plan: 'alltid sänker priset', mine: () => Array(10).fill('D') },
  { opp: 'tft', plan: 'alltid behåller högt pris', mine: () => Array(10).fill('C') },
  { opp: 'grim', plan: 'har högt pris vecka 1–5 och sedan sänker resten av tiden', mine: () => [...Array(5).fill('C'), ...Array(5).fill('D')] },
  { opp: 'tft', plan: 'varannan vecka sänker (vecka 1, 3, 5 …) och varannan har högt pris', mine: () => Array.from({ length: 10 }, (_, i) => (i % 2 ? 'C' : 'D')) },
];
function playOut(opp, mine, M = PD) { let me = 0, them = 0; const th = []; mine.forEach((m, i) => { const o = oppMove(opp, mine.slice(0, i)); th.push(o); me += pay(m, o, M); them += pay(o, m, M); }); return { me, them, th }; }
function gRepeat() {
  const p = pick(PLAYS), mine = p.mine(), r = playOut(p.opp, mine);
  return numT({ prompt: `Tio veckor med standardtabellen (båda högt 3 · 3, du sänker ensam 5 · 0, båda sänker 1 · 1). Rivalen är <b>${OPP[p.opp].name}</b>: den ${OPP[p.opp].how}. Du ${p.plan}. Hur mycket får du totalt (tusental kronor)?`, ans: r.me, unit: 'tkr',
    hints: ['Gå vecka för vecka: vad väljer rivalen, och vad får du?', `Rivalens val vecka 1–10: ${r.th.map((x) => (x === 'C' ? 'högt' : 'sänk')).join(', ')}.`, `Dina vinster: ${mine.map((m, i) => pay(m, r.th[i])).join(' + ')}.`],
    why: `Du får ${r.me}, rivalen ${r.them}. ${p.opp === 'tft' && p.plan.startsWith('alltid sänker') ? 'Härmaren straffar dig från vecka 2 – att alltid hålla högt pris hade gett 30.' : p.opp === 'nice' ? 'Mot någon som aldrig hämnas lönar det sig att sänka – men det är ovanligt att rivaler är så snälla i längden.' : p.opp === 'grim' ? 'Långsint förlåter aldrig: efter ditt första lågpris får du 1 i veckan resten av matchen.' : 'Härmaren svarar alltid på din förra vecka.'}`, sol: tk(r.me),
    show: (m) => m.set({ opp: p.opp, mine }) });
}
const NOTPD = [
  { M: { R: 5, T: 3, S: 2, P: 1 }, ans: 'coop' },     // high price is best whatever the rival does
  { M: { R: 5, T: 3, S: 0, P: 2 }, ans: 'dep' },      // best choice depends on the rival (coordination)
];
function gIsPD() {
  const r = Math.random(), c = r < 0.4 ? { M: mkPD(), ans: 'pd' } : pick(NOTPD), M = c.M;
  const A = { pd: 'Ja – att sänka är bäst för var och en, men båda förlorar på att båda gör det', coop: 'Nej – här är högt pris bäst för dig vad rivalen än gör', dep: 'Nej – här beror ditt bästa val på vad rivalen gör' };
  return choiceT({ prompt: `Är det här ett <b>fångarnas dilemma</b>? (Talen: <b>din</b> vinst · rivalens.)${matrixHTML(M)}`,
    options: [A[c.ans], ...Object.keys(A).filter((k) => k !== c.ans).map((k) => ({ t: A[k], miss: 'Jämför raderna i en kolumn i taget: vad är bäst för dig om rivalen har högt pris? Om rivalen sänker?' }))],
    hints: ['Om rivalen har högt pris – vad ger dig mest?', 'Om rivalen sänker – vad ger dig mest?', 'Ett dilemma kräver att sänka vinner i båda kolumnerna, men att båda högt ger mer än båda lågt.'],
    why: c.ans === 'pd' ? `Sänka vinner i båda kolumnerna (${M.T} > ${M.R}, ${M.P} > ${M.S}), men båda högt (${M.R}) slår båda lågt (${M.P}). Det är dilemmat.`
      : c.ans === 'coop' ? `Högt pris vinner i båda kolumnerna (${M.R} > ${M.T}, ${M.S} > ${M.P}). Inget dilemma – samarbete lönar sig ändå.`
        : `Har rivalen högt pris är högt bäst (${M.R} > ${M.T}); sänker rivalen är sänka bäst (${M.P} > ${M.S}). Ingen dominant strategi – det gäller att göra som den andra. Det kallas ett <b>koordinationsspel</b>.`,
    show: (m) => m.set({ M, mine: [] }) });
}
const REAL = [
  ['Två länder rustar båda, fast båda hade haft det bättre om ingen rustade', 'Fiskare i samma sjö fiskar var för sig så mycket de kan, och fisken tar slut', 'Två företag lägger allt mer på reklam som tar ut varandra'],
  ['Du väljer mellan två tröjor i en affär', 'Du bestämmer hur mycket du sparar på ditt eget konto', 'Du väljer vilken buss du tar till skolan', 'Du köper en lott'],
];
function gReal() {
  const r = pick(REAL[0]);
  return choiceT({ prompt: 'Vilket av de här är ett <b>fångarnas dilemma</b> i verkligheten?',
    options: [r, ...shuffle(REAL[1]).slice(0, 3).map((t) => ({ t, miss: 'Här bestämmer du ensam. Ett dilemma kräver minst två som påverkar varandras resultat.' }))],
    hints: ['Det behövs minst två som väljer.', 'Var och en tjänar på att »sänka« – men om alla gör det förlorar alla.', 'Leta efter en situation där det som är smart för en blir dåligt för alla.'],
    why: `»${r}« – var och en vinner på att inte samarbeta, men alla förlorar om alla tänker så. Därför behövs ofta avtal, regler eller förtroende: nedrustningsavtal, fiskekvoter, branschregler.` });
}
function gBestTFT() {
  const N = pick([5, 8, 10, 12]), best = (N - 1) * PD.R + PD.T;
  return numT({ prompt: `Du möter <b>Härmaren</b> i <b>${N} veckor</b> (standardtabellen: båda högt 3 · 3, du sänker ensam 5 · 0, båda sänker 1 · 1). Ni vet båda när matchen slutar. Vad är det <b>mesta</b> du kan få totalt?`, ans: best, unit: 'tkr',
    hints: ['Härmaren gör det du gjorde förra veckan. Vad händer om du sänker – nästa vecka?', 'Den sista veckan kommer ingen nästa vecka.', `Högt pris vecka 1–${N - 1} (${PD.R} var vecka), sänk sista veckan (${PD.T}).`],
    why: `${N - 1} · ${PD.R} + ${PD.T} = ${best}. Alltid högt pris ger ${N * PD.R}, alltid sänka bara ${PD.T + (N - 1) * PD.P}. Att växla (sänk, högt, sänk …) ger ${PD.T} + ${PD.S} = 5 per två veckor – mindre än 2 · ${PD.R} = 6.`, sol: tk(best),
    miss: (v) => (v === N * PD.R ? 'Det får du med högt pris hela tiden. Kan du få lite till – när Härmaren inte kan svara?' : null), show: N === 10 ? (m) => m.set({ opp: 'tft', mine: [...Array(9).fill('C'), 'D'] }) : null });
}
function gGrim() {
  const k = ri(3, 8), back = Math.random() < 0.5, mine = Array.from({ length: 10 }, (_, i) => (i < k - 1 ? 'C' : i === k - 1 ? 'D' : back ? 'C' : 'D')), r = playOut('grim', mine);
  return numT({ prompt: `Du möter <b>Långsint</b> i 10 veckor (standardtabellen). Du har högt pris, men <b>sänker i vecka ${k}</b> och ${back ? '<b>går sedan tillbaka till högt pris</b>' : '<b>fortsätter sedan sänka</b>'}. Hur mycket får du totalt?`, ans: r.me, unit: 'tkr',
    hints: ['Långsint har högt pris tills du sänker en gång – sedan sänker den för alltid.', `Vecka 1–${k - 1}: ${PD.R} per vecka. Vecka ${k}: ${PD.T}.`, `Efter vecka ${k} sänker Långsint varje vecka. Du ${back ? 'har högt pris: 0 per vecka' : 'sänker också: 1 per vecka'}.`],
    why: `${k - 1} · 3 + 5 + ${10 - k} · ${back ? 0 : 1} = ${r.me}. ${back ? 'Att gå tillbaka hjälper inte mot Långsint – det förlåter inte, och du får 0 varje vecka.' : 'Efter svikandet blir det 1 per vecka resten av tiden.'}`, sol: tk(r.me),
    show: (m) => m.set({ opp: 'grim', mine }) });
}
function gLiveGame(lv) {
  const opp = lv >= 4 ? 'grim' : 'tft', X = lv >= 4 ? 32 : 30, sol = lv >= 4 ? [...Array(9).fill('C'), 'D'] : Array(10).fill('C');
  return { kind: 'live', prompt: `Utmaning${lv >= 4 ? ' (Kluring)' : ''}: få <b>minst ${X}</b> (tusental kronor) på tio veckor mot <b>${OPP[opp].name}</b>. Spela alla tio veckorna i modellen och tryck Kontrollera.`,
    tip: 'Spela tio veckor i modellen. Tryck <b>Ny match</b> om du vill börja om. Tryck <b>Kontrollera</b> när matchen är slut.',
    model: (m) => m.set({ opp, mine: [] }, { lock: true }), target: { opp, moves: sol }, reveal: (m) => m.set({ opp, mine: sol }, { lock: true }),
    check: (s) => (s.n < WEEKS ? `Du har spelat ${s.n} av ${WEEKS} veckor.` : s.me < X ? `Du fick ${s.me}. Tryck Ny match och prova en annan plan.` : true),
    hints: [`${OPP[opp].name} ${OPP[opp].how}.`, 'Vad händer veckan efter att du sänker?', lv >= 4 ? 'Svik bara när rivalen inte hinner hämnas.' : 'Om ni båda håller högt pris får ni 3 i veckan.'],
    why: lv >= 4 ? 'Högt pris i nio veckor (27) och sänk i sista veckan (5): 32. Sänker du tidigare straffar Långsint dig resten av matchen.' : 'Högt pris hela tiden ger 30, och att sänka bara sista veckan ger 32. Sänker du tidigare härmar rivalen och ni hamnar på 1 i veckan.',
    solution: 'Modellen visar en möjlig plan.' };
}
function gTFTNever() {
  return choiceT({ prompt: 'Kan <b>Härmaren</b> någonsin få <b>fler</b> poäng än sin motståndare i en match?',
    options: ['Nej – den kan bara komma lika eller hamna högst 5 efter', { t: 'Ja – om motståndaren sänker ofta', miss: 'Varje gång Härmaren straffar dig har du först tjänat lika mycket på att sänka. Prova i modellen!' }, { t: 'Ja – den vinner nästan alltid, därför är den bra', miss: 'Spela mot Härmaren och jämför din och dess summa efter varje vecka.' }],
    hints: ['Härmaren sänker aldrig först.', 'När du sänker och den har högt pris går du ifrån med 5. När kan den ta igen det?', 'Den tar igen 5 bara veckan efter att du sänkt – om du då har högt pris. Den hamnar aldrig före.'],
    why: 'Härmaren sänker bara efter dig, så den kan aldrig gå före. Ändå vann just den strategin Robert Axelrods berömda datorturneringar kring 1980: den <i>förlorar</i> varje match, men får många poäng tillsammans med andra som samarbetar. Att »vinna« mot den andra och att få mycket är inte samma sak.' });
}
function gMinT() {
  const R = pick([3, 4, 5, 6]), P = ri(1, R - 1);
  return numT({ prompt: `Båda högt pris ger <b>${R}</b> var. Båda sänker ger <b>${P}</b> var. Om du har högt pris och rivalen sänker får du <b>0</b>. Vilket är det <b>minsta hela tal</b> du måste få när du sänker ensam (och rivalen har högt pris) för att det ska vara ett fångarnas dilemma?`, ans: R + 1, unit: 'tkr',
    hints: ['Att sänka ska vara bäst för dig vad rivalen än gör.', `Om rivalen sänker: ${P} mot 0 – det vinner redan. Om rivalen har högt pris: att sänka måste ge mer än ${R}.`, `Minsta heltal större än ${R}.`],
    why: `Villkoret är frestelse > belöning > straff > lurad: T > ${R} > ${P} > 0. Minsta hela T är ${R + 1}. Med T = ${R} finns det inget som drar mot att sänka när rivalen har högt pris.`, sol: tk(R + 1),
    miss: (v) => (v === R ? `Då ger högt pris och att sänka lika mycket. Det måste vara <i>mer</i> än ${R}.` : null), show: (m) => m.set({ M: { R, T: R + 1, S: 0, P }, mine: [] }) });
}

// =========================================================================================
// Station 5: Kretsloppet – the circular flow and the multiplier
// =========================================================================================
const FLOWS = [
  { n: 'Lön', from: 'företagen', to: 'hushållen', why: 'Hushållen arbetar i företagen och får lön.' },
  { n: 'Köp av varor och tjänster', from: 'hushållen', to: 'företagen', why: 'Hushållen handlar det företagen gör.' },
  { n: 'Inkomstskatt', from: 'hushållen', to: 'staten', why: 'Skatten på lönen går till det offentliga (stat, regioner och kommuner).' },
  { n: 'Barnbidrag och pension', from: 'staten', to: 'hushållen', why: 'Det offentliga för över pengar till hushållen – det kallas transfereringar.' },
  { n: 'Sparande', from: 'hushållen', to: 'banken', why: 'Det hushållen inte gör av med kan de sätta in på banken.' },
  { n: 'Lån till en ny fabrik', from: 'banken', to: 'företagen', why: 'Banken lånar ut det som sparats till företag som vill investera.' },
  { n: 'Ränta på sparpengar', from: 'banken', to: 'hushållen', why: 'Banken betalar ränta till dem som sparar.' },
];
function gFlowDir() {
  const f = pick(FLOWS), pair = (a, b) => `Från ${a} till ${b}`, all = ['företagen', 'hushållen', 'staten', 'banken'];
  const wrongs = shuffle([[f.to, f.from], ...all.flatMap((a) => all.filter((b) => b !== a).map((b) => [a, b]))].filter(([a, b]) => !(a === f.from && b === f.to)));
  const opts = []; for (const w of wrongs) { const t = pair(...w); if (!opts.includes(t)) opts.push(t); if (opts.length === 3) break; }
  if (!opts.includes(pair(f.to, f.from))) opts[0] = pair(f.to, f.from);
  return choiceT({ prompt: `Kretsloppet: <b>${f.n}</b> – från vem till vem går pengarna?`,
    options: [pair(f.from, f.to), ...opts.map((t) => ({ t, miss: 'Fråga dig: vem betalar, och vem får pengarna?' }))],
    hints: ['Vem betalar?', 'Vem får pengarna – och vad får den som betalar tillbaka?', f.why],
    why: `${f.why} Varje flöde av pengar har ett flöde av något annat åt andra hållet: arbete, varor, tjänster eller ränta.`, show: (m) => m.set({ I: 100, c: 80, t: 30 }) });
}
function gKeep() {
  const Y = pick([20000, 25000, 30000]), t = pick([20, 25, 30]), s = pick([10, 20]), keep = Y * (1 - t / 100), buy = keep * (1 - s / 100);
  return numT({ prompt: `Ett hushåll får <b>${fmt(Y)} kr</b> i lön. Skatten är <b>${t} %</b>. Av det som är kvar sparar hushållet <b>${s} %</b>. Hur mycket går tillbaka till företagen som köp?`, ans: buy, unit: 'kr',
    hints: ['Först skatten, sedan sparandet – i den ordningen.', `Efter skatt: ${fmt(Y)} · ${nd(1 - t / 100, 2)} = ${fmt(keep)} kr.`, `Köp: ${fmt(keep)} · ${nd(1 - s / 100, 2)}.`],
    why: `${fmt(Y)} → ${fmt(keep)} kr efter skatt → ${fmt(buy)} kr i köp. Skatt och sparande »läcker« ut ur flödet mellan hushåll och företag; köpen blir nya löner.`, sol: kr(buy),
    miss: (v) => (near(v, Y * (1 - (t + s) / 100), 1) ? `Sparandet räknas på det som är kvar efter skatt, inte på hela lönen.` : near(v, keep, 1) ? 'Det är kvar efter skatt. Hushållet sparar också.' : null) });
}
function gRound(lv) {
  const I = pick([50, 100, 200]), c = pick(lv >= 2 ? [60, 80, 90] : [50, 80, 90]), k = lv >= 2 ? 3 : 2, v = I * (c / 100) ** (k - 1);
  return numT({ prompt: `Staten beställer en ny skola för <b>${I} Mkr</b>. Det blir löner i runda 1. Hushållen handlar för <b>${c} %</b> av det de får (ingen skatt) – det blir löner i nästa runda. Hur stora blir inkomsterna i <b>runda ${k}</b>?`, ans: v, unit: 'Mkr', comma: true,
    hints: ['Varje runda blir en andel av den förra.', `Runda 2: ${I} · ${nd(c / 100, 2)} = ${nd(I * c / 100, 2)}.`, k === 3 ? `Runda 3: ${nd(I * c / 100, 2)} · ${nd(c / 100, 2)}.` : 'Det var runda 2.'],
    why: `${Array.from({ length: k }, (_, i) => nd(I * (c / 100) ** i, 2)).join(' → ')} Mkr. Varje runda multipliceras med ${nd(c / 100, 2)} – det är en geometrisk följd.`, sol: `${nd(v, 2)} Mkr`, show: (m) => m.set({ I: Math.min(200, I), c, t: 0 }) });
}
const CHAINS = [
  { t: 'Riksbanken höjer styrräntan.', r: 'Lån blir dyrare → hushåll och företag lånar och handlar mindre → efterfrågan minskar → priserna stiger långsammare', w: ['Lån blir billigare → hushållen handlar mer → priserna stiger snabbare', 'Bankerna får mindre pengar → de stänger → alla slutar spara', 'Staten får mer skatt → skolorna får mer pengar → fler blir lärare'] },
  { t: 'Många förlorar jobbet i en lågkonjunktur.', r: 'Hushållen får mindre att handla för → företagen säljer mindre → de kan behöva minska personalen ännu mer', w: ['Hushållen sparar mer pengar → bankerna lånar ut mer → arbetslösheten försvinner direkt', 'Priserna stiger → företagen tjänar mer → de anställer fler', 'Staten får in mer skatt → den kan sänka skatten'] },
  { t: 'Staten sänker skatten på inkomster.', r: 'Hushållen får behålla mer → de handlar mer → företagen säljer mer → de kan anställa fler', w: ['Hushållen får behålla mer → de handlar mindre → företagen säljer mindre', 'Staten får in mer pengar direkt → den bygger fler vägar', 'Bankerna får mindre sparpengar → räntan blir noll'] },
];
function gChain() {
  const c = pick(CHAINS);
  return choiceT({ prompt: `Orsak och verkan: <b>${c.t}</b> Vilken kedja stämmer bäst?`, options: [c.r, ...shuffle(c.w).slice(0, 2).map((t) => ({ t, miss: 'Följ pengarna ett steg i taget: vem får mer eller mindre, och vad gör de då?' }))],
    hints: ['Vem påverkas först?', 'Vad gör den som får mer eller mindre pengar?', 'Det ena hushållets köp är det andra hushållets lön.'],
    why: `${c.r}. I kretsloppet hänger allt ihop: en förändring sprider sig från hushåll till företag och tillbaka.` });
}
function gMult() {
  const I = pick([50, 100, 200]), c = pick([50, 75, 80, 90]), Y = I / (1 - c / 100);
  return numT({ prompt: `Staten beställer för <b>${I} Mkr</b>. Hushållen handlar för <b>${c} %</b> av varje inkomst och sparar resten (ingen skatt). Hur stora blir inkomsterna <b>sammanlagt</b>, när alla rundor räknas?`, ans: Y, unit: 'Mkr',
    hints: [`Rundorna: ${I} + ${nd(I * c / 100, 1)} + ${nd(I * (c / 100) ** 2, 1)} + …`, `Kalla summan S. Varje runda är ${nd(c / 100, 2)} av den förra, så S − ${nd(c / 100, 2)} · S = ${I} (allt utom första rundan tar ut varandra).`, `S = ${I} / (1 − ${nd(c / 100, 2)}).`],
    why: `${I} / ${nd(1 - c / 100, 2)} = ${fmt(Y)} Mkr. Varje krona går runt ${nd(1 / (1 - c / 100), 2)} gånger innan den läckt ut som sparande. Det kallas <b>multiplikatorn</b>.`, sol: `${fmt(Y)} Mkr`,
    miss: (v) => (near(v, I + I * c / 100) ? 'Det är bara två rundor. Rundorna fortsätter!' : null), show: I <= 200 ? (m) => m.set({ I, c, t: 0 }) : null });
}
const MT = [{ c: 80, t: 25, Is: [40, 60, 100, 120] }, { c: 75, t: 20, Is: [40, 60, 100, 120] }, { c: 80, t: 50, Is: [60, 120] }, { c: 50, t: 50, Is: [60, 90, 120] }];
function gMultTax() {
  const s = pick(MT), I = pick(s.Is), f = (s.c / 100) * (1 - s.t / 100), Y = I / (1 - f);
  return numT({ prompt: `Staten beställer för <b>${I} Mkr</b>. Skatten är <b>${s.t} %</b>, och av det som är kvar handlar hushållen för <b>${s.c} %</b>. Hur stora blir inkomsterna sammanlagt?`, ans: Y, unit: 'Mkr',
    hints: ['Hur stor del av en inkomst blir köp – och alltså nästa rundas lön?', `${nd(1 - s.t / 100, 2)} · ${nd(s.c / 100, 2)} = ${nd(f, 2)}.`, `${I} / (1 − ${nd(f, 2)}).`],
    why: `Varje runda blir ${nd(f, 2)} av den förra. ${I} / ${nd(1 - f, 2)} = ${fmt(Y)} Mkr. Skatten gör multiplikatorn mindre – men pengarna försvinner inte: de hamnar hos staten.`, sol: `${fmt(Y)} Mkr`,
    miss: (v) => (near(v, I / (1 - s.c / 100), 0.5) ? 'Du glömde skatten. Den tas innan hushållen handlar.' : null), show: (m) => m.set({ I, c: s.c, t: s.t }) });
}
function gLiveMult(lv) {
  const X = lv >= 3 ? 300 : 250;
  return { kind: 'live', prompt: `Utmaning: få beställningen på 100 Mkr att ge <b>minst ${X} Mkr</b> i inkomster sammanlagt. Beställningen är låst.`,
    model: (m) => m.set({ I: 100, c: 60, t: 30 }, { lock: ['I'] }), target: { c: 80, t: X > 250 ? 10 : 25 }, reveal: (m) => m.set({ I: 100, c: 80, t: X > 250 ? 10 : 25 }, { lock: ['I'] }),
    check: (s) => (s.Y < X - 1e-6 ? `Bara ${nd(s.Y, 1)} Mkr.` : true),
    hints: ['Vad gör att mer går vidare till nästa runda?', 'Lägre skatt och större andel köp gör att mer går runt.', `Andelen som går vidare, köp · (1 − skatt), måste vara minst ${nd(1 - 100 / X, 2)}.`],
    why: `Summan blir 100 / (1 − andelen som går vidare). För ${X} Mkr behöver andelen vara minst ${nd(1 - 100 / X, 3)} – till exempel 80 % köp och ${X > 250 ? 10 : 25} % skatt, eller ${X > 250 ? '70' : '60'} % köp och ingen skatt. Flera vägar.`,
    solution: 'Modellen visar en möjlig lösning.' };
}
function gThrift() {
  const c1 = 80, c2 = pick([70, 75]), Y1 = 100 / (1 - c1 / 100), Y2 = 100 / (1 - c2 / 100);
  return choiceT({ prompt: `Modellen: beställning 100 Mkr, ingen skatt. Alla hushåll bestämmer sig för att spara mer – de handlar för <b>${c2} %</b> i stället för ${c1} %. Vad händer med det de sparar <b>totalt</b>?`,
    options: ['Det blir lika mycket – 100 Mkr – för inkomsterna minskar', { t: 'Det ökar – de sparar ju en större del', miss: `En större del – men av vad? Räkna ut inkomsterna: ${fmt(Y1)} Mkr före, ${fmt(Y2)} Mkr efter.` }, { t: 'Det minskar till noll', miss: 'De sparar fortfarande en del av varje inkomst. Räkna!' }],
    hints: ['Hur stora blir inkomsterna sammanlagt med 80 % och med ' + c2 + ' %?', `${fmt(Y1)} Mkr och ${fmt(Y2)} Mkr.`, `Sparat: ${fmt(Y1)} · 0,2 och ${fmt(Y2)} · ${nd(1 - c2 / 100, 2)}.`],
    why: `Före: ${fmt(Y1)} · 0,2 = 100 Mkr sparat. Efter: ${fmt(Y2)} · ${nd(1 - c2 / 100, 2)} = 100 Mkr. Inkomsterna sjönk från ${fmt(Y1)} till ${fmt(Y2)} Mkr – men totalt sparas lika mycket. Det kallas <b>sparsamhetens paradox</b>: det som är klokt för ett hushåll kan i den här enkla modellen göra alla fattigare. (I verkligheten lånas sparandet ut och kan bli investeringar – det finns inte med här.)`,
    show: (m) => m.set({ I: 100, c: c2, t: 0 }) });
}
function gLeak() {
  const s = pick([{ c: 80, t: 25 }, { c: 75, t: 20 }, { c: 90, t: 30 }, { c: 60, t: 10 }]), I = pick([60, 100, 150]);
  return numT({ prompt: `Beställning <b>${I} Mkr</b>, skatt <b>${s.t} %</b>, hushållen handlar för <b>${s.c} %</b> av det som är kvar. När alla rundor är räknade: hur mycket blir <b>skatt + sparande</b> sammanlagt?`, ans: I, unit: 'Mkr', comma: true,
    hints: ['Testa i modellen med olika inställningar. Ser du ett mönster?', 'Varje krona i en runda går till ett av tre ställen: staten, banken eller vidare till nästa runda.', 'Efter oändligt många rundor har allt gått till staten eller banken.'],
    why: `Exakt ${I} Mkr – vad skatten och köpandelen än är. Varje krona av beställningen läcker till slut ut som skatt eller sparande. Algebra: inkomsterna Y = ${I} / (1 − k), och läckan är (1 − k) · Y = ${I}.`, sol: `${I} Mkr`,
    show: (m) => m.set({ I, c: s.c, t: s.t }) });
}
function gFindC() {
  const c = pick([50, 75, 80, 90]), I = pick([50, 100]), Y = I / (1 - c / 100);
  return numT({ prompt: `En beställning på <b>${I} Mkr</b> gav <b>${fmt(Y)} Mkr</b> i inkomster sammanlagt (ingen skatt). Hur många procent av sina inkomster handlar hushållen för?`, ans: c, unit: '%',
    hints: ['Inkomsterna = beställningen / (1 − andelen köp).', `${fmt(Y)} = ${I} / (1 − k), så 1 − k = ${I} / ${fmt(Y)}.`, `1 − k = ${nd(I / Y, 2)}.`],
    why: `1 − k = ${I} / ${fmt(Y)} = ${nd(1 - c / 100, 2)}, så k = ${nd(c / 100, 2)} = ${c} %.`, sol: `${c} %`,
    miss: (v) => (v === 100 - c ? 'Det är andelen som sparas. Frågan gäller hur mycket de handlar för.' : null), show: (m) => m.set({ I, c, t: 0 }) });
}
function gExactFlow() {
  return { kind: 'live', prompt: 'Utmaning (Kluring): få beställningen på 100 Mkr att ge <b>exakt 250 Mkr</b> i inkomster. Hitta minst ett sätt – det finns flera.',
    model: (m) => m.set({ I: 100, c: 90, t: 0 }, { lock: ['I'] }), target: { c: 80, t: 25 }, reveal: (m) => m.set({ I: 100, c: 80, t: 25 }, { lock: ['I'] }),
    check: (s) => (Math.abs(s.Y - 250) > 0.01 ? `${nd(s.Y, 1)} Mkr, inte 250.` : true),
    hints: ['250 = 100 / (1 − k). Vad måste k vara?', 'k = 0,6: köpandel · (1 − skatt) = 0,6.', 'Till exempel 80 % · 0,75, eller 75 % · 0,80, eller 60 % och ingen skatt.'],
    why: 'k = 0,6 ger 100 / 0,4 = 250. Tre vägar med reglagen: 60 % köp och 0 % skatt, 75 % och 20 %, 80 % och 25 %. Samma multiplikator – men med skatt hamnar en del hos staten i stället för på banken.',
    solution: 'Modellen visar en av lösningarna.' };
}

// =========================================================================================
// The stations
// =========================================================================================
const LEARN = {
  marknad: 'förklara hur utbud och efterfrågan bestämmer priset, skilja på en flyttad kurva och en rörelse längs kurvan, och räkna ut jämvikten med två räta linjer (SH.7-9.2.1, MA.7-9.5.4).',
  skatt: 'visa hur en skatt eller ett bidrag ändrar pris och antal, räkna ut vem som bär skatten och vad staten får in, och se att det finns en gräns för hur mycket en skatt kan ge (SH.7-9.2.1, SH.7-9.6.1).',
  monopol: 'jämföra monopol och konkurrens, räkna vinst och hitta det pris som ger mest vinst med en matematisk modell (SH.7-9.2.1, MA.7-9.6.3).',
  dilemma: 'läsa en vinsttabell med spelteori, hitta en dominant strategi och förklara varför samarbete kan löna sig när spelet upprepas (SH.7-9.6.1, MA.7-9.6.3).',
  kretslopp: 'beskriva hur hushåll, företag, banken och staten hänger ihop och räkna ut hur en satsning sprids i ekonomin med multiplikatorn (SH.7-9.2.1, MA.7-9.6.3).',
  quiz: 'kombinera marknad, skatter, konkurrens, spelteori och kretsloppet i blandade problem (SH.7-9.2.1, MA.7-9.6.3).',
};
let M = {};
const G = game({ id: 'marknadsspelet', stations: [
  { id: 'marknad', max: 7, start: () => round({ sid: 'marknad', model: M.marknad, learned: LEARN.marknad,
    discuss: 'Biljetterna till en populär konsert tar slut på några minuter och säljs sedan vidare mycket dyrare. Vad säger det om priset? Är det rättvisare med högre pris, kö eller lottning – och varför?',
    gens: { 1: [gShiftDir, gShortage, gSubst], 2: [gEqPrice, gShiftPrice, gMoveVsShift, gTargetPrice], 3: [gEqBoth, gCeiling, gBoth, gTargetPrice], 4: [gFormula, gBothNum, gExact] },
    explore: { text: 'Den blå kurvan är <b>efterfrågan</b> (hur många som vill köpa vid varje pris), den orange är <b>utbudet</b> (hur många säljarna vill sälja). Där de möts är jämvikten. Tryck på en händelse, och dra i testpriset för att se brist och överskott.',
      q: 'Det blir värmebölja: fler vill ha glass vid varje pris. Vad händer med priset och antalet sålda glassar?', options: ['Båda stiger', 'Priset stiger men det säljs färre', 'Priset sjunker men det säljs fler', 'Inget ändras'],
      why: 'Efterfrågan flyttas åt höger. Vid det gamla priset 30 kr blir det brist, och priset pressas upp tills det går jämnt ut: 36 kr och 390 glassar i stället för 300. Modellen visar det nu – dra testpriset till 30 kr och se bristen.',
      example: `Efterfrågan Q = 600 − 10P och utbud Q = 15P − 150. Jämvikt när de är lika: 600 − 10P = 15P − 150 → 750 = 25P → P = 30 kr. Antal: 600 − 10 · 30 = 300 glassar.`,
      show: (m) => m.set({ dS: 150, sS: 0, price: 30 }) } }) },
  { id: 'skatt', max: 7, start: () => round({ sid: 'skatt', model: M.skatt, learned: LEARN.skatt,
    discuss: 'Ska det offentliga lägga skatt på det som skadar hälsan eller miljön och ge bidrag till det som är bra? Vem drabbas mest – och är det rättvist?',
    gens: { 1: [gTaxDir, gRev1, gSubsidyDir], 2: [gBuyerPrice, gShare, gNewQ, gRevGoal], 3: [gRevSteps, gSubCost, gMust, gRevGoal], 4: [gMaxRev, gDWL, gDouble] },
    explore: { text: 'En skatt per styck gör att säljarna får behålla mindre: utbudet flyttas uppåt (streckad linje). Det lila är statens pengar. Ändra skatten – och hur känsliga köpare och säljare är för priset.',
      q: 'Staten lägger en skatt på 9 kr per styck, som säljarna betalar in. Hur mycket dyrare blir det för köparna?', options: ['Mindre än 9 kr', 'Exakt 9 kr', 'Inget – det är säljarna som betalar'],
      why: 'Köparna betalar 33 kr (+3), säljarna får 24 kr (−6). Höjer säljarna priset med hela 9 kr tappar de för många köpare. Hur skatten delas beror på vem som har lättast att ändra sig – inte på vem som betalar in den.',
      example: 'Efterfrågan Q = 900 − 20P, utbud Q = 10P. Med 9 kr skatt får säljarna P − 9, så utbudet blir 10(P − 9). Lika: 900 − 20P = 10P − 90 → 990 = 30P → P = 33 kr. Det säljs 900 − 660 = 240 styck, och staten får 9 · 240 = 2 160 kr per dag.',
      show: (m) => m.set({ t: 9, b: 20, d: 10 }) } }) },
  { id: 'monopol', max: 7, start: () => round({ sid: 'monopol', model: M.monopol, learned: LEARN.monopol,
    discuss: 'Ibland finns det bara ett företag, som en färjelinje eller ett elnät. Hur kan samhället se till att det inte tar ut för höga priser? Vad talar för och emot?',
    gens: { 1: [gProfitAt, gHigher, gComp], 2: [gTable, gRevProfit, gCompQ], 3: [gBestPrice, gFixed, gProfitGoal], 4: [gPassOn, gHalf, gProfitGoal] },
    explore: { text: 'Du är ensam om färjan till ön. Ett högre pris ger mer per resenär men färre resenärer. Den gröna rutan är (pris − kostnad) · antal. Nedanför ser du vinsten vid alla priser.',
      q: 'Kostnaden är 10 kr per resenär. Vilket biljettpris ger mest vinst?', options: ['35 kr', '30 kr', '10 kr', '60 kr'],
      why: 'Vinsten är 0 vid 10 kr (ingen marginal) och vid 60 kr (ingen reser). Toppen ligger mitt emellan: 35 kr ger 250 resenärer och 4 250 kr i vinst. Med konkurrens hade priset pressats mot 10 kr och 500 hade rest.',
      example: 'Pris 40 kr: 600 − 10 · 40 = 200 resenärer. Intäkt 40 · 200 = 8 000 kr. Kostnad per resenär 10 · 200 = 2 000 kr, fasta kostnader 2 000 kr. Vinst: 8 000 − 2 000 − 2 000 = 4 000 kr.',
      show: (m) => m.set({ price: 35, c: 10, F: 2000 }) } }) },
  { id: 'dilemma', max: 7, start: () => round({ sid: 'dilemma', model: M.dilemma, learned: LEARN.dilemma,
    discuss: 'Var ser du fångarnas dilemma i verkligheten – i klimatpolitiken, i en grupp, i ett lag? Vad kan få människor att samarbeta fast det lönar sig att låta bli?',
    gens: { 1: [gBestReply, gDominant, gTogether], 2: [gRepeat, gIsPD, gReal], 3: [gBestTFT, gGrim, gLiveGame], 4: [gTFTNever, gMinT, gLiveGame] },
    explore: { text: 'Två kaféer väljer varje vecka: behålla högt pris eller sänka för att ta kunder. Tabellen visar vinsten. Välj en rival och spela tio veckor – vilken plan ger mest?',
      q: 'Rivalen kan inte se vad du väljer. Vad ger dig mest – om ni bara möts en enda vecka?', options: ['Sänka priset', 'Behålla högt pris', 'Det beror på vad rivalen väljer'],
      why: 'Har rivalen högt pris får du 5 i stället för 3 om du sänker. Sänker rivalen får du 1 i stället för 0. Att sänka är alltid bättre för dig – men om båda tänker så får ni 1 var i stället för 3. Det är dilemmat. Spela nu tio veckor mot Härmaren: går det annorlunda när ni möts igen?',
      example: 'Tio veckor mot Härmaren om du alltid sänker: vecka 1 får du 5 (rivalen har högt pris), sedan sänker den också: 9 · 1. Totalt 5 + 9 = 14. Håller du högt pris hela tiden: 10 · 3 = 30.',
      show: (m) => m.set({ opp: 'tft', mine: [] }) } }) },
  { id: 'kretslopp', max: 7, start: () => round({ sid: 'kretslopp', model: M.kretslopp, learned: LEARN.kretslopp,
    discuss: 'I en lågkonjunktur: ska staten spara eller satsa mer pengar? Vad talar för och emot – och vem bär kostnaden?',
    gens: { 1: [gFlowDir, gKeep, gRound], 2: [gRound, gChain, gKeep, gLiveMult], 3: [gMult, gMultTax, gThrift, gLiveMult], 4: [gLeak, gFindC, gExactFlow, gThrift] },
    explore: { text: 'Staten beställer något av företagen, som betalar löner. Hushållen betalar skatt, sparar på banken och handlar – och det de handlar för blir nya löner i nästa runda.',
      q: 'Staten beställer för 100 Mkr. Hushållen handlar för 80 % av det de får (ingen skatt). Hur stora blir inkomsterna totalt?', options: ['500 Mkr', '180 Mkr', '100 Mkr', 'Oändligt stora'],
      why: '100 + 80 + 64 + 51,2 + … Varje runda är 0,8 av den förra, och summan blir 100 / (1 − 0,8) = 500 Mkr. Det kallas multiplikatoreffekten. Den växer inte oändligt, eftersom en del läcker ut som sparande varje runda.',
      example: 'Runda 1: 100 Mkr i löner – 20 sparas, 80 blir köp. Runda 2: 80 Mkr i löner – 16 sparas, 64 blir köp. Runda 3: 64 Mkr … Till slut har hela beställningen sparats: 20 + 16 + 12,8 + … = 100 Mkr.',
      show: (m) => m.set({ I: 100, c: 80, t: 0 }) } }) },
  { id: 'quiz', max: 9, start: () => round({ sid: 'quiz', n: 8, learned: LEARN.quiz,
    gens: { 1: [gShiftDir, gTaxDir, gComp, gBestReply, gFlowDir], 2: [gEqPrice, gSubst, gBuyerPrice, gShare, gTable, gCompQ, gRepeat, gIsPD, gRound, gChain],
      3: [gEqBoth, gCeiling, gBoth, gRevSteps, gSubCost, gMust, gBestPrice, gFixed, gBestTFT, gGrim, gMult, gMultTax, gThrift], 4: [gFormula, gDWL, gDouble, gPassOn, gHalf, gTFTNever, gMinT, gLeak, gFindC] } }) },
] });
M = { marknad: MarketModel($('marknad-model')), skatt: TaxModel($('skatt-model')), monopol: MonoModel($('monopol-model')), dilemma: GameModel($('dilemma-model')), kretslopp: FlowModel($('kretslopp-model')) };
showReach();
