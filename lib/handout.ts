import type { Card, QuizQuestion, TranscriptEntry } from '../types';

export type PrintItems = {
  english: boolean;
  japanese: boolean;
  explanation: boolean;
  wordList: boolean;
  quiz: boolean;
  answers: boolean;
};

export const studentItems = (available: PrintItems): PrintItems => ({
  english: available.english, japanese: false, explanation: false,
  wordList: false, quiz: available.quiz, answers: false,
});

export const answersOnly: PrintItems = {
  english: false, japanese: false, explanation: false, wordList: false, quiz: false, answers: true,
};

export const cleanCopy = (text = '') => text
  .replace(/__PERSONA_PROFILE__[\s\S]*?__END_PERSONA__/g, '')
  .replace(/__BACKGROUND_INFO__[\s\S]*?__END_BACKGROUND__/g, '')
  .replace(/\*\*(.*?)\*\*/g, '$1')
  .replace(/\*(.*?)\*/g, '$1')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .trim();

export const formatPdfPronunciation = (value = '') => {
  const normalized = value.replace(/［/g, '[').replace(/］/g, ']');
  return !normalized || normalized.includes('[') || normalized.includes(']') ? normalized : '［' + normalized + '］';
};

export const answerLine = (question: QuizQuestion) =>
  `${String.fromCharCode(65 + question.correctAnswerIndex)}. ${cleanCopy(question.choices[question.correctAnswerIndex])}`;

export const answerExplanation = (question: QuizQuestion) =>
  cleanCopy(question.explanationCorrect || question.explanation || question.explanationIncorrect);

export const handoutText = (
  title: string, transcript: TranscriptEntry[], cards: Card[], questions: QuizQuestion[], options: PrintItems
) => {
  const lines = [title, ''];
  if (options.english || options.japanese || options.explanation) {
    transcript.forEach(entry => {
      if (options.english) lines.push(cleanCopy(entry.english));
      if (options.japanese && entry.japanese) lines.push(cleanCopy(entry.japanese));
      if (options.explanation && entry.explanation) lines.push(cleanCopy(entry.explanation));
      lines.push('');
    });
  }
  if (options.wordList && cards.length) {
    lines.push('【単語リスト】');
    cards.forEach((w, index) => {
      const lemma = w.lemma && w.lemma !== w.front ? `（原形 ${w.lemma}）` : '';
      lines.push(`${index + 1}. ${w.front}${lemma} ${formatPdfPronunciation(w.pronunciation)}　${w.back}`);
    });
    lines.push('');
  }
  if (options.quiz && questions.length) {
    lines.push('【確認問題】');
    questions.forEach((q, index) => {
      lines.push(`Q${index + 1}. ${cleanCopy(q.question)}`);
      q.choices.forEach((choice, i) => lines.push(`   ${String.fromCharCode(65 + i)}. ${cleanCopy(choice)}`));
      lines.push('');
    });
  }
  if (options.answers && questions.length) {
    lines.push('【解答・解説】');
    questions.forEach((q, index) => {
      lines.push(`Q${index + 1}　${answerLine(q)}`, answerExplanation(q), '');
    });
  }
  return lines.join('\n').trim();
};
