import type { QuizQuestion, StoredMaterialWithFiles, TranscriptEntry, Word } from '../types';
import { parseImportCards, type ImportCard } from './cards.ts';
import { parseQuizContent } from './quiz.ts';
import { prepareReadingMaterialImport, normalizeReadingMaterialSource, parseTranscriptArray } from './readingMaterialImport.ts';

export interface MaterialPlan {
  suggestedName: string;
  transcript: TranscriptEntry[];
  cards: ImportCard[];
  questions: QuizQuestion[];
  warnings: string[];
  repairs: string[];
  shared?: boolean;
  other?: { label: string; content: object };
}

export interface NewMaterial {
  name: string;
  mediaFile?: File;
  thumbnail?: string;
  plan: MaterialPlan;
  sampleKey?: string;
}

// Keep the existing special layouts separate from the reading format. Never
// extract a partial JSON object from the middle of a reading or a prompt.
const otherMode = (raw: string) => {
  const { value } = normalizeReadingMaterialSource(raw);
  if (!/^(?:snsすれっどめーかー\s*)?\{/i.test(value)) return;
  let data;
  try { data = JSON.parse(value.replace(/^snsすれっどめーかー\s*/i, '')); } catch { return; }
  if (Array.isArray(data.posts) && data.posts.length) {
    return { label: '掲示板', content: data, title: data.title };
  }
  if (data.mode === 'amazon' && data.product && Array.isArray(data.reviews)) {
    return { label: '商品レビュー', content: data, title: data.product.title };
  }
  if (data.mode === 'legend' && Array.isArray(data.content) && data.content.length) {
    return { label: '伝説', content: data, title: data.title };
  }
  if (data.mode === 'x_thread' && data.main_post && Array.isArray(data.replies)) {
    return { label: 'SNS', content: data, title: data.main_post.jp_content?.slice(0, 20) };
  }
};

// Preview and persistence share the same plan. No write takes place while
// reading or validating the pasted content, including optional word files.
export const prepareMaterial = (raw: string, wordSource = ''): MaterialPlan => {
  const plan: MaterialPlan = { suggestedName: '', transcript: [], cards: [], questions: [], warnings: [], repairs: [] };
  if (raw) {
    const other = otherMode(raw);
    if (other) {
      plan.other = other;
      plan.suggestedName = typeof other.title === 'string' && other.title.trim() || other.label;
    } else {
      Object.assign(plan, prepareReadingMaterialImport(raw));
    }
  }
  if (wordSource) {
    if (plan.cards.length || plan.shared || plan.other) {
      throw new Error('教材のデータと単語カード欄の両方に入力があります。使わない方を消してください。');
    }
    plan.cards = parseImportCards(wordSource, plan.warnings, plan.repairs);
    plan.warnings = plan.warnings.filter(message => !message.startsWith('区切り線がなく'));
    if (!plan.suggestedName) plan.suggestedName = `${plan.cards[0].front} ほかの単語帳`;
  }
  return plan;
};

// The optional timing slot must not bypass the warning for a text-only paste.
export const timedSentences = (value: unknown): TranscriptEntry[] => {
  if (!Array.isArray(value) || !value.length) {
    throw new Error('タイムスタンプには english、start、end を持つ文の配列が必要です。単語ごとの時間は本文を保存した後に「＋音源」から追加してください。');
  }
  value.forEach((entry, index) => {
    if (!Number.isFinite(entry?.start) || !Number.isFinite(entry?.end) || entry.start < 0 || entry.end <= entry.start) {
      throw new Error(`タイムスタンプの${index + 1}文目を確認してください。開始秒（start）は0以上、終了秒（end）は開始秒より後にしてください。`);
    }
  });
  return parseTranscriptArray(value);
};

export const prepareTimedMaterial = (raw: string, wordSource = ''): MaterialPlan => {
  const { value, repairs } = normalizeReadingMaterialSource(raw);
  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    throw new Error('タイムスタンプのJSONが読めません。英文だけの場合は一番上の「教材データ」に貼り付けてください。');
  }
  const transcript = timedSentences(data);
  const warnings: string[] = [];
  const cards = wordSource ? parseImportCards(wordSource, warnings, repairs) : [];
  return {
    suggestedName: transcript[0].english.slice(0, 56),
    transcript, cards, questions: [], warnings, repairs,
  };
};

export const materialSummary = (plan: MaterialPlan) => plan.other ? plan.other.label :
  `本文${plan.transcript.length}文・単語${plan.cards.length}枚・確認問題${plan.questions.length}問`;

export const jsonFile = (content: unknown, name: string) =>
  new File([JSON.stringify(content)], name, { type: 'application/json' });

const timingKey = (text: string) => text.normalize('NFKC').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

// Both the file picker and the paste field under ＋音源 use this path. Never
// replace an existing passage with unrelated input or a partially aligned file.
export const attachTimings = async (raw: string, original?: File | null) => {
  if (!original) {
    const other = otherMode(raw);
    if (other) return jsonFile(other.content, 'other.json');
  }
  let data;
  try {
    data = JSON.parse(normalizeReadingMaterialSource(raw).value);
  } catch {
    throw new Error('タイムスタンプのJSONを読み取れません。新しい英文は「教材を追加」から取り込んでください。');
  }
  const current = original && parseTranscriptArray(JSON.parse(await original.text()));
  const mismatch = 'タイムスタンプの英文が教材と一致しません。本文の順番と抜けを確認してください。新しい英文には「教材を追加」を使えます。';
  if (Array.isArray(data)) {
    const entries = timedSentences(data);
    if (!current) return jsonFile(entries, 'timestamp.json');
    if (current.length !== entries.length) throw new Error(mismatch);
    const merged = entries.map((entry, index) => {
      const saved = current[index];
      if (timingKey(saved.english) !== timingKey(entry.english)) throw new Error(mismatch);
      return { ...entry, english: saved.english, paragraph: saved.paragraph ?? entry.paragraph,
        japanese: saved.japanese || entry.japanese, explanation: saved.explanation || entry.explanation };
    });
    return jsonFile(merged, 'timestamp.json');
  }
  if (!Array.isArray(data?.timestamps) || !data.timestamps.length) {
    throw new Error('文ごとの配列、または単語ごとの時間を入れた timestamps が必要です。');
  }
  if (!current) throw new Error('単語ごとの時間を適用するには、先に本文を取り込んでください。');
  const times: Word[] = data.timestamps.map((item: Word, index: number) => {
    if (typeof item?.word !== 'string' || !item.word.trim() || !Number.isFinite(item.start)
        || !Number.isFinite(item.end) || item.start < 0 || item.end <= item.start
        || (index > 0 && item.start < data.timestamps[index - 1].start)) {
      throw new Error(`${index + 1}番目の単語（word）と開始・終了秒（start、end）を確認してください。`);
    }
    return { word: item.word, start: item.start, end: item.end };
  });
  let cursor = 0;
  const merged = current.map(entry => {
    const target = timingKey(entry.english);
    const words: Word[] = [];
    let seen = '';
    while (cursor < times.length && (seen !== target || !timingKey(times[cursor].word))) {
      const word = times[cursor++];
      seen += timingKey(word.word);
      if (!target.startsWith(seen)) throw new Error(mismatch);
      words.push(word);
    }
    if (seen !== target || !words.length) throw new Error(mismatch);
    return { ...entry, words, start: words[0].start, end: words.at(-1)!.end };
  });
  if (cursor !== times.length) throw new Error(mismatch);
  return jsonFile(merged, 'timestamp.json');
};

// Use an allowlist instead of copying a storage record. Do not include IDs,
// notes, ratings, bookmarks, annotations, media or personal prompt settings.
export const teachingMaterial = async (material: StoredMaterialWithFiles) => {
  if (!material.textFile) throw new Error('英文が入った教材を選んでください。');
  const data = JSON.parse(await material.textFile.text());
  if (!Array.isArray(data) || !data.length || !data.every(item => typeof item?.english === 'string')) {
    throw new Error('共有ファイルは長文教材に対応しています。');
  }
  const transcript = data.map(({ english, japanese, explanation, paragraph }) => ({
    english, japanese, explanation, paragraph,
  }));
  const cards = material.wordFile ? parseImportCards(await material.wordFile.text()) : [];
  const questions = material.quizFile ? parseQuizContent(await material.quizFile.text()) : [];
  return { format: 'readon-material', version: 1, name: material.name, transcript, cards, questions };
};

export const downloadTeachingMaterial = async (material: StoredMaterialWithFiles) => {
  const data = await teachingMaterial(material);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(jsonFile(data, 'material.json'));
  link.download = `${material.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)}.readon.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
