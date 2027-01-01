// Turning what UBS's holdings pages state into what the ledger keeps: each
// private fund as an investment of its own, under the trust that holds it and
// at the date UBS says it was valued, and everything that trades as one figure.
// Arithmetic on the device; no AI reads these pages.
import {capitalOf, classById, foldCapital, foldReadings, heldOn, holdingsOf, marksOf, matchKey, portfoliosOf, titledHolder, toCents, WHOLE_SHARE} from './finance-data.js';

// UBS writes a fund's name in capitals, cut to fit, with what the line is at
// the end of it: "ACME NORTH AMER FD XIII PVT INVSTS (ONSHORE A) L.P. FUNDS A/O
// 09/30/26". The shortenings it uses are written back out, so the name reads
// as the fund's own and stays the same from one quarter to the next.
const WORDS = {AMER: 'America', FD: 'Fund', PVT: 'Private', INVSTS: 'Investors', STRAT: 'Strategic', PROMNOTE: 'Promissory Note',
  ICAP: 'iCapital', ICAPITAL: 'iCapital', OF: 'of', AND: 'and', THE: 'the', LP: 'L.P.', LLC: 'LLC'};
const ROMAN = /^(?=[IVX])X{0,3}(IX|IV|V?I{0,3})$/;
const word = said => WORDS[said] || (ROMAN.test(said) || said.length < 3 || !/[AEIOUY]/.test(said) ? said : said[0] + said.slice(1).toLowerCase());
const COMMITTED = /\b(COMMITMENT|CMT)( AMT| AMOUNT)?$/i;
const VALUED = /\bA\/O\s+(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/i;
const iso = (year, month, day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

// One line of the page as a fund, or null where the line is only what was
// promised to one: a commitment is listed beside the value, at no value.
export function fundLine({name, price = '', value}, today) {
  const said = String(name || '').replace(/\s+/g, ' ').trim();
  if (COMMITTED.test(said) && !value) return null;
  const valued = VALUED.exec(said);
  let asOf = today;
  if (valued) asOf = iso(valued[3].length === 2 ? `20${valued[3]}` : valued[3], valued[1], valued[2]);
  else {
    // A line with no date of its own carries the day it was priced, and no year.
    const priced = /(\d{2})\/(\d{2})$/.exec(price);
    if (priced) {const year = Number(today.slice(0, 4)), on = iso(year, priced[1], priced[2]); asOf = on > today ? iso(year - 1, priced[1], priced[2]) : on;}
  }
  const title = (valued ? said.slice(0, valued.index).trim().replace(/\s(FUNDS|NAV)$/i, '') : said).toUpperCase();
  return {name: title.replace(/[A-Z0-9][A-Z0-9.&'’-]*/g, word).replace(/[\s,]+$/, ''), asOf: asOf > today ? today : asOf, value};
}

// What makes a fund itself, whoever wrote its name: everything up to its
// number. "Acme Growth XV (iCapital) L.P." here and "iCapital-Acme Growth Fund
// XV Access Fund, L.P." on a fund administrator's statement are one investment.
export function fundCore(name) {
  const words = String(name || '').toUpperCase().replace(/\./g, '').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ')
    .filter(said => !['FUND', 'FD', 'ICAPITAL', 'ICAP', 'THE'].includes(said));
  const number = words.findIndex((said, at) => at > 0 && (ROMAN.test(said) || /^\d{1,2}$/.test(said)));
  return number < 0 ? '' : words.slice(0, number + 1).join(' ');
}

export function foldUbs(trusts, records, {institution = 'UBS', firm = 5, today}) {
  const notes = [], placed = [];
  for (const trust of trusts) {
    if (titledHolder(institution, trust.name)) placed.push(trust);
    else if (trust.securities || trust.funds.length) notes.push(`Not saved, because nothing says whose “${trust.name}” is.`);
  }
  const liquid = classById('liquid'), portfolios = portfoliosOf(records), holdings = holdingsOf(records), filed = capitalOf(records);
  const ownerOf = trust => portfolios.find(entry => matchKey(entry.name) === matchKey(titledHolder(institution, trust.name).owner)) || null;
  const folded = foldReadings(placed.map(trust => ({label: 'Securities', account: trust.name, class: liquid.code, scope: 'account',
    registration: titledHolder(institution, trust.name).registration, value: trust.securities, asOf: today, confidence: 'high', reason: ''})),
  portfolios, {institution, firm, today});
  const marks = [...folded.marks];
  // Everything held at UBS is in this reading, so a class it was filed under
  // before is now counted here under another name. Left standing, a lump of
  // "Fund investments" would be added to the same funds by name.
  const owners = new Set(placed.map(ownerOf).filter(Boolean).map(entry => entry.number));
  for (const mark of heldOn(marksOf(records).filter(entry => owners.has(entry.portfolio) && entry.firm === firm), today)) {
    if (mark.class === liquid.code || !toCents(mark.amount)) continue;
    const portfolio = portfolios.find(entry => entry.number === mark.portfolio);
    marks.push({portfolio: mark.portfolio, class: mark.class, firm, asOf: today, amount: 0, was: mark, from: [], name: portfolio.name,
      kind: portfolio.kind, currency: portfolio.currency || 'USD', isNew: false});
  }
  marks.sort((a, b) => a.name.localeCompare(b.name) || a.portfolio - b.portfolio);
  const statements = new Map();
  for (const trust of placed) for (const line of trust.funds) {
    const fund = fundLine(line, today);
    if (!fund) continue;
    // Already in the ledger under the name another statement gave it.
    const owner = ownerOf(trust), core = fundCore(fund.name);
    const same = owner && core ? holdings.filter(entry => entry.portfolio === owner.number && !entry.follows
      && (entry.share ?? WHOLE_SHARE) === WHOLE_SHARE && fundCore(entry.name) === core) : [];
    const name = same.length === 1 ? same[0].name : fund.name;
    const key = `${matchKey(titledHolder(institution, trust.name).owner)}|${matchKey(name)}|${fund.asOf}`, twin = statements.get(key);
    if (twin) {twin.value = Math.round((twin.value + fund.value) * 100) / 100; continue;}
    statements.set(key, {name, holder: trust.name, asOf: fund.asOf, value: fund.value, stated: '', commitment: null, contributed: null, distributed: null,
      unfunded: null, periodContributed: null, periodDistributed: null, currency: '', confidence: 'high', reason: ''});
  }
  const capital = foldCapital([...statements.values()], records, {institution, today});
  // A fund's own statement says more than UBS repeats of it, so one as new as
  // this is left as it is, and so is a figure already saved from here.
  capital.rows = capital.rows.filter(row => row.isNew || !filed.some(entry => entry.holding === row.filed
    && (entry.asOf > row.asOf || entry.asOf === row.asOf && (entry.contributed > 0 || toCents(entry.value) === toCents(row.value)))));
  return {marks, notes: [...notes, ...folded.notes], left: '', unread: '', capital};
}
