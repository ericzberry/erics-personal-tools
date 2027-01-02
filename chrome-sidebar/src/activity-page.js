// What runs inside an issuer's own page while the owner's card charges are read
// for subscriptions. One injected function, self-contained by necessity, doing
// one small thing per call; the runner (`card-activity.js`) decides the order.
//
// It only ever reads. What it presses is the card chooser, the date range, the
// next page, and "No, continue" on Chase's offer of help. Rows are returned for
// the card named in the call and for no other, and a canceled account is never
// chosen: American Express opens on whichever card it likes.
export function activityPage({issuer, op, digits = '', range = ''}) {
  const amex = issuer === 'amex';
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  const all = (root = document, found = []) => {
    for (const node of root.querySelectorAll('*')) {found.push(node); if (node.shadowRoot) all(node.shadowRoot, found);}
    return found;
  };
  const words = (node, found = []) => {
    for (const child of [...(node.shadowRoot?.childNodes || []), ...(node.childNodes || [])]) {
      if (child.nodeType === 3) {const said = clean(child.textContent); if (said) found.push(said);}
      else if (child.nodeType === 1 && !/^(script|style|noscript|title)$/i.test(child.tagName)) words(child, found);
    }
    return found;
  };
  const said = node => clean(words(node).join(' '));
  const label = node => said(node) || clean(node.getAttribute?.('aria-label'));
  const shown = node => typeof node.getClientRects !== 'function' || node.getClientRects().length > 0;
  const digitsOf = value => [...String(value).matchAll(/(?:ending in\s*|[•·*]{2,}\s*|\.{3}\s*|…\s*)(\d{4,6})/gi)].at(-1)?.[1] || '';
  const nameOf = value => clean(String(value).replace(/[®™]/g, '').split(/\s*(?:ending in|\(?\.{3}|\(?…|[•·*]{2,})/i)[0]);
  const role = (node, ...names) => names.includes(node.getAttribute('role'));
  const off = node => node.hasAttribute('disabled') || node.getAttribute('aria-disabled') === 'true';
  const press = node => {
    node.scrollIntoView?.({block: 'center'});
    node.dispatchEvent(new (node.ownerDocument.defaultView || window).MouseEvent('click', {bubbles: true, cancelable: true, composed: true}));
    return true;
  };
  const nodes = all(), closed = /cancell?ed|closed/i;
  const buttons = nodes.filter(node => node.tagName === 'BUTTON' || role(node, 'button'));
  const signedOut = /\/(login|logon)\b/i.test(location.pathname) || /\b(log|sign) ?in\b/i.test(document.title)
    || nodes.some(node => node.tagName === 'INPUT' && node.getAttribute('type') === 'password' && shown(node));
  const help = buttons.filter(node => /^no, continue$/i.test(label(node)) && shown(node)).at(-1);

  // Which card the page says it is showing, and the cards it lists.
  const chooser = amex ? nodes.find(node => (role(node, 'combobox') || node.tagName === 'BUTTON') && digitsOf(label(node))) : null;
  const options = amex ? nodes.filter(node => role(node, 'option')).map(node => {
    const text = `${clean(node.getAttribute('aria-label'))} ${said(node)}`;
    return {node, digits: digitsOf(text), name: nameOf(clean(node.getAttribute('aria-label')) || said(node)), cancelled: closed.test(text)};
  }) : nodes.filter(node => node.tagName === 'A' && node.closest('th') && /payment due/i.test(said(node.closest('table') || node))).map(node => {
    const text = said(node);
    return {node, digits: digitsOf(text), name: nameOf(text), cancelled: closed.test(text)};
  });
  const cards = options.filter(option => option.digits && option.name);
  const onCard = amex ? !!chooser : /\/summary\/[^/]+\/CARD\//i.test(location.hash);
  const current = amex ? digitsOf(chooser ? label(chooser) : '') : onCard ? digitsOf(document.title) : '';
  const cancelled = amex && !!chooser && (closed.test(label(chooser)) || !!cards.find(option => option.digits === current)?.cancelled);

  // The date range: a button that opens a panel of ranges on Amex, a component
  // holding its own options on Chase.
  const RANGE = /^(last \d+ days|since last statement|custom date range|20\d\d( year to date)?|[a-z]{3} \d{1,2}, 20\d\d.*)$/i;
  const ranges = amex ? buttons.filter(node => RANGE.test(label(node))) : [];
  const rows = () => {
    if (amex) return nodes.filter(node => node.tagName === 'INPUT' && /^select .+ USD$/i.test(clean(node.getAttribute('aria-label') || (node.id && nodes.find(tag => tag.tagName === 'LABEL' && tag.getAttribute('for') === node.id)?.textContent))))
      .map(node => [clean(node.getAttribute('aria-label') || nodes.find(tag => tag.tagName === 'LABEL' && tag.getAttribute('for') === node.id)?.textContent)]);
    return nodes.filter(node => node.tagName === 'TABLE' && /^ACTIVITY-/.test(node.id)).flatMap(table => [...table.querySelectorAll('tr')])
      .map(row => [...row.querySelectorAll('th,td')].map(cell => [...new Set(words(cell))].join(' | '))).filter(cells => cells.length >= 4 && /\d{4}/.test(cells[0]));
  };
  const more = amex ? buttons.filter(node => /^next$/i.test(label(node)) && !off(node)).at(-1)
    : nodes.filter(node => node.id === 'see-more-button_id').map(node => node.shadowRoot?.querySelector('button') || node).find(node => !off(node) && shown(node));

  if (op === 'look') {
    const page = signedOut ? '' : clean(document.body?.innerText ?? said(document.body)), list = signedOut ? [] : rows();
    return {signedOut, card: current, cancelled, onCard, help: !!help, more: !!more, count: list.length, first: list[0]?.join('|') || '', last: list.at(-1)?.[0] || '',
      trouble: /temporarily unavailable|unable to load your experience|having trouble with|something went wrong|(?:please )?try again later/i.test(page),
      range: ranges[0] ? label(ranges[0]) : '', ranges: [...new Set(ranges.slice(1).map(label))], cards: cards.map(({node, ...card}) => card)};
  }
  if (op === 'open') return {ok: !!chooser && (chooser.getAttribute('aria-expanded') === 'true' || press(chooser))};
  if (op === 'choose') {
    const option = cards.find(card => card.digits === digits && !card.cancelled);
    return {ok: !!option && press(option.node)};
  }
  if (op === 'continue') return {ok: !!help && press(help)};
  // Everything below is about one card, so it is that card or nothing.
  if (!digits || current !== digits || cancelled || signedOut) return {wrongCard: true};
  if (op === 'ranges') return {ok: !!ranges[0] && press(ranges[0])};
  if (op === 'range') {
    const target = amex ? ranges.slice(1).filter(node => label(node).toLowerCase() === range.toLowerCase()).at(-1)
      : nodes.filter(node => /^ACTIVITY-header-all transactions$/i.test(node.getAttribute('data-testid') || '')).map(node => node.shadowRoot?.querySelector('[role=option]') || node)[0];
    return {ok: !!target && press(target)};
  }
  if (op === 'more') return {ok: !!more && press(more)};
  if (op === 'rows') return {rows: rows()};
  return {};
}
