// Reads what a Schedule K-1 says went into a partnership and what came back out
// in its year: section L, the partner's capital account analysis.
//
// Nothing here guesses and nothing leaves the device. Section L is a sum —
// what it opened with, plus what was paid in, plus the year's result, less
// what was paid out, is what it closed with — so a form whose lines do not
// come to its own closing figure was misread, and is refused rather than filed.
//
// The closing figure is the partner's capital for tax, not what the position
// is worth, so it is used for that check and then dropped.
const LINES = [
  ['opening', /^.*?Beginning capital account/i],
  ['contributed', /^.*?Capital contributed during the year/i],
  ['result', /^.*?Current year (?:net income \(loss\)|increase \(decrease\))/i],
  ['other', /^.*?Other increase \(decrease\)(?:\s*\(attach explanation\))?/i],
  ['distributed', /^.*?W\s?ithdrawals\s*(?:and|&)\s*distributions/i],
  ['closing', /^.*?Ending capital account/i]
];
const FIGURE = String.raw`-?\(?\s*-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{0,2})?(?!\d)\s*\)?`;
const FIRST = new RegExp(String.raw`(?:^|[\s$(])(${FIGURE})(?=\s|$)`);
const LAST = new RegExp(String.raw`(?:^|[\s$])(${FIGURE})$`);
const amountOf = said => said ? Number(said.replace(/[^\d.]/g, '').replace(/\.$/, '')) * (/[(-]/.test(said) ? -1 : 1) : 0;
// The form's right-hand column is painted on the same lines: its box numbers
// would otherwise be read as the figure a blank line does not have.
const leftOnly = line => line.replace(/\b2\s?[23]\s+(?=\$)|\b2\s?[23]\s*More than one activity for \S+ activity purposes\s*\*?|\b2\s?[23]\s*More than one activity for at-risk purposes\s*\*?|\*\s*S\s*ee attached statement for additional information\.?/gi, ' ');

// Every form is laid out one of two ways: each figure after its own label, or
// printed a hair higher, so it arrives as the line before. Which one a form is
// does not show in its words. Adding up does not settle it alone: a form of the
// second kind, read as the first, is every figure one line out, and where the
// ends are blank that sums too — a year's loss filed as money paid in, and its
// closing balance as money paid out. A figure standing on a line of its own
// above a label is what the first kind never has, so the second is tried first.
function sectionL(lines) {
  const at = [];
  for (const [, label] of LINES) {
    const from = at.length ? at.at(-1) + 1 : 0, found = lines.findIndex((line, index) => index >= from && label.test(line));
    if (found < 0) return [];
    at.push(found);
  }
  const beside = index => {
    const end = at[index + 1] ?? at[index] + 1;
    const own = lines.slice(at[index], end).map((line, n) => leftOnly(n ? line : line.replace(LINES[index][1], '')));
    return FIRST.exec(own.join(' '))?.[1];
  };
  const above = index => at[index] - 1 === at[index - 1] ? '' : LAST.exec((lines[at[index] - 1] || '').trim())?.[1];
  return [above, beside].map(read => Object.fromEntries(LINES.map(([key], index) => [key, amountOf(read(index))])));
}

// A name sits under its own caption in the left-hand column, above an address
// that opens with a number, and may run on to a second line.
const NOT_A_NAME = /^(?:[A-Z]\d?|\d+[a-z]?|checked|nondeductible expenses|\*|[0-9A-F]{20,})$|instructions|ZIP code/i;
const ADDRESS = /^(?:\d|#|P\.?\s?O\.? BOX|C\/O|ATTN|ONE |TWO |SUITE|FLOOR)|,\s*[A-Z]{2}\s+\d{5}/i;
function nameUnder(lines, caption) {
  const at = lines.findIndex(line => caption.test(line));
  if (at < 0) return '';
  const name = [];
  for (const line of lines.slice(at + 1, at + 7)) {
    const left = line.trim().split(/\s{2,}/)[0].trim();
    if (!left || NOT_A_NAME.test(left)) continue;
    if (ADDRESS.test(left)) { if (name.length) break; continue; }
    name.push(left);
    if (name.length === 2 || /(?:\bL\.?P\.?|\bLLC|\bTRUST)$/i.test(left)) break;
  }
  return name.join(' ');
}
// Paid out is a subtraction however it is printed: in brackets, or plain. Each
// line is rounded to the dollar on its own, so the sum may be a few off.
const balances = ({opening, contributed, result, other, distributed, closing}) =>
  contributed >= 0 && Math.abs(opening + contributed + result + other - Math.abs(distributed) - closing) <= 3;

// {year, partnership, partner, opening, contributed, distributed}, or the same
// with a `problem` saying why its figures are not to be used.
export function readK1(text) {
  // Leader dots and signing marks come through as characters no font shows.
  const all = String(text || '').replace(/[\p{Cf}\p{Co}]/gu, ''), at = all.search(/Beginning capital account/i);
  if (at < 0) return {problem: /schedule\s*k-?1/i.test(all) ? 'has no capital account' : 'could not be read'};
  // The form is the one page around its section L; everything after is schedules.
  const page = all.slice(Math.max(0, at - 6000), at + 1500), lines = page.split('\n');
  const year = Number((/calendar year\s*(20\d\d)/i.exec(page) || /\(Form 1065\)\s*(20\d\d)/i.exec(page) || /\b(20\d\d)\b/.exec(page) || [])[1] || 0);
  const named = {partnership: nameUnder(lines, /Partnership.?s name, address/i), partner: nameUnder(lines, /Name, address, city, state,? and ZIP code for partner|F\s+Partner.?s name, address/i)};
  // A form opened through a signing service is stamped with the reader's name
  // above every box, so words both names begin with belong to neither.
  const [one, two] = [named.partnership.split(' '), named.partner.split(' ')];
  let stamp = 0;
  while (stamp < one.length - 1 && stamp < two.length - 1 && one[stamp] === two[stamp]) stamp++;
  const out = {year, partnership: one.slice(stamp).join(' '), partner: two.slice(stamp).join(' ')};
  const readings = sectionL(lines);
  if (!readings.length) return {...out, problem: 'is missing part of its capital account'};
  const written = readings.filter(figures => Object.values(figures).some(Boolean));
  if (!written.length) return {...out, problem: 'has a blank capital account'};
  const figures = written.find(balances);
  if (!figures) return {...out, problem: 'does not add up'};
  return {...out, opening: figures.opening, contributed: figures.contributed, distributed: Math.abs(figures.distributed)};
}
