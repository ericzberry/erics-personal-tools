// What runs inside UBS's own pages while the owner's funds are read.
//
// One injected function, self-contained by necessity, and it only looks: it
// takes no argument, so there is nothing it can be told to do, and it presses,
// types, submits, scrolls and follows nothing. `ubs-walk.js` beside it moves
// between pages by address and can name only the balances page and a trust's
// holdings. Between them there is no way to reach a transfer, a wire, a
// message or a request; `tests/ubs-walk.test.js` holds both halves to that.
export function ubsPage() {
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  const money = value => {
    const said = clean(value), digits = said.replace(/[^\d.]/g, '');
    return /\d/.test(digits) ? Number(digits) * (/^\(|^[-−–]/.test(said) ? -1 : 1) : null;
  };
  const path = location.pathname;
  if (/^\/cauth(\/|$)/.test(path) || document.querySelector('input[type="password"]')) return {path, signedOut: true};
  // The balances page: a table whose second level is the trust an account is
  // filed under, each linked to the holdings of everything inside it.
  const rows = [...document.querySelectorAll('.datagrid-row')].map(row => {
    const link = row.querySelector('a');
    return {level: Number((/\blevel-(\d)/.exec(row.className) || [])[1]), name: clean(link?.textContent),
      href: link?.getAttribute('href') || '', value: money(row.children[1]?.textContent)};
  });
  // A trust's holdings: one grid per kind of asset. Each grid's first row is
  // that kind's total, and a fund's whole name is in its tooltip, because the
  // column cuts it short. Long grids draw only the rows near the screen, so the
  // securities inside one are not taken: the total above them is.
  const grids = [...document.querySelectorAll('.ag-body-container')].map(grid => [...grid.querySelectorAll('.ag-row')].map(row => {
    const cell = id => row.querySelector(`[col-id="${id}"]`);
    const level = Number((/\bag-row-level-(\d)/.exec(row.className) || [])[1]);
    const named = cell('description');
    return {at: Number(row.getAttribute('row-index')), level,
      name: clean(named?.querySelector('[title]')?.getAttribute('title') || named?.textContent || (level === 0 ? row.textContent : '')),
      price: clean(cell('price')?.textContent), value: money(cell('marketValue')?.textContent)};
  }).sort((a, b) => a.at - b.at)).filter(grid => grid.length)
    .map(grid => /^non-?traditional/i.test(grid[0].name) ? grid.filter(row => row.level === 0 || row.level === 2) : grid.filter(row => row.level === 0));
  return {path, signedOut: false, rows, grids,
    account: clean(document.querySelector('.account-selector .placeholder__label')?.textContent),
    total: money(document.querySelector('.investment-value-number .primary-number')?.textContent)};
}
