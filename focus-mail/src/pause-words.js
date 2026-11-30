// What the pause screen says. One entry is drawn at random each time, never the one shown last.
// Quotations are from works in the public domain; the questions and notes are this app's own.
(function (root) {
  const QUOTES = [
    ['To be everywhere is to be nowhere.', 'Seneca, Letters to Lucilius'],
    ['While we are postponing, life speeds by.', 'Seneca, Letters to Lucilius'],
    ['It is not that we have a short space of time, but that we waste much of it.', 'Seneca, On the Shortness of Life'],
    ['Confine thyself to the present.', 'Marcus Aurelius, Meditations'],
    ['Occupy thyself with few things, says the philosopher, if thou wouldst be tranquil.', 'Marcus Aurelius, Meditations'],
    ['It is not enough to be industrious; so are the ants. What are you industrious about?', 'Henry David Thoreau, letter to H. G. O. Blake'],
    ['Our life is frittered away by detail.', 'Henry David Thoreau, Walden'],
    ['The cost of a thing is the amount of what I will call life which is required to be exchanged for it, immediately or in the long run.', 'Henry David Thoreau, Walden'],
    ['As if you could kill time without injuring eternity.', 'Henry David Thoreau, Walden'],
    ['The one prudence in life is concentration; the one evil is dissipation.', 'Ralph Waldo Emerson, The Conduct of Life'],
    ['Nothing can bring you peace but yourself.', 'Ralph Waldo Emerson, Self-Reliance'],
    ['My experience is what I agree to attend to.', 'William James, The Principles of Psychology'],
    ['The art of being wise is the art of knowing what to overlook.', 'William James, The Principles of Psychology'],
    ['All the unhappiness of men arises from one single fact, that they cannot stay quietly in their own chamber.', 'Blaise Pascal, Pensées'],
    ['First say to yourself what you would be; and then do what you have to do.', 'Epictetus, Discourses'],
    ['Attention is the rarest and purest form of generosity.', 'Simone Weil, letter to Joë Bousquet'],
    ['Forever is composed of Nows.', 'Emily Dickinson'],
    ['Lost time is never found again.', 'Benjamin Franklin, Poor Richard’s Almanack'],
  ].map(([text, by]) => ({ kind: 'quote', text, by }));

  const QUESTIONS = [
    'What were you in the middle of?',
    'Is this what you meant to open?',
    'What would make the next hour a good one?',
    'If you close this tab, what will you go back to?',
    'What is the one thing that matters before your next delivery?',
    'What are you putting off, and what is its smallest first step?',
    'Will you be glad you opened this, ten minutes from now?',
    'What would finishing early today make room for?',
  ].map((text) => ({ kind: 'question', text }));

  const NOTES = [
    'Nothing there needs you right now.',
    'It will all still be there this evening.',
    'The urge passes whether you follow it or not.',
    'You came here on purpose once. This time it was a reflex.',
    'One thing, done, is worth more than five things opened.',
    'The work you left is closer to finished than it feels.',
  ].map((text) => ({ kind: 'note', text }));

  const BREATH = [{ kind: 'breath', text: 'Breathe while you wait.' }];

  // Breathing shows up about as often as any two other lines, so it stays a change of pace.
  const WORDS = [...QUOTES, ...QUESTIONS, ...NOTES, ...BREATH, ...BREATH];

  root.FocusMailWords = { WORDS, QUOTES, QUESTIONS, NOTES };
  if (typeof module === 'object' && module.exports) module.exports = root.FocusMailWords;
})(typeof globalThis !== 'undefined' ? globalThis : self);
