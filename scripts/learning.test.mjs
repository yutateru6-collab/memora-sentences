import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWordLookup } from '../lib/wordLookup.ts';
import { calculateSRS, cardsWithHistory, getNextReviewText, isDue, reviewOrder } from '../lib/srs.ts';

const makeCards = (...words) => words.map((front, id) => ({ id, front, back: `意味${id}` }));
const lookup = (cards, sentence) => buildWordLookup(cards)(sentence.split(' ')).map(card => card?.front);

test('a complete match beats earlier cards with the same prefix or base form', () => {
  const deck = makeCards('contrast', 'contribute', 'contributes', 'study', 'studies');
  for (const cards of [deck, [...deck].reverse()]) {
    assert.deepEqual(lookup(cards, '“Contribute,” contributed CONTRAST contributes studies contribution'),
      ['contribute', 'contribute', 'contrast', 'contributes', 'studies', undefined]);
  }
  assert.deepEqual(lookup(makeCards('contrast'), 'contribute contributed control'), [undefined, undefined, undefined]);
});

test('inflections, irregulars, supplied lemmas and punctuation are handled conservatively', () => {
  const cards = makeCards('study', 'watch', 'make', 'run', 'write', 'go', 'child', 'were', 'sign', 'artist', 'try', 'stop');
  cards.push({ id: 12, front: 'froze', lemma: 'freeze', back: '凍る' });
  assert.deepEqual(lookup(cards, 'studies studied watching watches making running written went children we’re re-sign artist’s tried stopped freeze froze'),
    ['study','study','watch','watch','make','run','write','go','child',undefined,undefined,'artist','try','stop','froze','froze']);
  assert.deepEqual(lookup(makeCards('in contrast'), 'in winter in contrast,'), [undefined,undefined,'in contrast','in contrast']);
  assert.deepEqual(lookup(makeCards('rate', 'rat'), 'rating'), ['rate']);
  assert.deepEqual(lookup(makeCards('shine', 'sleep', 'rise', 'forget', 'lie', 'do', 'go'), 'shone slept risen forgot lying does goes dos gos'),
    ['shine','sleep','rise','forget','lie','do','go',undefined,undefined]);
  assert.deepEqual(lookup(makeCards('freeze', 'frozen'), 'freeze freezes froze frozen freezing'),
    ['freeze','freeze','freeze','frozen','freeze']);
  assert.deepEqual(lookup(makeCards('lie', 'lay'), 'lay laid lies lying'), ['lay','lay','lie','lie']);
  assert.deepEqual(lookup(makeCards('see','saw'), 'saw seen'), ['saw','see']);
  assert.deepEqual(lookup(makeCards('contribute','contrast'), 'contributed contributing contributes contribution contrary'),
    ['contribute','contribute','contribute',undefined,undefined]);
});

const day = 86_400_000;
const now = 1796300000000;
const history = { interval: 12, repetition: 3, efactor: 2.5, dueDate: now - day };

test('filtering and sorting retain original indices, even across materials', () => {
  const cards = makeCards('contrast', 'contribute', 'change');
  const future = { ...history, interval: 1, repetition: 1, dueDate: now + day };
  const deck = cardsWithHistory(cards, { id: 42, cardStats: { 0: future, 2: history } });
  const other = cardsWithHistory(cards, { id: 37, cardStats: { 2: { ...history, interval: 8 } } });
  assert.deepEqual(reviewOrder(deck, now).map(card => card.id), [2, 1, 0]);
  const due = [...deck, ...other].filter(card => isDue(card, now));
  assert.deepEqual(due.map(card => [card.sourceMaterialId, card.id, card.front, calculateSRS(card.srsState,'good',now).interval]),
    [[42,2,'change',30],[37,2,'change',20]]);
});

test('again is immediately due, other button labels agree with persisted intervals', () => {
  const again = calculateSRS(history, 'again', now);
  assert.deepEqual([again.interval, again.repetition, again.dueDate], [0, 0, now]);
  assert.equal(getNextReviewText('again'), '今すぐ');
  for (const state of [undefined, again, history, { ...history, efactor: 1.3, interval: 1 }]) {
    const values = ['hard','good','easy'].map(grade => {
      const next = calculateSRS(state, grade, now);
      assert.equal(getNextReviewText(grade, state), `${next.interval}日後`);
      assert.equal(next.dueDate, now + next.interval * day);
      return next.interval;
    });
    assert.ok(values[0] > 0 && values[0] < values[1] && values[1] < values[2]);
    if (!state?.repetition) assert.deepEqual(values, [1,3,7]);
  }
});
