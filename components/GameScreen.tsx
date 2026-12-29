import React, { useEffect, useMemo, useState } from 'react';
import type { Card } from '../types';
import type { Theme } from '../App';

interface GameScreenProps {
  cards: Card[];
  deckName: string;
  onBack: () => void;
  T: Theme;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const GameScreen: React.FC<GameScreenProps> = ({ cards, deckName, onBack, T }) => {
  const deck = useMemo(() => cards.filter(card => card.front.trim() && card.back.trim()), [cards]);
  const meanings = useMemo(() => [...new Set(deck.map(card => card.back.trim()))], [deck]);
  const [round, setRound] = useState(deck);
  const [answers, setAnswers] = useState<string[]>([]);
  const [selection, setSelection] = useState<string | null>(null);
  const current = round[answers.length];
  const correct = current?.back.trim();

  // Always draw distractors from the full deck, even for a one-word retry.
  const choices = useMemo(() => current ? shuffle([
    correct, ...shuffle(meanings.filter(value => value !== correct)).slice(0, 3),
  ]) : [], [current, correct, meanings]);
  const mistakes = round.filter((card, i) => i < answers.length && answers[i] !== card.back.trim());
  const score = answers.length - mistakes.length;

  useEffect(() => {
    if (selection === null) return;
    const timer = window.setTimeout(() => {
      setAnswers(previous => [...previous, selection]);
      setSelection(null);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [selection]);

  const start = (items: Card[]) => {
    setRound(items);
    setAnswers([]);
    setSelection(null);
  };

  if (meanings.length < 4) {
    return (
      <div className={`flex flex-col min-h-[100dvh] items-center justify-center p-4 ${T.bg}`}>
        <h1 className={`${T.textPrimary} text-2xl font-bold mb-4`}>4択ゲーム</h1>
        <p className={`${T.textSecondary} text-center mb-6`}>4種類の意味が必要です。現在は{meanings.length}種類です。</p>
        <button onClick={onBack} className={`px-5 py-3 ${T.button} rounded-xl`}>戻る</button>
      </div>
    );
  }

  if (!current) {
    return (
      <main className="readon-game-result min-h-[100dvh] flex flex-col justify-center items-center p-4">
        <section className="w-full max-w-lg p-6 text-center rounded-3xl border border-purple-300/30 bg-indigo-950/85 text-white shadow-xl">
          <img src="/memora-world/play-v1.webp" className="w-24 h-24 mx-auto mb-3 rounded-2xl" alt="" />
          <p className="text-indigo-200 font-bold text-sm break-words">{deckName}</p>
          <h1 className="font-bold text-2xl mt-2">4択ゲームの結果</h1>
          <p className="mt-2 text-2xl font-bold text-amber-200" role="status">{round.length}問中 {score}問正解</p>
          {mistakes.length ? (
            <>
              <h2 className="mt-5 text-left font-bold">間違えた単語</h2>
              <dl className="divide-y divide-indigo-300/20 mb-4">
                {mistakes.map(card => (
                  <div key={card.id} className="grid grid-cols-2 text-left py-3 gap-3 break-words">
                    <dt className="font-bold text-sky-200">{card.front}</dt><dd>{card.back}</dd>
                  </div>
                ))}
              </dl>
              <button onClick={() => start(mistakes)} className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 font-bold">
                間違えた{mistakes.length}語だけ再挑戦
              </button>
            </>
          ) : <p className="my-4 font-bold">全問正解！</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={onBack} className="flex-1 bg-white/10 py-3 rounded-xl">戻る</button>
            <button onClick={() => start(deck)} className="flex-1 bg-white/15 py-3 rounded-xl font-bold">全問でもう一度</button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className={`readon-game flex flex-col min-h-[100dvh] ${T.containerBg}`}>
      <header className={`flex-shrink-0 flex items-center justify-between p-3 ${T.bg} shadow-md z-10`}>
        <button onClick={onBack} className={`px-3 py-2 min-h-11 rounded-lg ${T.button}`}>← 戻る</button>
        <div className={`font-mono ${T.textSecondary}`}>{answers.length + 1} / {round.length}</div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <img src="/memora-world/play-v1.webp" alt="" className="w-9 h-9 sm:w-11 sm:h-11 object-contain rounded-lg" />
          <div className={`font-bold ${T.textPrimary}`}>Score: {score + Number(selection === correct)}</div>
        </div>
      </header>
      <main className="flex-grow flex flex-col items-center justify-center p-4 md:p-8">
        <div className="w-full max-w-2xl text-center">
          <div className="bg-sky-600 text-white px-4 py-6 sm:p-10 rounded-xl shadow-2xl">
            <div className="flex items-center justify-center gap-2 sm:gap-4">
              <span aria-hidden="true" className="text-xl sm:text-3xl bg-black/20 rounded-full min-w-9 h-9 sm:min-w-12 sm:h-12 px-1 flex items-center justify-center font-bold">
                {answers.length + 1}
              </span>
              <h2 className="min-w-0 text-[clamp(1.5rem,8vw,2.25rem)] sm:text-5xl font-bold break-words">
                <span aria-hidden="true">🌽 </span>{current.front}
              </h2>
            </div>
            {current.pronunciation && <p className="mt-2 text-lg break-words">{current.pronunciation}</p>}
          </div>
          <p className={`min-h-12 py-3 ${T.textPrimary} font-semibold break-words`} role="status">
            {selection === null ? '意味を選んでください' : selection === correct ? '正解！' : `正解は「${correct}」です`}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {choices.map(choice => {
              const color = selection !== null && choice === correct ? 'bg-emerald-700 text-white'
                : choice === selection ? 'bg-rose-700 text-white' : T.button;
              return (
                <button key={choice} onClick={() => setSelection(choice)} disabled={selection !== null}
                  className={`p-4 sm:p-6 rounded-xl text-lg font-semibold break-words transition-colors ${color}`}>
                  {choice}
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};

export default GameScreen;
