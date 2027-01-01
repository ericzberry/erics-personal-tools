import test from 'node:test';
import assert from 'node:assert/strict';
import {readK1} from '../src/k1.js';
import {foldK1s, sameFund} from '../src/k1-funds.js';
import {k1Files, readFiledK1s} from '../src/k1-files.js';
import {normalizeFinance, parseRef, yearRef, yearTotals, positionsOn, fundHistory, WHOLE_SHARE} from '../src/finance-data.js';

const head = (partnership, partner, stamp = '') => `Schedule K-1  (Form 1065)  2024
Partnership's name, address, city, state, and ZIP code  4a  Guaranteed payments
${stamp}${partnership}
1 SAMPLE STREET
F  Name, address, city, state, and ZIP code for partner entered in E. See instructions.  19  Distributions
${stamp}${partner}
2 SAMPLE STREET
For calendar year 2024
L  Partner's Capital Account Analysis
`;
const beside = ([opening, paid, result, other, out, closing]) => `Beginning capital account  23 \uf06d\uf06d  $  ${opening}  More than one activity for passive activity purposes*
Capital contributed during the year  m m  $  ${paid}
Current year net income (loss)  $  ${result}
Other increase (decrease) (attach explanation)  $  ${other}
Withdrawals and distributions  $  (${out})
Ending capital account  $  ${closing}
`;
const names = head('ACME GROWTH FUND III L.P.', 'PAT SYNTHETIC');

test('section L is read beside its labels, and the closing figure is not kept', () => {
  assert.deepEqual(readK1(names + beside(['10,000', '5,000', '-1,200', '', '300', '13,500'])),
    {year: 2024, partnership: 'ACME GROWTH FUND III L.P.', partner: 'PAT SYNTHETIC', opening: 10000, contributed: 5000, distributed: 300});
});

test('figures printed on the line above are not read one line out', () => {
  // Read beside the labels this also adds up: a 1,000 loss paid in, 9,000 paid out.
  const raised = `Beginning capital account\n10,000\nCapital contributed during the year\n-1,000\nCurrent year net income (loss)\nOther increase (decrease)\nWithdrawals and distributions\n9,000\nEnding capital account\n`;
  const form = readK1(names + raised);
  assert.deepEqual([form.opening, form.contributed, form.distributed], [0, 10000, 0]);
});

test('a form that is blank, short or does not add up is refused', () => {
  assert.match(readK1(names + beside(['', '', '', '', '', ''])).problem, /blank/);
  assert.match(readK1(names + beside(['10,000', '5,000', '0', '', '', '99,000'])).problem, /add up/);
  assert.match(readK1(names + 'Beginning capital account $ 5\n').problem, /missing/);
  assert.match(readK1('a letter').problem, /could not be read/);
});

test('a signing stamp belongs to neither name', () => {
  const form = readK1(head('ACME GROWTH FUND III L.P.', 'PAT SYNTHETIC', 'Pat Synthetic\n') + beside(['1', '', '', '', '', '1']));
  assert.deepEqual([form.partnership, form.partner], ['ACME GROWTH FUND III L.P.', 'PAT SYNTHETIC']);
});

test('a fund is the same fund only at the same number', () => {
  assert.ok(sameFund('Acme Growth III (iCapital) L.P.', 'ACME GROWTH FUND III PRIVATE INVESTORS (ONSHORE A) L.P.'));
  assert.ok(!sameFund('Acme Growth Fund', 'ACME GROWTH FUND III L.P.'));
  assert.ok(!sameFund('Acme Growth Fund II', 'ACME GROWTH FUND III L.P.'));
  assert.ok(sameFund('Maple Street Angel Fund', 'FUND I, A SERIES OF MAPLE STREET ANGEL FUND, LP'));
});

const ledger = [
  {row: 'portfolio', number: 1, name: 'Synthetic Trust', kind: 5, currency: 'USD'}, {row: 'portfolio', number: 2, name: 'Pat Synthetic', kind: 1, currency: 'USD'},
  {row: 'holding', number: 7, portfolio: 1, name: 'Acme Growth III', share: WHOLE_SHARE}, {row: 'holding', number: 8, portfolio: 2, name: 'Acme Growth III', share: WHOLE_SHARE}
];
const form = (over = {}) => ({name: 'K-1 a.pdf', year: 2024, partnership: 'ACME GROWTH FUND III L.P.', partner: 'SYNTHETIC TRUST', opening: 0, contributed: 100, distributed: 20, ...over});

test('a form goes to the one investment its fund and partner name', () => {
  const {rows, notes} = foldK1s([form(), form({name: 'copy.pdf'}), form({partner: 'PAT SYNTHETIC', contributed: 5}),
    form({partner: 'SOMEBODY ELSE'}), form({partnership: 'OTHER FUND II LP'}), {name: 'K-1 scan.pdf', problem: 'could not be read'}], ledger);
  assert.deepEqual(rows.map(row => [row.holding, row.year, row.contributed, row.distributed]).sort(), [[7, 2024, 100, 20], [8, 2024, 5, 20]]);
  assert.match(notes.join('\n'), /No matching investment: ACME GROWTH FUND III L\.P\., OTHER FUND II LP\./);
  assert.match(notes.join('\n'), /Could not read: K-1 scan\.pdf/);
});

test('what is already filed is not offered again, and a disagreement is not settled', () => {
  const saved = [...ledger, {row: 'year', holding: 7, year: 2024, contributed: 100, distributed: 20}];
  assert.equal(foldK1s([form()], saved).rows.length, 0);
  assert.deepEqual(foldK1s([form({distributed: 30})], saved).rows[0].was, {contributed: 100, distributed: 20});
  const clash = foldK1s([form(), form({distributed: 30})], ledger);
  assert.equal(clash.rows.length, 0);
  assert.match(clash.notes[0], /Two different K-1s/);
});

test('only final forms are fetched, and one bad file does not lose the rest', async () => {
  const years = [{year: '2024', files: [{id: 'a', name: 'K-1 Acme.pdf'}, {id: 'b', name: 'K-1 (Estimated) Acme.pdf'}, {id: 'c', name: 'Acme Trust - Tax Returns.pdf'}],
    groups: [{name: 'Trust', files: [], groups: [{name: 'Kind', files: [{id: 'd', name: '9-SYNTHETIC TRUST.pdf'}, {id: 'e', name: '1099 - Bank.pdf'}]}]}]}];
  assert.deepEqual(k1Files(years).map(file => [file.id, file.said]), [['a', true], ['d', false]]);
  const gone = Object.assign(Error('gone'), {status: 404});
  const forms = await readFiledK1s('t', {remote: async () => ({years}), download: async () => {throw gone;}});
  assert.deepEqual(forms.map(entry => entry.name), ['K-1 Acme.pdf']);
  await assert.rejects(readFiledK1s('t', {remote: async () => ({years}), download: async () => {throw Object.assign(Error('no'), {status: 409});}}), /no/);
});

test('a year is its own row, and is never added to a statement or scaled by a share', () => {
  const year = normalizeFinance({row: 'year', holding: 7, year: 2024, contributed: 100, distributed: 20});
  assert.equal(yearRef(year), 'h7-2024');
  assert.deepEqual(parseRef('h7-2024'), {row: 'year', holding: 7, year: 2024});
  assert.equal(parseRef('h7-20240630').row, 'capital');
  assert.equal(yearTotals([{year: 2025, contributed: 1, distributed: 2}, {year: 2022, contributed: 1, distributed: 0}, {year: 2023, contributed: 0, distributed: 0}]).span, '2022–2023, 2025');
  const records = [ledger[0], {...ledger[2], share: 5000, vehicle: 1, class: 5}, {...year}, {...year, year: 2026},
    {row: 'capital', holding: 7, asOf: '2024-12-31', value: 1000, contributed: 400, distributed: 40, commitment: 0}];
  const [position] = positionsOn(records, '2025-06-30');
  assert.deepEqual([position.contributed, position.distributed, position.years.map(entry => [entry.year, entry.contributed])], [200, 20, [[2024, 100]]]);
  const [fund] = fundHistory([{...position, history: []}]);
  assert.deepEqual([fund.quarters, fund.value, fund.years.length], [[], 0, 1]);
});
