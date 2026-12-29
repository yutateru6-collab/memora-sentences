import React, { useState, useEffect } from 'react';
import type { Theme } from '../App';
import type { TranscriptEntry, Card, QuizQuestion } from '../types';
import { createPortal } from 'react-dom';
import { getMaterialById } from '../lib/db';
import { parseStoredCards } from '../lib/cards';
import { paragraphIndices } from '../lib/paragraphs';
import { parseQuizContent } from '../lib/quiz';
import {
  type PrintItems, studentItems, answersOnly, cleanCopy, formatPdfPronunciation,
  answerLine, answerExplanation, handoutText,
} from '../lib/handout';
import './handout.css';

interface PdfExportModalProps {
  T: Theme;
  onClose: () => void;
  materialId: number;
  title: string;
  transcript: TranscriptEntry[];
  hasWordFile: boolean;
  hasQuizFile: boolean;
}

const PrinterIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <polyline points="6 9 6 2 18 2 18 9" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" />
  </svg>
);

const CopyIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const CloseIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const emphasis = (text: string) => text.split(/(\*\*.*?\*\*)/g).map((part, index) =>
  part.startsWith('**') && part.endsWith('**')
    ? <strong key={index}>{cleanCopy(part.slice(2, -2))}</strong>
    : part
);

const PdfExportModal: React.FC<PdfExportModalProps> = ({
  T, onClose, materialId, title, transcript, hasWordFile, hasQuizFile,
}) => {
  const available: PrintItems = {
    english: transcript.length > 0,
    japanese: transcript.some(t => !!t.japanese),
    explanation: transcript.some(t => !!cleanCopy(t.explanation)),
    wordList: hasWordFile, quiz: hasQuizFile, answers: hasQuizFile,
  };
  const [options, setOptions] = useState<PrintItems>(() => hasQuizFile ? studentItems(available) : available);
  const [words, setWords] = useState<Card[]>([]);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [manualCopy, setManualCopy] = useState('');
  const [preview, setPreview] = useState(false);
  const paragraphs = React.useMemo(() => paragraphIndices(transcript), [transcript]);
  const count = transcript.reduce((n, t) => n + t.english.split(/\s+/).filter(Boolean).length, 0);
  const [firstTime, setFirstTime] = useState(String(Math.round(count / 2)));
  const [secondTime, setSecondTime] = useState(String(Math.round(count / 2.5)));
  const [chapter, setChapter] = useState('');
  const closeRef = React.useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [onClose]);

  useEffect(() => {
    let stopped = false;
    (async () => {
      const data = await getMaterialById(materialId);
      const cards = data.wordFile ? parseStoredCards(await data.wordFile.text()) : [];
      const quiz = data.quizFile ? parseQuizContent(await data.quizFile.text()) : [];
      if (stopped) return;
      setWords(cards);
      setQuestions(quiz);
      setReady(true);
    })().catch(e => {
      if (!stopped) setError(e instanceof Error ? e.message : '教材を読み込めませんでした。');
    });
    return () => { stopped = true; };
  }, [materialId]);

  const change = (next: PrintItems) => {
    setOptions(next);
    setCopied(false);
    setManualCopy('');
  };
  const copySelected = async () => {
    const text = handoutText(title, transcript, words, questions, options);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setManualCopy(text);
    }
  };
  const hasContent = options.english || options.japanese || options.wordList || options.explanation || options.quiz;
  const enabled = ready && (hasContent || options.answers);
  const labels: Record<keyof PrintItems, string> = {
    english: '英文', japanese: '日本語訳', explanation: '本文の解説',
    wordList: `単語リスト（${words.length}枚）`,
    quiz: `確認問題（${questions.length}問）`, answers: '解答・解説',
  };
  const presets = [
    { label: '生徒用（英文＋問題）', items: studentItems(available) },
    { label: '解答・解説のみ', items: answersOnly },
    { label: 'すべて（解答は別ページ）', items: available },
  ];

  // A portal keeps a long handout out of the fixed, clipped Reader viewport.
  // Both the preview and the print operation use this one document.
  return createPortal(
    <div className="readon-print-modal" role="dialog" aria-label="印刷・PDF出力設定"
      aria-modal="true" onClick={onClose}>
      <style>{'@media print { @page { size: B5 landscape; margin: 11mm 14mm; } }'}</style>
      <div className={`print-dialog ${T.containerBg} ${T.textPrimary} ${T.border}`}
        data-preview={preview} onClick={e => e.stopPropagation()}>
        <aside className="print-options">
          <div className="print-toolbar">
            <h2 className="font-bold">印刷・PDF出力設定</h2>
            <button className="print-mobile-toggle" onClick={() => setPreview(!preview)}>{preview ? '設定に戻る' : 'プレビュー'}</button>
            <button ref={closeRef} aria-label="閉じる" title="閉じる" onClick={onClose}><CloseIcon /></button>
          </div>
          <div className="print-settings">
            {hasQuizFile && (
              <fieldset>
                <legend>配布する内容</legend>
                {presets.map(({ label, items }) => (
                  <button key={label} type="button" onClick={() => change(items)}
                    aria-pressed={Object.keys(items).every(key => items[key as keyof PrintItems] === options[key as keyof PrintItems])}>
                    {label}
                  </button>
                ))}
                <p>解答を含める場合は、問題の後で改ページします。</p>
              </fieldset>
            )}
            <fieldset>
              <legend>印刷・コピーする項目</legend>
              {(Object.keys(labels) as (keyof PrintItems)[]).filter(key => available[key]).map(key => (
                <label key={key}>
                  <input type="checkbox" checked={options[key]} onChange={e => change({ ...options, [key]: e.target.checked })} />
                  {labels[key]}
                </label>
              ))}
              {options.english && options.japanese && <p>英文と日本語訳を左右に並べます。</p>}
            </fieldset>
            {options.english && (
              <details>
                <summary>教材番号・目標タイム</summary>
                <label>教材番号<input maxLength={12} value={chapter} placeholder="任意" onChange={e => setChapter(e.target.value)} /></label>
                <label>1回目（秒）<input type="number" min={0} value={firstTime} onChange={e => setFirstTime(e.target.value)} /></label>
                <label>2回目（秒）<input type="number" min={0} value={secondTime} onChange={e => setSecondTime(e.target.value)} /></label>
              </details>
            )}
          </div>
          <div className="print-actions">
            {error && <p role="alert">{error}</p>}
            {!hasContent && !options.answers && <p role="alert">出力する項目を選んでください。</p>}
            {enabled && hasQuizFile && <p role="status">
              {options.answers ? (hasContent ? '解答あり・別ページ' : '解答・解説のみ') : '解答なし'}
            </p>}
            <button disabled={!enabled} onClick={() => window.print()}><PrinterIcon />B5横・PDF印刷 / 保存</button>
            <button disabled={!enabled} onClick={copySelected}><CopyIcon />{copied ? 'コピーしました' : '選んだ項目をコピー'}</button>
            {manualCopy && <textarea aria-label="手動でコピー" readOnly onFocus={e => e.target.select()} value={manualCopy} />}
          </div>
        </aside>

        <div className="print-preview">
          <article id="textbook-print-area">
            {hasContent && (
              <header className="handout-heading">
                <div>
                  <small>READON　/　READING {chapter && options.english ? `　${chapter}` : ''}</small>
                  <h1>{title}</h1>
                </div>
                {options.english && (
                  <div className="handout-target">
                    <b>{count} words</b>
                    <span>目標　1回目 {firstTime || '____'} 秒　/　2回目 {secondTime || '____'} 秒</span>
                    <span>記録　1回目 _____ 秒　/　2回目 _____ 秒</span>
                  </div>
                )}
              </header>
            )}
            {options.english && options.japanese && transcript.map((entry, i) => (
              <div className="handout-pair" key={i}>
                <b>{i + 1}</b><p lang="en">{emphasis(entry.english)}</p><p>{emphasis(entry.japanese || '')}</p>
              </div>
            ))}
            {options.english !== options.japanese && paragraphs.map((indices, i) => (
              <div key={i} className="handout-paragraph">
                {paragraphs.length > 1 && <b>{i + 1}</b>}
                <p lang={options.english ? 'en' : 'ja'}>
                  {indices.map((index, n) => <React.Fragment key={index}>
                    {n > 0 && options.english && ' '}
                    {emphasis(options.english ? transcript[index].english : transcript[index].japanese || '')}
                  </React.Fragment>)}
                </p>
              </div>
            ))}
            {options.wordList && words.length > 0 && (
              <section>
                <h2>重要単語 <small>VOCABULARY</small></h2>
                <div className="handout-words">
                  {words.map(word => (
                    <p key={word.id}>
                      <b>{word.front}</b> {word.lemma && word.lemma !== word.front && `（原形 ${word.lemma}）`}
                      {word.pronunciation && <span>{formatPdfPronunciation(word.pronunciation)}</span>}　{word.back}
                    </p>
                  ))}
                </div>
              </section>
            )}
            {options.explanation && (
              <section>
                <h2>読解のポイント <small>NOTES</small></h2>
                {transcript.map((entry, index) => cleanCopy(entry.explanation) && (
                  <div key={index} className="handout-note">
                    <h3>{index + 1}. {cleanCopy(entry.english)}</h3>
                    <p>{cleanCopy(entry.explanation)}</p>
                  </div>
                ))}
              </section>
            )}
            {options.quiz && questions.length > 0 && (
              <section className="handout-questions">
                <h2>確認問題 <small>COMPREHENSION</small></h2>
                {questions.map((question, index) => (
                  <div key={index} className="handout-question">
                    <h3><b>Q{index + 1}</b> {cleanCopy(question.question)}</h3>
                    <ol>
                      {question.choices.map((choice, i) => (
                        <li key={i}><b>{String.fromCharCode(65 + i)}.</b> {cleanCopy(choice)}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </section>
            )}
            {options.answers && questions.length > 0 && (
              <section className={`handout-answers ${hasContent ? 'handout-new-page' : ''}`}>
                <header className="handout-heading">
                  <div><small>READON　/　ANSWER KEY</small><h1>{title}</h1></div>
                  <h2>解答・解説</h2>
                </header>
                {questions.map((question, index) => (
                  <div className="handout-answer" key={index}>
                    <h3><b>Q{index + 1}</b> {answerLine(question)}</h3>
                    <p>{answerExplanation(question)}</p>
                  </div>
                ))}
              </section>
            )}
          </article>
        </div>
      </div>
    </div>, document.body,
  );
};

export default PdfExportModal;
