import type { Card, SRSState, StoredMaterialWithFiles } from '../types';

export type Grade = 'again' | 'hard' | 'good' | 'easy';
const DAY = 86_400_000;

// The persisted key is the position in the original word file. Attach it
// before filtering, sorting or mixing materials with overlapping card IDs.
export const cardsWithHistory = (
  cards: Card[],
  material: Pick<StoredMaterialWithFiles, 'id' | 'cardStats'>,
): Card[] => cards.map(card => ({
  ...card,
  sourceMaterialId: material.id,
  srsState: material.cardStats?.[Number(card.id)],
}));

export const isDue = (card: Card, now: number) => !!card.srsState && card.srsState.dueDate <= now;

export const reviewOrder = (cards: Card[], now: number): Card[] => {
  const priority = (card: Card) => isDue(card, now) ? 0 : !card.srsState ? 1 : 2;
  return [...cards].sort((a, b) => priority(a) - priority(b)
    || (a.srsState?.dueDate ?? 0) - (b.srsState?.dueDate ?? 0));
};

// Retain existing ease and repetition values. All four labels and the
// persisted schedule use the same calculation, including after a lapse.
export const calculateSRS = (current: SRSState | undefined, grade: Grade, now = Date.now()): SRSState => {
  const repetition = current?.repetition ?? 0;
  const days = repetition > 0 ? current!.interval : 0;
  const ease = current?.efactor ?? 2.5;
  const hard = days ? Math.max(days + 1, Math.round(days * 1.2)) : 1;
  const good = days ? Math.max(hard + 1, Math.round(days * ease)) : 3;
  const easy = days ? Math.max(good + 2, Math.round(days * ease * 1.3)) : 7;
  const interval = { again: 0, hard, good, easy }[grade];
  const adjustment = { again: -0.2, hard: -0.15, good: 0, easy: 0.1 }[grade];
  return {
    interval,
    repetition: grade === 'again' ? 0 : repetition + 1,
    efactor: Math.min(3.5, Math.max(1.3, ease + adjustment)),
    dueDate: now + interval * DAY,
  };
};

export const getNextReviewText = (grade: Grade, current?: SRSState) =>
  grade === 'again' ? '今すぐ' : `${calculateSRS(current, grade).interval}日後`;
