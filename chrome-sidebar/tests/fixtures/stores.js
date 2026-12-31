// A synthetic wallet for the store alert. Every name and digit is made up.
export const NOW = new Date('2026-05-10T12:00:00');
export const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const entry = (n, value) => ({id: id(n), kind: 'benefit', name: '', source: '', value: '', due: '', state: 'available', url: '', notes: '', secret: '', secretHint: '', card: '', cadence: '', remaining: '', updatedAt: '2026-05-01T00:00:00.000Z', ...value});
const rule = value => ({category: 'Other', channel: 'Any', merchant: '', rate: 0, remaining: null, active: true, end: '', condition: '', ...value});
export const rate = (n, value, rules = []) => ({id: id(n), name: '', unit: 'cash', base: 1, cpp: 1, source: '', checked: '2026-05-01', notes: '', ...value, rules: JSON.stringify(rules.map(rule))});
export const fixture = () => ({
  wallet: [
    entry(1, {kind: 'card', name: 'Synthetic Platinum', source: 'American Express', secretHint: '9007'}),
    entry(2, {kind: 'card', name: 'Synthetic Everyday', source: 'Example Bank', secretHint: '2222'}),
    entry(3, {kind: 'card', name: 'Synthetic Freedom', source: 'Chase', secretHint: '3333'}),
    entry(4, {kind: 'card', name: 'Synthetic Store Card', source: 'Chase', secretHint: '4444'}),
    entry(5, {kind: 'card', name: 'Old Platinum', source: 'American Express', secretHint: '9005', state: 'cancelled'}),
    entry(10, {name: 'Saks credit', source: 'American Express', value: '$50 twice a year', cadence: 'semiannual', remaining: '$50', card: id(1)}),
    entry(11, {name: 'Best rate guarantee credit', source: 'American Express', value: '$75 anywhere in the United States', cadence: 'annual', remaining: '$75', card: id(1)}),
    entry(12, {name: 'Target credit', source: 'American Express', value: '$99 a year', cadence: 'annual', remaining: '$99', card: id(5)})
  ],
  cards: [
    rate(31, {name: 'Synthetic Platinum', unit: 'points', cpp: 1}, [{category: 'Travel', channel: 'Direct', rate: 5, condition: 'Flights booked with the airline'}, {category: 'Travel', rate: 5, condition: 'Hotels prepaid through Amex Travel'}]),
    rate(32, {name: 'Synthetic Everyday', base: 2}),
    rate(33, {name: 'Synthetic Freedom'}),
    rate(34, {name: 'Synthetic Store Card'}, [{category: 'Online shopping', channel: 'Online', merchant: 'Amazon', rate: 5}])
  ],
  catalogs: [
    {id: 'chase-offers', programId: 'chase-offers', label: 'Chase Offers', offers: [
      {key: 'a', name: 'Best Buy', summary: '10% cash back, up to $20', card: 'Synthetic Freedom •••• 3333', badge: 'Added', dates: 'Expires 8/1/2026'},
      {key: 'b', name: 'Target Optical', summary: '30% cash back', card: 'Synthetic Freedom •••• 3333', badge: 'Added', dates: ''},
      {key: 'c', name: 'Gardyn', summary: '10% cash back', card: 'Synthetic Freedom •••• 3333', badge: 'Added', dates: ''}]},
    {id: 'amex-offers', programId: 'amex-offers', label: 'Amex Offers', offers: [
      {key: 'd', name: 'Best Buy', summary: 'Spend $100 or more, earn $20 back', card: 'Synthetic Platinum •••• 9007', badge: '', dates: 'Expires 7/15/2026'},
      {key: 'e', name: 'Best Buy', summary: '40% back', card: 'Old Platinum •••• 9005', badge: 'Added', dates: ''}]}
  ],
  documents: []
});
