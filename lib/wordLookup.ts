import type { Card } from '../types';

// Keep internal punctuation. "we're" and "were", or "re-sign" and "resign",
// must not become interchangeable when stripping punctuation around a word.
export const normalizeWord = (word: string) => word.normalize('NFKC')
  .toLowerCase().replace(/[’‘]/g, "'").replace(/[‐‑]/g, '-')
  .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');

const dictionaryKey = (value: string) => normalizeWord(value
  .replace(/\[.*?\]|\(.*?\)|【.*?】|（.*?）/g, '')
  .trim().replace(/\s+/g, ' '));

// These are forms of a specific headword, never arbitrary prefixes.
// New materials can supply a lemma for less common irregular forms.
const irregular: Record<string, string> = {
  be: 'am is are was were been being', have: 'has had having', do: 'does did done doing',
  go: 'goes went gone going', come: 'came coming', become: 'became becoming',
  get: 'got gotten getting', make: 'made making', take: 'took taken taking',
  give: 'gave given giving', see: 'saw seen seeing', say: 'said', tell: 'told',
  leave: 'left leaving', find: 'found', keep: 'kept', feel: 'felt', lose: 'lost losing',
  bring: 'brought', buy: 'bought', build: 'built', think: 'thought', teach: 'taught',
  catch: 'caught', know: 'knew known', understand: 'understood', begin: 'began begun beginning',
  write: 'wrote written writing', speak: 'spoke spoken', eat: 'ate eaten', drink: 'drank drunk',
  drive: 'drove driven driving', ride: 'rode ridden riding', run: 'ran running', swim: 'swam swum swimming',
  grow: 'grew grown', draw: 'drew drawn', fly: 'flew flown', fall: 'fell fallen',
  show: 'showed shown', throw: 'threw thrown', break: 'broke broken', wear: 'wore worn',
  hold: 'held', hear: 'heard', meet: 'met', pay: 'paid', sell: 'sold', send: 'sent',
  spend: 'spent', sit: 'sat sitting', stand: 'stood', win: 'won winning', choose: 'chose chosen choosing',
  sing: 'sang sung', ring: 'rang rung', rise: 'rose risen', shine: 'shone shined', sleep: 'slept',
  forget: 'forgot forgotten forgetting', forgive: 'forgave forgiven', freeze: 'froze frozen',
  learn: 'learned learnt', mean: 'meant', read: 'read', lie: 'lay lain lied lying', lay: 'laid',
  lead: 'led', lend: 'lent', cost: 'cost', hurt: 'hurt', cut: 'cut cutting', put: 'put putting',
  let: 'let letting', set: 'set setting', hit: 'hit hitting', wake: 'woke woken', hide: 'hid hidden hiding',
  fight: 'fought', blow: 'blew blown', feed: 'fed',
  child: 'children', man: 'men', woman: 'women', person: 'people', foot: 'feet', tooth: 'teeth',
  mouse: 'mice', goose: 'geese', life: 'lives', leaf: 'leaves', knife: 'knives',
  good: 'better best', bad: 'worse worst',
};

const inflections = (base: string): string[] => {
  if (!/^[a-z]+$/.test(base) || base.length < 2) return [];
  const forms = [base + "'s"];
  if (['be','have','go','do'].includes(base)) return forms.concat(irregular[base].split(' '));
  if (/[^aeiou]y$/.test(base)) forms.push(base.slice(0, -1) + 'ies');
  else forms.push(base + (/(s|x|z|ch|sh)$/.test(base) ? 'es' : 's'));
  if (Object.hasOwn(irregular, base)) forms.push(...irregular[base].split(' '));

  const dropE = /[^eoy]e$/.test(base);
  const double = /^[^aeiou]*[aeiou][bdgklmnprst]$/.test(base)
    || /^(admit|begin|commit|control|drop|equip|forget|occur|permit|prefer|refer|regret|submit)$/.test(base);
  const stem = double ? base + base.at(-1) : base;
  if (!Object.hasOwn(irregular, base)) {
    if (/[^aeiou]y$/.test(base)) forms.push(base.slice(0, -1) + 'ied');
    else forms.push(stem + (base.endsWith('e') ? 'd' : 'ed'));
  }
  if (base.endsWith('ie')) forms.push(base.slice(0, -2) + 'ying');
  else forms.push((dropE ? base.slice(0, -1) : stem) + 'ing');
  return forms;
};

export const buildWordLookup = (cards: Card[]) => {
  const exact = new Map<string, Card>();
  const derived = new Map<string, Card | null>();
  const phrases = new Map<string, { tokens: string[]; card: Card }[]>();

  for (const card of cards) {
    const key = dictionaryKey(card.front);
    if (!key) continue;
    if (key.includes(' ')) {
      const tokens = key.split(' ');
      const group = phrases.get(tokens[0]) ?? [];
      group.push({ tokens, card });
      phrases.set(tokens[0], group);
      continue;
    }
    if (!exact.has(key)) exact.set(key, card);
    const base = card.lemma ? dictionaryKey(card.lemma) : key;
    for (const form of [base, ...inflections(base)]) {
      // Ambiguous fallback forms (e.g. "saw" as an inflection) cannot
      // displace an exact card or silently pick whichever was stored first.
      const other = derived.get(form);
      if (other === undefined) derived.set(form, card);
      else if (other && dictionaryKey(other.lemma || other.front) !== base) derived.set(form, null);
    }
  }

  return (words: string[]): (Card | undefined)[] => {
    const keys = words.map(normalizeWord);
    const matches = keys.map(key => exact.get(key) ?? derived.get(key) ?? undefined);
    if (phrases.size) {
      keys.forEach((key, index) => {
        for (const { tokens, card } of phrases.get(key) ?? []) {
          if (tokens.every((token, offset) => token === keys[index + offset])) {
            tokens.forEach((_, offset) => { matches[index + offset] ??= card; });
          }
        }
      });
    }
    return matches;
  };
};
