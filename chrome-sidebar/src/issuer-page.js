// What runs inside an issuer's own page while the owner's cards are updated.
//
// One injected function, self-contained by necessity: nothing from this module
// reaches it except its argument. It does one small thing per call — say where
// the page is, open the card chooser, choose a card, follow a named link, list
// the offers, add one, show one benefit's details — and the runner beside it (`card-update.js`) decides the
// order and the pace.
//
// Two rules hold in here rather than out there, so no order of calls can break
// them. Reading or adding names the card it is for, and is refused unless the
// page says that card is the one selected. And a canceled account is never
// chosen: American Express opens on whichever card it likes, including one that
// was closed, so what is on screen before a choice is never read.
export function issuerPage({issuer, op, digits = '', name = '', key = ''}) {
  const amex = issuer === 'amex';
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  // Chase builds its controls out of web components, so the walk goes through
  // open shadow roots; nothing else on the page can be found without it.
  const all = (root = document, found = []) => {
    for (const node of root.querySelectorAll('*')) {
      found.push(node);
      if (node.shadowRoot) all(node.shadowRoot, found);
    }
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
  // What a person sees. Pages carry hidden error templates, and one of those
  // must never pass for an error.
  const visible = node => clean(node?.innerText ?? said(node));
  const label = node => said(node) || clean(node.getAttribute?.('aria-label'));
  const shown = node => typeof node.getClientRects !== 'function' || node.getClientRects().length > 0;
  // Amex sets its dots in pieces, so they arrive as "••• • 99007".
  // "ending in 99007", "••••99007", "(...2222)", "...2222".
  const digitsOf = value => [...String(value).matchAll(/(?:ending in\s*|[•·*](?:\s*[•·*])+\s*|\.{3}\s*|…\s*)(\d{4,6})/gi)].at(-1)?.[1] || '';
  const role = (node, ...names) => names.includes(node.getAttribute('role'));
  const press = node => {
    node.scrollIntoView?.({block: 'center'});
    // An SVG has no click() of its own, and Chase's add button is one.
    node.dispatchEvent(new (node.ownerDocument.defaultView || window).MouseEvent('click', {bubbles: true, cancelable: true, composed: true}));
  };
  const nodes = all();
  const place = `${location.pathname}${location.hash.split('?')[0]}`;
  const listing = amex ? location.pathname.startsWith('/offers/') : /\/merchantOffers\/offer-hub/.test(location.hash);
  const chooser = nodes.find(node => amex
    // Amex's front page has the same chooser with no card chosen in it yet.
    ? role(node, 'combobox') && (digitsOf(label(node)) || /^overview$/i.test(label(node)))
    : /\/(merchantOffers|benefits)\//.test(location.hash) && (node.tagName === 'BUTTON' || role(node, 'button', 'combobox')) && digitsOf(label(node)) && shown(node));
  const options = nodes.filter(node => role(node, 'option')).map(node => {
    const text = clean(node.getAttribute('aria-label')) || said(node), full = digitsOf(text) ? text : `${text} ${said(node)}`;
    return {node, digits: digitsOf(full), cancelled: /cancell?ed|closed/i.test(full),
      name: clean(full.split(/\s*(?:ending in|\(\.{3}|\.{3}|…|[•·*]{2,})/i)[0])};
  }).filter(option => option.digits && option.name);
  const current = chooser ? digitsOf(label(chooser)) : '';
  const cancelled = !!chooser && /cancell?ed|closed/i.test(`${label(chooser)} ${options.find(option => option.digits === current)?.cancelled ? 'canceled' : ''}`);
  const signedOut = /\/(login|logon)\b/i.test(location.pathname) || /\b(log|sign) ?in\b/i.test(document.title)
    || nodes.some(node => node.tagName === 'INPUT' && node.getAttribute('type') === 'password' && shown(node));

  if (op === 'look') {
    const page = signedOut ? '' : visible(document.body);
    return {place, listing, signedOut, chooser: !!chooser, card: current, cancelled,
      // A canceled card's pages only ever say this; the card is not yet chosen.
      trouble: !cancelled && /temporarily unavailable|unable to load your experience|having trouble with|something went wrong|(?:please )?try again later/i.test(page),
      options: options.map(({node, ...option}) => option),
      // What the page itself counts, which is the only proof an offer saved.
      count: amex && !cancelled ? Number(/Added to Card \((\d+)\)/.exec(page)?.[1] ?? NaN) : NaN};
  }
  if (op === 'open') {if (chooser && chooser.getAttribute('aria-expanded') !== 'true') press(chooser); return {ok: !!chooser};}
  if (op === 'choose') {
    const option = options.find(item => item.digits === digits && !item.cancelled);
    if (option) press(option.node);
    return {ok: !!option};
  }
  if (op === 'go') {
    const wanted = name.toLowerCase();
    const links = nodes.filter(node => (/^(A|BUTTON)$/.test(node.tagName) || role(node, 'link', 'button', 'tab', 'menuitem')) && shown(node)
      && [said(node), clean(node.getAttribute('aria-label'))].some(text => text.toLowerCase() === wanted));
    // A component and the native control inside it say the same words; the
    // innermost one is the control.
    const link = links.at(-1);
    if (link) press(link);
    return {ok: !!link};
  }
  // Everything below reads or changes one card, so it is that card or nothing.
  if (!digits || current !== digits || cancelled || signedOut) return {wrongCard: true};
  if (op === 'text') {
    const main = document.querySelector('main') || document.body;
    return {text: String(main.innerText ?? said(main)).slice(0, 60000), url: location.href};
  }
  // The benefits page for this card. Amex names a card in its addresses with a
  // key of its own, which only its own links say, so it is read off one.
  if (op === 'benefits') {
    const keys = nodes.filter(node => node.tagName === 'A' && /\/rewards\b/.test(node.getAttribute('href') || ''))
      .map(node => new URL(node.getAttribute('href'), location.href)).filter(url => url.hostname === location.hostname).map(url => url.searchParams.get('account_key'));
    const found = keys.find(Boolean);
    return {path: found ? `/card-benefits/view-all?account_key=${encodeURIComponent(found)}` : ''};
  }
  // A benefit's details, which is where it is enrolled in. This opens them and
  // presses nothing inside them. A benefit filed here under another title is
  // still named on its tile: Priority Pass is part of the lounge collection.
  if (op === 'benefit') {
    const plain = value => ` ${clean(String(value).toLowerCase().replace(/\+/g, ' plus ').replace(/[^a-z0-9]+/g, ' '))} `;
    const kinds = /^(a|an|and|the|of|for|with|your|at|in|on|to|annual|monthly|quarterly|access|benefits?|complimentary|credits?|enrollment|memberships?|statement|status|visits?|\d+)$/;
    const named = plain(name).trim().split(' ').filter(word => !kinds.test(word));
    if (!named.length) return {ok: false};
    const tiles = nodes.filter(node => node.tagName === 'BUTTON' && /^learn more about /i.test(node.getAttribute('aria-label') || ''))
      .map(node => ({node, title: plain(clean(node.getAttribute('aria-label')).slice(17)), text: plain(node.parentElement?.parentElement?.textContent || '')}));
    const titled = tiles.filter(tile => named.every(word => tile.title.includes(` ${word} `)));
    const found = titled.length ? titled : tiles.filter(tile => tile.text.includes(` ${named.join(' ')} `));
    const tile = found.find(item => shown(item.node)) || found[0];
    if (!tile) return {ok: false};
    const open = nodes.some(node => role(node, 'dialog') && shown(node) && plain(node.textContent).includes(tile.title.trim()));
    if (!open) press(tile.node);
    return {ok: true, open};
  }
  if (!listing) return {wrongPage: true};

  const furniture = /^(view details?|terms apply|add to card|added to card|expires\b.*|new)$/i;
  const row = button => {
    let node = button;
    for (let i = 0; i < 9 && node.parentElement && !/view details?/i.test(said(node)); i++) node = node.parentElement;
    const lines = words(node);
    const [title = '', ...rest] = lines.filter(line => !furniture.test(line));
    return {name: title, summary: clean(rest.join(' ')), dates: lines.find(line => /^expires\b/i.test(line)) || '', added: false, node: button};
  };
  const tile = node => {
    const button = [...node.querySelectorAll('[data-testid=commerce-tile-button]')][0];
    let text = clean(node.getAttribute('aria-label')) || said(node);
    text = text.replace(/^\d+ of \d+\s+/, '').replace(/\s*(success added|add offer|added)\s*$/i, '');
    if (node.querySelector('[data-testid=tile-banner]')) text = text.replace(/^new\s+/i, '');
    const ends = /\s*(expiring soon|last day|\d+ days? left)\s*$/i.exec(text)?.[1] || '';
    if (ends) text = clean(text.slice(0, text.toLowerCase().lastIndexOf(ends.toLowerCase())));
    const [, merchant = text, summary = ''] = /^(.+?)\s+((?:up to\s+)?(?:\$\s?\d[\d,.]*|\d[\d.]*%).*)$/i.exec(text) || [];
    return {name: merchant, summary, dates: ends, added: !button, node: button};
  };
  const seen = new Set();
  const offers = (amex ? nodes.filter(node => node.getAttribute('data-testid') === 'merchantOfferListAddButton').map(row)
    : nodes.filter(node => node.getAttribute('data-testid') === 'commerce-tile').map(tile))
    .map(offer => ({...offer, key: clean(`${offer.name} ${offer.summary}`).toLowerCase()}))
    .filter(offer => offer.name && offer.summary && !seen.has(offer.key) && seen.add(offer.key));
  if (op === 'offers') return {offers: offers.map(({node, ...offer}) => offer), url: location.href};
  if (op === 'add') {
    const offer = offers.find(item => item.key === key && !item.added);
    if (offer) press(offer.node);
    return {ok: !!offer};
  }
  return {};
}
