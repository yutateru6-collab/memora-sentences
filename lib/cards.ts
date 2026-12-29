import type { Card, SRSState } from '../types';

export type ImportCard = Omit<Card, 'id' | 'srsState' | 'sourceMaterialId'>;

export const parseCardRows = (rows: unknown, warnings?: string[]): ImportCard[] => {
  if (!Array.isArray(rows)) throw new Error('単語カードは配列にしてください。cards の後の [ と ] を確認してください。');
  if (!rows.length) throw new Error('単語カードが0枚です。空の配列 [] を、英単語（front）と意味（back）が入った配列に直してください。');
  const seen = new Set<string>();
  const cards: ImportCard[] = [];
  let duplicates = 0;
  rows.forEach((item, index) => {
    const rawFront = item?.front ?? item?.word;
    const rawBack = item?.back ?? item?.meaning;
    const front = typeof rawFront === 'string' ? rawFront.trim() : '';
    const back = typeof rawBack === 'string' ? rawBack.trim() : '';
    if (!front || !back) {
      throw new Error(`単語カードの${index + 1}枚目に${!front ? '単語（front）' : '意味（back）'}がありません。空欄を直してください。`);
    }
    const key = front.toLowerCase();
    // Only consolidate duplicates during a new import. Never renumber an
    // existing word file, whose indices are the keys of its saved history.
    if (warnings && seen.has(key)) {
      duplicates++;
      return;
    }
    seen.add(key);
    const card: ImportCard = { front, back };
    for (const field of ['lemma', 'pronunciation', 'memo'] as const) {
      const value = item[field];
      if (value == null || value === '') continue;
      if (typeof value !== 'string') throw new Error(`単語カードの${index + 1}枚目の ${field} は文字列にしてください。`);
      if (value.trim()) card[field] = value.trim();
    }
    cards.push(card);
  });
  if (duplicates) warnings?.push(`重複した単語が${duplicates}枚あります。先に出たカードを残します。`);
  return cards;
};

export const parseCardJson = (text: string, repairs: string[]): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    // Repair only syntax outside already valid quoted strings.
    const fixed = text.replace(/"(?:[^"\\]|\\.)*"|[“”]|,(?=\s*[}\]])/g, match =>
      match.startsWith('"') ? match : match === ',' ? '' : '"');
    if (fixed !== text) {
      try {
        const data = JSON.parse(fixed);
        repairs.push('JSONの引用符または末尾の余分なカンマを補正しました。');
        return data;
      } catch { /* Use the same actionable message below. */ }
    }
    throw new Error('単語・確認問題のJSONを読み取れません。区切りの間にある [ ] や { } の閉じ忘れ、半角の引用符とカンマ、回答の途中切れを確認してください。');
  }
};

export const parseImportCards = (raw: string, warnings?: string[], repairs: string[] = []): ImportCard[] => {
  const text = raw.trim().replace(/^```(?:json|text)?\s*/i, '').replace(/\s*```$/, '').trim();
  if (!text) throw new Error('単語カードが0枚です。単語と意味を含むデータを指定してください。');
  if (text.startsWith('[') || text.startsWith('{')) {
    const parsed = parseCardJson(text, repairs) as { cards?: unknown; words?: unknown; questions?: unknown };
    if (parsed?.questions || (Array.isArray(parsed) && parsed[0]?.question)) {
      throw new Error('確認問題が含まれています。本文と一緒に「教材データ」に貼り付けてください。');
    }
    return parseCardRows(Array.isArray(parsed) ? parsed : parsed?.cards ?? parsed?.words, warnings);
  }

  // Support pre-JSON "word / meaning / pronunciation / memo" files.
  const rows = text.split(/\r?\n/).filter(line => line.trim()).map((line, index) => {
    const spaced = line.split(/\s+\/\s+/);
    const [front, back, pronunciation, ...memo] = (spaced.length >= 2 ? spaced : line.split('/')).map(part => part.trim());
    if (!front || !back) throw new Error(`単語データの${index + 1}行目は「英単語 / 意味」の順にしてください。単語カードのJSON配列も使えます。`);
    const match = front.replace(/^[^A-Za-z0-9]+/, '').match(/^(.+?)\s+([ァ-ヶー]*[［\[][ァ-ヶー]+[］\]][ァ-ヶー]*|[ァ-ヶー]+)$/);
    if (match && memo.length && /語源|雑学|【覚え方】/.test(pronunciation)) {
      return {
        front: match[1], back, pronunciation: match[2].replace(/［/g, '[').replace(/］/g, ']'),
        memo: `${pronunciation.startsWith('【語源・雑学】') ? '' : '【語源・雑学】\n'}${pronunciation}\n\n【例文】\n${memo.join(' / ')}`,
      };
    }
    return { front, back, pronunciation, memo: memo.join(' / ') };
  });
  return parseCardRows(rows, warnings);
};

export const parseStoredCards = (raw: string): Card[] => {
  // Older versions saved empty arrays and incomplete rows. Keep valid cards
  // at their original indices even when a broken row precedes them.
  const text = raw.trim().replace(/^```(?:json|text)?\s*/i, '').replace(/\s*```$/, '').trim();
  if (text.startsWith('[')) {
    const rows = parseCardJson(text, []);
    if (Array.isArray(rows)) {
      return rows.flatMap((row, id) => {
        const front = row?.front ?? row?.word;
        const back = row?.back ?? row?.meaning;
        if (typeof front !== 'string' || !front.trim() || typeof back !== 'string' || !back.trim()) return [];
        return [{ ...parseCardRows([row])[0], id }];
      });
    }
  }
  return parseImportCards(text).map((card, id) => ({ ...card, id }));
};

// When replacing a word file, keep only history for unchanged word/meaning
// pairs. A new order must never transfer a rating to an unrelated word.
export const remapCardStats = (oldCards: Card[], nextCards: ImportCard[], stats: Record<number, SRSState> = {}) => {
  const key = (card: ImportCard) => JSON.stringify([card.front.toLowerCase(), card.back]);
  const previous = new Map(oldCards.map(card => [key(card), stats[Number(card.id)]]));
  const next: Record<number, SRSState> = {};
  nextCards.forEach((card, index) => {
    const state = previous.get(key(card));
    if (state) next[index] = state;
  });
  return next;
};
