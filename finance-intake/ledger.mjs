#!/usr/bin/env node
// Reads and appends to the Finance ledger over the Worker API, so a statement
// can be turned into dated figures without retyping anything into the app.
//
// The ledger holds one amount per portfolio, asset class and date — not one
// record per account. A statement listing forty holdings is filed as the few
// class totals it adds up to, and the adding up is yours to do and to show,
// never this script's and never a model's.
//
// Three constraints shape this file, and they are the app's own:
//  - It cannot destroy anything. There is no delete, and a figure is only ever
//    written under its own portfolio, class and date.
//  - It never guesses where a figure belongs. A portfolio named ambiguously is
//    an error, not a choice.
//  - It writes nothing until asked twice. `save` previews by default; only
//    `--confirm` sends a request.
//
// The token and the request wrapper are `api.mjs`, shared with the other
// scripts here so the credential is resolved in one place.
import {die, money, api, ledger, readFigureFile, importNumber, fileImport, traceLine, describeImport} from './api.mjs';
import {ASSET_CLASSES,REGISTRATIONS,VEHICLES,classById,classLabel,registrationLabel,markRef,portfolioRef,heldOn,matchKey,isDate,
  sameMoney,seenBefore,importOf,importTrail,importKindById,trailSubject,firmId,holdingRef,capitalRef,quarterNumber,quarterEnded}
  from '../chrome-sidebar/src/finance-data.js';

// A figure that moves this far in one step is usually a misread decimal or a
// column read off the wrong row, so the plan says so out loud before saving.
const JUMP = 0.4;
const CLASSES = ASSET_CLASSES.map(entry => entry.id).join(', ');

// Exact number, then exact name, then a unique substring. Several candidates is
// a stop, never a pick: the wrong portfolio is worse than no update.
function resolve(reference, portfolios) {
  const key = matchKey(reference);
  const found = portfolios.find(portfolio => `p${portfolio.number}` === reference || String(portfolio.number) === String(reference))
    || pick(portfolios.filter(portfolio => matchKey(portfolio.name) === key), reference)
    || pick(portfolios.filter(portfolio => key.length >= 3 && matchKey(portfolio.name).includes(key)), reference);
  if (!found) throw Error(`No portfolio matches “${reference}”. Run “list” to see the ledger, or add "create": true to make a new one.`);
  return found;
}
function pick(candidates, reference) {
  if (candidates.length > 1) throw Error(`“${reference}” matches ${candidates.length} portfolios: ${candidates.map(portfolio => portfolio.name).join(', ')}. Use its number instead.`);
  return candidates[0] || null;
}
const classOf = (value, where) => {
  const found = classById(String(value || '').toLowerCase());
  if (!found) throw Error(`${where}: "class" must be one of ${CLASSES}.`);
  return found;
};
const historyOf = (marks, portfolio, code) => marks
  .filter(mark => mark.portfolio === portfolio.number && mark.class === code)
  .sort((a, b) => b.asOf.localeCompare(a.asOf));
const firmed = mark => mark.firm ? ` @${firmId(mark.firm)}` : '';

async function listCommand(flags) {
  const {portfolios, marks, holdings, capital} = await ledger();
  if (flags.has('--holdings')) return listHoldings({portfolios, holdings, capital}, flags);
  if (flags.has('--json')) return console.log(JSON.stringify({portfolios, marks}, null, 2));
  if (!portfolios.length) return console.log('The ledger is empty.');
  const live = heldOn(marks);
  for (const portfolio of portfolios) {
    const rows = live.filter(mark => mark.portfolio === portfolio.number);
    const total = rows.reduce((sum, mark) => sum + mark.amount, 0);
    console.log(`p${portfolio.number}  ${portfolio.name} — ${money(total, portfolio.currency)}  [${registrationLabel(portfolio.kind)}]`);
    for (const mark of rows.sort((a, b) => a.class - b.class)) {
      const dates = historyOf(marks, portfolio, mark.class).length;
      console.log(`  ${classLabel(mark.class).padEnd(16)} ${money(mark.amount, portfolio.currency).padStart(16)}  as of ${mark.asOf}  (${dates} date${dates === 1 ? '' : 's'})`);
    }
    console.log('');
  }
  console.log(`${portfolios.length} portfolio${portfolios.length === 1 ? '' : 's'}, ${marks.length} figure${marks.length === 1 ? '' : 's'}.`);
}

// Every private investment in every entity, with its capital accounts by date
// — the quarters already filed, so a backfill can see which are missing.
function listHoldings({portfolios, holdings, capital}, flags) {
  if (flags.has('--json')) return console.log(JSON.stringify({holdings, capital}, null, 2));
  if (!holdings.length) return console.log('No private investments yet.');
  for (const portfolio of portfolios) {
    const mine = holdings.filter(holding => holding.portfolio === portfolio.number);
    if (!mine.length) continue;
    console.log(`p${portfolio.number}  ${portfolio.name}`);
    for (const holding of mine) {
      const rows = capital.filter(row => row.holding === holding.number).sort((a, b) => b.asOf.localeCompare(a.asOf));
      console.log(`  h${String(holding.number).padEnd(4)} ${holding.name}${holding.follows ? `  (follows h${holding.follows})` : ''}`);
      for (const row of rows) console.log(`          ${row.asOf}  ${money(row.value, portfolio.currency).padStart(16)}  funded ${money(row.contributed, portfolio.currency)}  returned ${money(row.distributed, portfolio.currency)}`);
    }
    console.log('');
  }
}

// Each figure with where it came from: the import that last wrote it.
async function showCommand([reference]) {
  if (!reference) die('Usage: ledger.mjs show <portfolio number or name>');
  const {records, portfolios, marks} = await ledger();
  const portfolio = resolve(reference, portfolios);
  console.log(`p${portfolio.number}  ${portfolio.name}  [${registrationLabel(portfolio.kind)} · ${portfolio.currency}]\n`);
  for (const code of [...new Set(marks.filter(mark => mark.portfolio === portfolio.number).map(mark => mark.class))].sort((a, b) => a - b)) {
    console.log(classLabel(code));
    for (const mark of historyOf(marks, portfolio, code))
      console.log(`  ${mark.asOf}  ${money(mark.amount, portfolio.currency).padStart(16)}${firmed(mark).padEnd(12)}  ← ${describeImport(importOf(records, mark.importId))}`);
  }
}

// The imports, newest first, and what became of each figure they saved. With a
// portfolio, only the lines that touch it — the answer to "how did this
// portfolio's figures get here, and what did each correction overwrite".
async function trailCommand([reference], flags) {
  const {records, portfolios} = await ledger();
  const portfolio = reference ? resolve(reference, portfolios) : null;
  const touches = line => !portfolio || (/^\d/.test(line.ref) && line.ref.split('-')[0] === String(portfolio.number));
  const trail = importTrail(records).map(entry => ({...entry, lines: entry.lines.filter(touches)})).filter(entry => entry.lines.length);
  if (flags.has('--json')) return console.log(JSON.stringify(trail, null, 2));
  if (!trail.length) return console.log(portfolio ? `Nothing traced for ${portfolio.name}.` : 'No imports yet.');
  for (const entry of trail) {
    console.log(`${`i${entry.number}`.padEnd(15)} ${describeImport(entry)}${entry.firm ? ` @${firmId(entry.firm)}` : ''}${entry.print ? `  print ${entry.print}` : ''}`);
    for (const line of entry.lines) {
      const subject = trailSubject(line.ref, records, {firmName: firmId});
      const state = line.state === 'current' ? '' : line.state === 'removed' ? '  (since removed)'
        : `  (since replaced by ${line.by ? `i${line.by.number}` : 'an untraced write'})`;
      console.log(`    ${subject.asOf}  ${subject.what}  ${money(line.amount)}${state}`);
      if (line.read !== undefined) console.log(`        read as ${money(line.read)}`);
      if (line.was !== undefined) console.log(`        replaced ${money(line.was)}${line.wasImport ? ` from i${line.wasImport}` : ''}`);
      if (line.from?.length) console.log(`        from: ${line.from.join(' · ')}`);
    }
    if (entry.note) console.log(`    note: ${entry.note}`);
    console.log('');
  }
}

// A capital account statement: one fund (or company, or SPV) in one entity, on
// the date the statement was struck. Each is its own row, so filing the
// statements of past quarters builds that position's history quarter by
// quarter, and the app's Private investments → By quarter lays them out. The
// four figures are inception-to-date, exactly as a statement prints them.
const CAPITAL_FIGURES = ['value', 'contributed', 'distributed', 'commitment'];
function resolveHolding(reference, portfolio, holdings) {
  const mine = holdings.filter(holding => holding.portfolio === portfolio.number);
  const key = matchKey(reference);
  const found = mine.find(holding => `h${holding.number}` === reference || String(holding.number) === String(reference))
    || pickHolding(mine.filter(holding => matchKey(holding.name) === key), reference, portfolio)
    || pickHolding(mine.filter(holding => key.length >= 3 && matchKey(holding.name).includes(key)), reference, portfolio);
  return found || null;
}
function pickHolding(candidates, reference, portfolio) {
  if (candidates.length > 1) throw Error(`“${reference}” matches ${candidates.length} investments in ${portfolio.name}: ${candidates.map(holding => `h${holding.number} ${holding.name}`).join(', ')}. Use its number instead.`);
  return candidates[0] || null;
}
function planCapital(entry, where, {portfolios, holdings, capital}, madeHoldings) {
  if (!isDate(entry.asOf || '')) throw Error(`${where}: "asOf" must be the YYYY-MM-DD date the statement was struck. Never assume today for a dated document.`);
  const figures = {};
  for (const name of CAPITAL_FIGURES) {
    const value = entry[name] ?? (name === 'value' ? undefined : 0);
    if (!Number.isFinite(Number(value)) || Number(value) < 0) throw Error(`${where}: "${name}" must be a positive number with no symbols or separators${name === 'value' ? '' : ' (0 if the statement states none)'}.`);
    figures[name] = Math.round(Number(value) * 100) / 100;
  }
  const unfunded = entry.unfunded === undefined || entry.unfunded === null ? null : Number(entry.unfunded);
  if (unfunded !== null && !(Number.isFinite(unfunded) && unfunded >= 0)) throw Error(`${where}: "unfunded" must be a positive number, or left out when the statement does not state it.`);
  const portfolio = resolve(entry.portfolio, portfolios);
  const reference = String(entry.investment || '');
  if (!reference) throw Error(`${where}: "investment" must name the fund or company as the statement prints it.`);
  let holding = resolveHolding(reference, portfolio, [...holdings, ...madeHoldings]);
  if (!holding) {
    if (!entry.create) throw Error(`${where}: ${portfolio.name} holds no investment matching “${reference}”. Run “list --holdings”, or add "create": true and "vehicle" (${VEHICLES.map(item => item.id).join(', ')}) to register it.`);
    const vehicle = VEHICLES.find(item => item.id === entry.vehicle);
    if (!vehicle) throw Error(`${where}: a new investment needs "vehicle": one of ${VEHICLES.map(item => item.id).join(', ')}.`);
    holding = {number: Math.max(0, ...holdings.map(item => item.number), ...madeHoldings.map(item => item.number)) + 1,
      portfolio: portfolio.number, name: reference, vehicle: vehicle.code, class: classById(vehicle.holds).code, isNew: true};
    madeHoldings.push(holding);
  }
  // A position that follows another reads that one's statements at its own
  // share, so a statement filed here would be ignored by the app.
  if (holding.follows) {
    const source = holdings.find(item => item.number === holding.follows);
    throw Error(`${where}: h${holding.number} ${holding.name} in ${portfolio.name} takes its figures from h${holding.follows}${source ? ` (${source.name})` : ''}. File the statement against that one.`);
  }
  const history = capital.filter(row => row.holding === holding.number).sort((a, b) => b.asOf.localeCompare(a.asOf));
  const replaced = history.find(row => row.asOf === entry.asOf) || null;
  const previous = history.find(row => row.asOf < entry.asOf) || null;
  const jump = previous && previous.value > 0 ? Math.abs(figures.value - previous.value) / previous.value : 0;
  const from = (Array.isArray(entry.from) ? entry.from : []).filter(item => typeof item === 'string');
  return {kind: 'capital', entry, portfolio, holding, figures, unfunded, replaced, previous, from, jumped: jump > JUMP,
    offQuarter: quarterEnded(quarterNumber(entry.asOf)) !== entry.asOf,
    shrank: previous && (figures.contributed < previous.contributed || figures.distributed < previous.distributed)};
}

function plan(entries, {portfolios, marks, records, holdings = [], capital = []}, {firm = 0} = {}) {
  const made = [], madeHoldings = [];
  return entries.map((entry, index) => {
    const where = `entry ${index + 1}${entry.portfolio ? ` (${entry.portfolio})` : ''}`;
    if (entry.kind === 'capital') return planCapital(entry, where, {portfolios, holdings, capital}, madeHoldings);
    if (!Number.isFinite(Number(entry.amount)) || Number(entry.amount) < 0) throw Error(`${where}: "amount" must be a positive number with no symbols or separators.`);
    if (!isDate(entry.asOf || '')) throw Error(`${where}: "asOf" must be a YYYY-MM-DD date read from the source. Never assume today for a dated document.`);
    const amount = Math.round(Number(entry.amount) * 100) / 100;
    const code = classOf(entry.class, where).code;
    let portfolio;
    if (entry.create) {
      if (!entry.name || !entry.registration) throw Error(`${where}: a new portfolio needs "name" and "registration" (${REGISTRATIONS.map(item => item.id).join(', ')}).`);
      const kind = REGISTRATIONS.find(item => item.id === entry.registration);
      if (!kind) throw Error(`${where}: "registration" must be one of ${REGISTRATIONS.map(item => item.id).join(', ')}.`);
      portfolio = made.find(item => matchKey(item.name) === matchKey(entry.name))
        || {number: Math.max(0, ...portfolios.map(item => item.number), ...made.map(item => item.number)) + 1,
            name: entry.name, kind: kind.code, currency: (entry.currency || 'USD').toUpperCase(), isNew: true};
      if (!made.includes(portfolio)) made.push(portfolio);
    } else portfolio = resolve(entry.portfolio, portfolios);
    const history = portfolio.isNew ? [] : historyOf(marks, portfolio, code);
    // Only a figure at the same firm is the one this would write over: another
    // firm's figure for the same date is another pile of money, and its own row.
    const replaced = history.find(mark => mark.asOf === entry.asOf && (mark.firm || 0) === firm) || null;
    const previous = history[0] || null;
    const jump = previous && previous.amount > 0 ? Math.abs(amount - previous.amount) / previous.amount : 0;
    const twin = portfolio.isNew ? null : sameMoney({portfolio: portfolio.number, class: code, firm, asOf: entry.asOf, amount}, records);
    const from = (Array.isArray(entry.from) ? entry.from : []).filter(item => typeof item === 'string');
    return {entry, amount, code, portfolio, replaced, previous, twin, from, jumped: jump > JUMP};
  });
}

async function saveCommand([file], flags) {
  if (!file) die('Usage: ledger.mjs save <file.json> [--confirm]');
  const {entries, source} = await readFigureFile(file);
  const current = await ledger();
  let steps;
  try { steps = plan(entries, current, {firm: source.firm}); } catch (error) { die(error.message); }
  const seen = seenBefore(current.records, source.print);
  if (seen) console.log(`ALREADY IMPORTED  this file was filed as i${seen.number} (${describeImport(seen)}). Confirming files it again.\n`);
  for (const step of steps) {
    const currency = step.portfolio.currency;
    if (step.kind === 'capital') {
      const {figures} = step;
      const name = `${step.holding.isNew ? 'NEW INVESTMENT' : `h${step.holding.number}`}  ${step.holding.name} · ${step.portfolio.name}`;
      console.log(`${(step.replaced ? 'AMEND' : 'APPEND').padEnd(7)} ${name}\n        ${step.entry.asOf}  value ${money(figures.value, currency)} · funded ${money(figures.contributed, currency)} · returned ${money(figures.distributed, currency)} · committed ${money(figures.commitment, currency)}${step.unfunded !== null ? ` · unfunded ${money(step.unfunded, currency)}` : ''}${step.replaced ? `   (replaces value ${money(step.replaced.value, currency)})` : ''}${step.previous ? `   before: ${step.previous.asOf} ${money(step.previous.value, currency)}` : ''}`);
      if (step.offQuarter) console.log('        DATE?   not a quarter end — use the date the statement states, and check it is not a notice or a distribution date.');
      if (step.jumped) console.log('        CHECK   value moves more than 40% from the quarter before — re-read the source before confirming.');
      if (step.shrank) console.log('        CHECK   funded or returned to date is lower than the quarter before; both are inception-to-date and only rise.');
      continue;
    }
    const mark = `${step.portfolio.isNew ? 'NEW PORTFOLIO' : `p${step.portfolio.number}`}  ${step.portfolio.name} · ${classLabel(step.code)}`;
    const verb = step.replaced ? 'AMEND' : 'APPEND';
    console.log(`${verb.padEnd(7)} ${mark}\n        ${step.entry.asOf}  ${money(step.amount, currency)}${step.replaced ? `   (replaces ${money(step.replaced.amount, currency)})` : ''}${step.previous ? `   last: ${step.previous.asOf} ${money(step.previous.amount, currency)}` : ''}`);
    if (step.jumped) console.log('        CHECK   this moves more than 40% from the last figure — re-read the source before confirming.');
    if (step.twin) console.log(`        DUPLICATE?  the same amount is already filed${step.twin.firm ? ` @${firmId(step.twin.firm)}` : ''} as of ${step.twin.asOf}, from ${describeImport(importOf(current.records, step.twin.importId))} — the same money read twice is counted twice.`);
  }
  if (!flags.has('--confirm')) return console.log(`\n${steps.length} entr${steps.length === 1 ? 'y' : 'ies'} planned. Nothing was written. Re-run with --confirm to save.`);
  // Every figure is saved under one import, written last so it lists only
  // what landed — including a run that stops half-way on an error.
  const number = importNumber(current.imports);
  const trail = {kind: importKindById('intake').code, firm: source.firm, print: source.print, name: source.name, lines: [], made: []};
  const made = new Set();
  try {
    for (const step of steps) {
      if (step.portfolio.isNew && !made.has(step.portfolio.number)) {
        await api(`/v1/finance/p${step.portfolio.number}`, {method: 'PUT', body: {row: 'portfolio', number: step.portfolio.number,
          name: step.portfolio.name, kind: step.portfolio.kind, currency: step.portfolio.currency, revision: null}});
        made.add(step.portfolio.number);trail.made.push(portfolioRef(step.portfolio.number));
      }
      if (step.kind === 'capital') {
        if (step.holding.isNew && !made.has(holdingRef(step.holding.number))) {
          await api(`/v1/finance/${holdingRef(step.holding.number)}`, {method: 'PUT', body: {row: 'holding', number: step.holding.number,
            portfolio: step.portfolio.number, name: step.holding.name, vehicle: step.holding.vehicle, class: step.holding.class,
            stated: step.holding.vehicle, revision: null}});
          made.add(holdingRef(step.holding.number));trail.made.push(holdingRef(step.holding.number));
        }
        const value = {row: 'capital', holding: step.holding.number, asOf: step.entry.asOf, ...step.figures, unfunded: step.unfunded};
        const line = traceLine(capitalRef(value), step.figures.value, step.replaced, step.from.length ? {from: step.from} : {});
        await api(`/v1/finance/${capitalRef(value)}`, {method: 'PUT', body: {...value, importId: number, revision: step.replaced?.revision ?? null}});
        trail.lines.push(line);
        console.log(`saved   ${step.holding.name} · ${step.portfolio.name} · ${step.entry.asOf}`);
        continue;
      }
      const value = {row: 'mark', portfolio: step.portfolio.number, class: step.code, firm: source.firm, asOf: step.entry.asOf, amount: step.amount};
      const line = traceLine(markRef(value), step.amount, step.replaced, step.from.length ? {from: step.from} : {});
      await api(`/v1/finance/${markRef(value)}`, {method: 'PUT', body: {...value, importId: number, revision: step.replaced ? String(Math.round(step.replaced.amount * 100)) : null}});
      trail.lines.push(line);
      console.log(`saved   ${step.portfolio.name} · ${classLabel(step.code)} · ${step.entry.asOf}`);
    }
  } finally {
    const filed = await fileImport(number, trail);
    if (filed) console.log(`\ntraced  i${filed.number}${source.name ? ` — ${source.name}` : ''}`);
  }
  console.log(`\n${steps.length} entr${steps.length === 1 ? 'y' : 'ies'} saved.`);
}

const [command, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter(argument => argument.startsWith('--')));
const args = rest.filter(argument => !argument.startsWith('--'));
const commands = {list: listCommand, show: showCommand, save: saveCommand, trail: trailCommand};
if (!commands[command]) die('Usage: ledger.mjs <list|show|trail|save> [arguments] [--holdings] [--json] [--confirm]');
try { await (command === 'list' ? listCommand(flags) : commands[command](args, flags)); }
catch (error) { die(error.message); }
