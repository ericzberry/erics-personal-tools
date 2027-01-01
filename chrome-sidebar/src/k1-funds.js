// Which investment in the ledger each K-1 belongs to. A form is filed only
// where its partnership and its partner name one investment between them; the
// rest are listed, never guessed at and never added as something new, because a
// tax form does not say what a position is worth.
import {holdingsOf, matchKey, portfoliosOf, standingHolder, yearsOf, toCents} from './finance-data.js';
import {fundCore} from './ubs-funds.js';

const LEGAL = /\b(?:L\.?\s?P\.?|L\.?L\.?C\.?|FUND|THE|PRIVATE|INVESTORS?|ONSHORE|FEEDER|ICAPITAL|ACCESS)(?=\W|$)/gi;
const plain = name => matchKey(String(name || '').replace(/\([^)]*\)?/g, ' ').replace(LEGAL, ' '));
// Two names for one fund: the same words up to its number, or where it has no
// number, one name inside the other. A numbered fund is never matched on
// containment — Acme Fund sits inside Acme Fund III and is not it.
export function sameFund(a, b) {
  const one = fundCore(a), two = fundCore(b);
  if (one || two) return one === two;
  const left = plain(a), right = plain(b);
  return left.length > 3 && right.length > 3 && (left.includes(right) || right.includes(left));
}
const portfolioNamed = (said, portfolios) => {
  const owner = standingHolder(said)?.owner, key = matchKey(owner || said);
  return key ? portfolios.find(entry => matchKey(entry.name) === key) || null : null;
};
// The same partner however often a form repeats the name.
const partnerKey = name => [...new Set(String(name || '').toUpperCase().match(/[A-Z0-9]+/g) || [])].sort().join(' ');

// `forms` are what readK1 returned, each with the `name` of its file.
export function foldK1s(forms, records) {
  const portfolios = portfoliosOf(records), holdings = holdingsOf(records), filed = yearsOf(records);
  const unread = [], unplaced = new Set(), grouped = new Map();
  for (const form of forms) {
    if (form.problem || !form.year || !form.partnership) {unread.push(form.name); continue;}
    const fund = holdings.filter(entry => sameFund(entry.name, form.partnership));
    // The partner the form prints, or the trust its file is named for: a trust's
    // form is sometimes made out to its trustee. Both are asked, and only one
    // investment may answer.
    const owners = new Set([portfolioNamed(form.partner, portfolios), portfolioNamed(form.name, portfolios)].filter(Boolean).map(entry => entry.number));
    const mine = fund.filter(entry => owners.has(entry.portfolio));
    if (mine.length !== 1) {unplaced.add(form.partnership.replace(/\s+/g, ' ').trim()); continue;}
    const key = `${mine[0].number}|${form.year}`;
    if (!grouped.has(key)) grouped.set(key, {holding: mine[0], year: form.year, partners: new Map()});
    const partners = grouped.get(key).partners, who = partnerKey(form.partner), twin = partners.get(who);
    // One form filed in two folders is one form. Two that disagree are not.
    if (!twin) partners.set(who, form);
    else if (twin.contributed !== form.contributed || twin.distributed !== form.distributed) partners.set(who, {...twin, clash: true});
  }
  const rows = [], clashes = [];
  for (const {holding, year, partners} of grouped.values()) {
    const all = [...partners.values()];
    if (all.some(form => form.clash)) {clashes.push(`${holding.name} ${year}`); continue;}
    const add = key => Math.round(all.reduce((total, form) => total + form[key], 0) * 100) / 100;
    const row = {holding: holding.number, name: holding.name, portfolioName: portfolios.find(entry => entry.number === holding.portfolio)?.name || '',
      currency: portfolios.find(entry => entry.number === holding.portfolio)?.currency || 'USD',
      year, contributed: add('contributed'), distributed: add('distributed'), files: all.map(form => form.name)};
    const before = filed.find(entry => entry.holding === row.holding && entry.year === year);
    if (before && toCents(before.contributed) === toCents(row.contributed) && toCents(before.distributed) === toCents(row.distributed)) continue;
    rows.push(before ? {...row, was: {contributed: before.contributed, distributed: before.distributed}} : row);
  }
  rows.sort((a, b) => a.name.localeCompare(b.name) || a.portfolioName.localeCompare(b.portfolioName) || b.year - a.year);
  const notes = [];
  if (clashes.length) notes.push(`Two different K-1s for the same year: ${clashes.join(', ')}.`);
  if (unplaced.size) notes.push(`No matching investment: ${[...unplaced].sort().join(', ')}.`);
  if (unread.length) notes.push(`Could not read: ${[...new Set(unread)].sort().join(', ')}.`);
  return {rows, notes};
}
