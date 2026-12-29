import type { QuizQuestion } from '../types';

export const parseQuestions = (source: unknown): QuizQuestion[] => {
  if (!Array.isArray(source) || !source.length) {
    throw new Error('確認問題が空です。questions に問題の配列を入れてください。');
  }
  return source.map((item, index) => {
    const label = `確認問題の${index + 1}問目`;
    if (!item || typeof item.question !== 'string' || !item.question.trim()) {
      throw new Error(`${label}に問題文（question）がありません。`);
    }
    if (!Array.isArray(item.choices) || item.choices.length !== 4
        || item.choices.some((choice: unknown) => typeof choice !== 'string' || !choice.trim())) {
      throw new Error(`${label}の選択肢（choices）は空欄のない4つの文字列にしてください。`);
    }
    const choices = item.choices.map((choice: string) => choice.trim());
    if (new Set(choices.map((choice: string) => choice.toLowerCase())).size !== 4) {
      throw new Error(`${label}の選択肢が重複しています。異なる4つを指定してください。`);
    }
    if (!Number.isInteger(item.correctAnswerIndex) || item.correctAnswerIndex < 0 || item.correctAnswerIndex > 3) {
      throw new Error(`${label}の正解番号（correctAnswerIndex）は0〜3の整数です。Aは0、Dは3です。`);
    }
    const question: QuizQuestion = { question: item.question.trim(), choices, correctAnswerIndex: item.correctAnswerIndex };
    for (const field of ['explanation', 'explanationCorrect', 'explanationIncorrect'] as const) {
      if (item[field] == null) continue;
      if (typeof item[field] !== 'string') throw new Error(`${label}の解説は文字列にしてください。`);
      question[field] = item[field].trim();
    }
    return question;
  });
};

export const parseQuizContent = (content: string): QuizQuestion[] => {
  const cleaned = content.trim().replace(/^```(?:json|text)?\s*/i, '').replace(/\s*```$/, '');
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('確認問題のJSONを読み取れません。最初の [ から最後の ] までをコピーし、引用符とカンマを確認してください。');
  }
  return parseQuestions(parsed);
};
