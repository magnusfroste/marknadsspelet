# Marknadsspelet

A Skolappar challenge app for åk 7–9 (pupils who want more than ordinary tasks in economics): supply and
demand with a live model, price formation, competition and monopoly, taxes and subsidies, game theory
(the prisoner's dilemma) and the circular flow of the economy. Plain HTML, CSS and JavaScript, no build
step, no packages.

## Stations
Each station starts with a live model to explore and a prediction, shows a worked example, then six tasks
that climb from Nivå 1 (åk 7) to **Kluring** (gymnasiet). Two misses lower the level; hints come in three
steps (nudge, method, worked step); solving without hints gives an extra star; missed tasks come back once;
four right in a row marks the station "klar". Each round ends with "Det här kan du nu" and a question to discuss.

1. **Marknaden** – supply and demand as straight lines; events shift the curves; a test price shows shortage
   and surplus. Equilibrium from two equations, shifts, a price ceiling, two shifts at once ("what is certain?"),
   the general formula P = (a − c)/(b + d), and open goals with several routes.
2. **Skatten** – a tax or subsidy per item: buyers' and sellers' prices, who bears the tax, the state's income,
   deadweight loss, and the tax that brings in the most.
3. **Monopolet** – the only ferry to an island: profit, the profit curve, the best price (halfway between cost
   and the price where nobody buys), fixed against variable costs, and the comparison with competition.
4. **Fångarnas dilemma** – a payoff table for two cafés and a ten-week game against five strategies
   (Härmaren/tit for tat, Långsint/grim trigger, always nice, always hard, random); dominant strategies,
   coordination games, repeated play.
5. **Kretsloppet** – households, firms, the state and the bank; an order from the state goes round and round:
   leakages, the multiplier with and without tax, the paradox of thrift.
6. **Blandad utmaning** – eight mixed tasks.

## Lgr22
- SH.7-9.2.1 Hur hushållens, företagens, bankernas och det offentligas ekonomi hänger samman. Orsaker till förändringar i samhällsekonomin och vilka effekter de kan få.
- SH.7-9.6.1 Lokala, nationella och globala samhällsfrågor och olika perspektiv på dessa.
- MA.7-9.5.4 Räta linjens ekvation och förändringstakt. Användning av räta linjens ekvation för att beskriva samband.
- MA.7-9.6.3 Enkla matematiska modeller och hur de kan användas i olika situationer.

## Simplifications (also in the teacher view)
Supply and demand are straight lines; a tax is a fixed amount per item paid in by the sellers; the monopoly
has a fixed cost per passenger and a fixed cost per day; the circular flow is a simple multiplier model (no
imports, savings are not lent out again during the rounds, prices stand still); the payoff table is the
classic 5, 3, 1, 0. All markets and numbers are invented examples. One historical fact is used: tit for tat
won Robert Axelrod's computer tournaments around 1980.

## Files
`app.js` the engine (levels, hints, number pad, sliders, the round), `models.js` the five live models,
`tasks.js` the task generators and the stations, `core.js` the starter's engine (unchanged), `index.html`,
`style.css`, `icon.svg`, `manifest.webmanifest`, `curriculum.json`, `card.png`.
Play data via `window.skolappar?.event(...)`: `round_start`, `level`, `hint`, `round_done`, `sound_off`.
