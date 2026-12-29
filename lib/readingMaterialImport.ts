import type { QuizQuestion, TranscriptEntry } from '../types';
import { parseCardJson, parseCardRows, type ImportCard } from './cards.ts';
import { parseQuestions } from './quiz.ts';
export { parseImportCards } from './cards.ts';

const JAPANESE_RE = /[ぁ-んァ-ン一-龯]/;
const ENGLISH_RE = /[A-Za-z]/;
const CANONICAL_SEPARATOR = '----------';
const EXPLANATION_PREFIX_RE = /^[\[［【]\s*解説\s*[\]］】]\s*/;

const PARAGRAPH_RE = /^【(?:第\s*\d+\s*)?段落(?:\s*\d+)?】$/;
const SEPARATOR_HELP = '本文、単語・確認問題のJSON、背景知識の順に並べ、間に「----------」（半角ハイフン10個）だけの行を2本入れてください。';

export interface PreparedReadingMaterial {
  transcript: TranscriptEntry[];
  cards: ImportCard[];
  questions: QuizQuestion[];
  shared?: boolean;
  background: string;
  normalizedSource: string;
  suggestedName: string;
  warnings: string[];
  repairs: string[];
}

const stripStructuralMarkdown = (line: string) => line
  .trim()
  .replace(/^#{1,6}\s*/, '')
  .replace(/^[-*+]\s+/, '')
  .replace(/\*\*/g, '')
  .replace(/__/g, '')
  .replace(/^`+|`+$/g, '')
  .trim();

const isSeparatorLine = (line: string) => /^\s*[-‐‑‒–—−ー－]{8,}\s*$/.test(line);

export const normalizeReadingMaterialSource = (rawValue: string) => {
  const repairs: string[] = [];
  let value = rawValue
    .replace(/^\uFEFF/, '')
    .replace(/[\u200B-\u200D\u2060]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n?/g, '\n');

  const originalLines = value.split('\n');
  const withoutFences = originalLines.filter((line) => !/^\s*```(?:markdown|text|json)?\s*$/i.test(line));
  if (withoutFences.length !== originalLines.length) {
    repairs.push('Markdownのコードフェンスを自動で除去しました。');
  }

  let normalizedSeparator = false;
  value = withoutFences.map((line) => {
    if (!isSeparatorLine(line)) return line.replace(/[ \t]+$/g, '');
    if (line.trim() !== CANONICAL_SEPARATOR) normalizedSeparator = true;
    return CANONICAL_SEPARATOR;
  }).join('\n').trim();

  if (normalizedSeparator) {
    repairs.push('区切り線の記号・長さを「----------」へ自動修正しました。');
  }

  return { value, repairs };
};

const splitMaterialSections = (source: string, warnings: string[]) => {
  const lines = source.split('\n');
  const separators = lines
    .map((line, index) => line.trim() === CANONICAL_SEPARATOR ? index : -1)
    .filter((index) => index >= 0);

  const malformedLine = lines.findIndex(line =>
    line !== CANONICAL_SEPARATOR && (/^[-‐‑‒–—−ー－─=_＊* ]{3,}$/.test(line.trim()) || /-{8,}/.test(line)));
  if (malformedLine !== -1) {
    throw new Error(`${malformedLine + 1}行目の区切り線を確認してください。${SEPARATOR_HELP}`);
  }
  const first = separators[0];
  const second = separators[1];
  if (first === undefined) {
    if (!/^\[\s*\{/.test(source) && /["“](front|back|word|meaning|cards|questions|correctAnswerIndex)["”]\s*[:：]|^\s*\[\s*\{/im.test(source)) {
      throw new Error(`区切り線が見つかりません。${SEPARATOR_HELP} 単語だけのデータは「単語カード」欄に貼り付けてください。`);
    }
    return { transcriptText: source, wordText: '', backgroundText: '' };
  }
  if (separators.length > 2) throw new Error(`区切り線が${separators.length}本あります。${SEPARATOR_HELP}`);
  if (second === undefined) {
    const wordText = lines.slice(first + 1).join('\n').trim();
    if (!wordText || !/[\]}]$/.test(wordText)) {
      throw new Error(`区切り線が1本しかありません。${SEPARATOR_HELP}`);
    }
    warnings.push('2本目の区切り線がないため、背景知識は付きません。');
    return { transcriptText: lines.slice(0, first).join('\n'), wordText, backgroundText: '' };
  }
  if (!lines.slice(first + 1, second).join('').trim()) {
    throw new Error(`区切り線の間が空で、単語カードが0枚です。${SEPARATOR_HELP}`);
  }
  return {
    transcriptText: lines.slice(0, first).join('\n'),
    wordText: lines.slice(first + 1, second).join('\n'),
    backgroundText: lines.slice(second + 1).join('\n').trim(),
  };
};

const normalizeTranscriptEntry = (entry: Partial<TranscriptEntry>, index: number): TranscriptEntry | null => {
  if (!entry || typeof entry !== 'object') return null;
  const english = typeof entry.english === 'string' ? entry.english.trim() : '';
  if (!english || !ENGLISH_RE.test(english)) return null;
  return {
    start: Number.isFinite(entry.start) ? Number(entry.start) : index * 10,
    end: Number.isFinite(entry.end) ? Number(entry.end) : index * 10 + 5,
    english,
    paragraph: Number.isInteger(entry.paragraph) && entry.paragraph! > 0 ? entry.paragraph : undefined,
    japanese: typeof entry.japanese === 'string' ? entry.japanese.trim() : '',
    explanation: typeof entry.explanation === 'string' ? entry.explanation.trim() : '',
    words: Array.isArray(entry.words) && entry.words.length > 0
      ? entry.words.map(word => {
          if (typeof word?.word !== 'string' || !Number.isFinite(word.start) || !Number.isFinite(word.end)) {
            throw new Error(`${index + 1}文目の単語タイムスタンプを確認してください。`);
          }
          return { word: word.word, start: word.start, end: word.end };
        })
      : english.split(/\s+/).filter(Boolean).map((word) => ({ word, start: 0, end: 0 })),
  };
};

export const parseReadingTranscript = (rawText: string, warnings: string[] = []): TranscriptEntry[] => {
  const text = rawText.trim();
  if (!text) return [];

  if (/^\[\s*(?:\{|\]|$)/.test(text) || text.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('本文のJSONが途中で切れているか、形式が違います。AIの回答を先頭から最後までコピーしてください。');
    }
    return parseTranscriptArray(parsed);
  }

  const lines = text.split('\n').map(stripStructuralMarkdown).filter(Boolean);
  const contentLines: string[] = [];
  const profileLines: string[] = [];
  let readingProfile = false;
  let contentStarted = false;

  for (const line of lines) {
    if (PARAGRAPH_RE.test(line)) {
      contentLines.push(line);
      readingProfile = false;
      continue;
    }
    const isProfileHeader = /^【(?:解説担当|解説者プロフィール)[^】]*】/.test(line);
    const isProfileField = /^(?:\d+[.)]\s*)?(?:名前|役割|性格|職業|キャラ(?:クター)?|Name|Role|Trait)\s*[:：]/i.test(line);
    const looksLikeEnglish = ENGLISH_RE.test(line)
      && !JAPANESE_RE.test(line)
      && !EXPLANATION_PREFIX_RE.test(line)
      && !isProfileField;

    if (!contentStarted && (isProfileHeader || isProfileField)) {
      readingProfile = true;
      profileLines.push(line);
      continue;
    }
    if (readingProfile && !looksLikeEnglish) {
      profileLines.push(line);
      continue;
    }
    if (looksLikeEnglish) contentStarted = true;
    readingProfile = false;
    contentLines.push(line);
  }

  const entries: TranscriptEntry[] = [];
  let paragraph = 1;
  let beginParagraph = false;
  for (const line of contentLines) {
    if (PARAGRAPH_RE.test(line)) {
      beginParagraph = entries.length > 0;
      continue;
    }
    if (EXPLANATION_PREFIX_RE.test(line)) {
      if (entries.length === 0) {
        warnings.push('先頭の解説行は対応する英文がないため読み飛ばしました。');
        continue;
      }
      const explanation = line.replace(EXPLANATION_PREFIX_RE, '').trim();
      const current = entries[entries.length - 1];
      current.explanation = current.explanation ? `${current.explanation}\n${explanation}` : explanation;
      continue;
    }

    const hasJapanese = JAPANESE_RE.test(line);
    if (!hasJapanese && ENGLISH_RE.test(line)) {
      if (beginParagraph) paragraph++;
      beginParagraph = false;
      const entry = normalizeTranscriptEntry({ english: line, paragraph }, entries.length);
      if (entry) entries.push(entry);
      continue;
    }

    if (hasJapanese && entries.length > 0) {
      const current = entries[entries.length - 1];
      if (!current.japanese || /^[(［\[]?(?:その日本語訳|英文の第[0-9一二三四五六七八九十]+文)[)］\]]?$/.test(current.japanese)) {
        current.japanese = line;
      } else {
        current.explanation = current.explanation ? `${current.explanation}\n${line}` : line;
      }
    }
  }

  if (profileLines.length > 0 && entries.length > 0) {
    const existing = entries[0].explanation || '';
    entries[0].explanation = `__PERSONA_PROFILE__${profileLines.join('\n')}\n__END_PERSONA__${existing}`;
  }

  return entries;
};

export const parseTranscriptArray = (source: unknown): TranscriptEntry[] => {
  if (!Array.isArray(source) || !source.length) {
    throw new Error('本文は英文（english）を含む配列にしてください。作成済みの教材は回答全体を貼り付けてください。');
  }
  return source.map((row, index) => {
    if (!row?.english && (row?.front || row?.word || row?.question)) {
      throw new Error('本文がありません。単語だけの場合は「単語カード」欄に、確認問題だけの場合は読解画面の「確認問題を作る」に貼り付けてください。');
    }
    const entry = normalizeTranscriptEntry(row, index);
    if (!entry) throw new Error(`本文の${index + 1}文目に英語の文章（english）がありません。`);
    return entry;
  });
};

const deriveName = (english: string) => {
  const compact = english.replace(/\s+/g, ' ').trim();
  if (compact.length <= 56) return compact;
  const sliced = compact.slice(0, 56);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace >= 34 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
};

export const prepareReadingMaterialImport = (rawValue: string): PreparedReadingMaterial => {
  const warnings: string[] = [];
  const normalized = normalizeReadingMaterialSource(rawValue);
  if (!normalized.value) {
    throw new Error('教材データが空です。本文は保存していません。');
  }

  const source = normalized.value;
  if (/あなたはREADON用の英語長文教材を作る|【出力前の内部検査】|【最重要：単語JSONのルール】/.test(source)) {
    throw new Error('作成用の指示文が貼られています。外部AIにこの指示文を送信し、AIから返ってきた回答を丸ごと貼り付けてください。');
  }
  if (source.startsWith('{')) {
    let data;
    try { data = JSON.parse(source); } catch {
      throw new Error('教材ファイルのJSONが途中で切れているか、形式が違います。ファイルか回答の全体を確認してください。');
    }
    if (data.format !== 'readon-material') {
      throw new Error(`英文を含む教材全体を貼り付けてください。${SEPARATOR_HELP} 単語だけの場合は「単語カード」欄を使えます。`);
    }
    if (data.version !== 1) throw new Error('この共有教材のバージョンには対応していません。');
    const transcript = parseTranscriptArray(data.transcript);
    const cards = Array.isArray(data.cards) && data.cards.length === 0 ? [] : parseCardRows(data.cards, warnings);
    const questions = Array.isArray(data.questions) && data.questions.length === 0 ? [] : parseQuestions(data.questions);
    if (!cards.length) warnings.push('この共有教材には単語カードがありません。');
    if (!questions.length) warnings.push('この共有教材には確認問題がありません。');
    return {
      transcript, cards, questions, shared: true, normalizedSource: source, warnings, repairs: normalized.repairs,
      suggestedName: typeof data.name === 'string' && data.name.trim() || deriveName(transcript[0].english),
      background: transcript[0].explanation?.match(/__BACKGROUND_INFO__([\s\S]*?)__END_BACKGROUND__/)?.[1] ?? '',
    };
  }

  const sections = splitMaterialSections(source, warnings);
  if (/(?:^|\n)\s*(?:\[?\s*\{|"?(?:front|back|cards|questions)"?\s*:)/.test(sections.transcriptText)
      && !sections.transcriptText.trim().startsWith('[')) {
    throw new Error(`本文に単語や問題のデータが混ざっています。${SEPARATOR_HELP}`);
  }
  const transcript = parseReadingTranscript(sections.transcriptText, warnings);
  if (transcript.length === 0) {
    throw new Error('英文を1文も認識できませんでした。英文を1行に1文ずつ、訳や解説と分けて貼り付けてください。');
  }
  const missingJapanese = transcript.filter(entry => !entry.japanese?.trim()).length;
  const missingExplanation = transcript.filter(entry => !entry.explanation?.replace(/__PERSONA_PROFILE__[\s\S]*?__END_PERSONA__/, '').trim()).length;
  if (missingJapanese > 0) warnings.push(`日本語訳がない英文が${missingJapanese}文あります。`);
  if (missingExplanation > 0) warnings.push(`解説がない英文が${missingExplanation}文あります。`);

  let cards: ImportCard[] = [];
  let questions: QuizQuestion[] = [];
  if (sections.wordText) {
    const block = parseCardJson(sections.wordText.trim(), normalized.repairs) as Record<string, unknown>;
    if (Array.isArray(block)) {
      cards = parseCardRows(block, warnings);
    } else {
      cards = parseCardRows(block?.cards ?? block?.words, warnings);
      if ('questions' in block) questions = parseQuestions(block.questions);
      else if ('quiz' in block) questions = parseQuestions(block.quiz);
      else if (Object.keys(block).some(key => /question|quiz/i.test(key))) {
        throw new Error('確認問題の項目名を questions に直してください。');
      }
    }
    if (!questions.length) warnings.push('確認問題はありません。後から読解画面で追加できます。');
  } else {
    warnings.unshift(`区切り線がなく、単語カードは0枚です。${SEPARATOR_HELP}`);
  }
  if (/"(?:front|cards|choices|correctAnswerIndex)"\s*:/.test(sections.backgroundText)) {
    throw new Error(`背景知識に単語や問題のJSONが混ざっています。${SEPARATOR_HELP}`);
  }
  if (sections.backgroundText) {
    const existing = transcript[0].explanation || '';
    transcript[0].explanation = `${existing}__BACKGROUND_INFO__${sections.backgroundText}__END_BACKGROUND__`;
  } else {
    if (cards.length) warnings.push('背景知識はありません。');
  }

  return {
    transcript,
    cards,
    questions,
    background: sections.backgroundText,
    normalizedSource: normalized.value,
    suggestedName: deriveName(transcript[0].english),
    warnings,
    repairs: normalized.repairs,
  };
};
