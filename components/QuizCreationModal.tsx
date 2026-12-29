
import React, { useState, useCallback } from 'react';
import { Theme } from '../App';
import type { TranscriptEntry } from '../types';
import { parseQuizContent } from '../lib/quiz';
import { copyInstructions, EXTERNAL_AI_OPTIONS } from '../lib/externalAi';
export { parseQuizContent } from '../lib/quiz';

interface QuizCreationModalProps {
    T: Theme;
    transcript: TranscriptEntry[];
    personaProfile: string | null;
    onClose: () => void;
    onSave: (file: File) => Promise<void>;
    isAdding?: boolean;
}

type QuizType = 'grammar' | 'content';

const QuizCreationModal: React.FC<QuizCreationModalProps> = ({ T, transcript, personaProfile, onClose, onSave, isAdding = false }) => {
    const [quizContent, setQuizContent] = useState('');
    const [isCopied, setIsCopied] = useState(false);
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [quizType, setQuizType] = useState<QuizType>('content');
    const [manualPrompt, setManualPrompt] = useState('');
    const preview = React.useMemo(() => {
        if (!quizContent.trim()) return { error: '', questions: [] };
        try { return { error: '', questions: parseQuizContent(quizContent) }; }
        catch (e) {
            return { error: e instanceof Error ? e.message : '問題の形式を確認してください。', questions: [] };
        }
    }, [quizContent]);

    const generateQuizPrompt = useCallback(() => {
        const fullTranscriptText = transcript.map((t, i) =>
            i && t.paragraph !== transcript[i - 1].paragraph ? `\n${t.english}` : t.english
        ).join('\n');
        const personaText = personaProfile || 'プロの英語講師として、フレンドリーかつ丁寧に';

        const grammarInstructions = `
1. **クイズの内容 (Grammar Focus)**:
   - 【原文】の中から、学習者が間違いやすい、あるいは重要な文法事項、語法、イディオムを題材にした4択問題を5問作成してください。
   - 問題は、空欄補充、同意表現の選択、文法的に正しいものの選択など、形式は問いません。`;

        const contentInstructions = `
1. **クイズの内容 (Content Understanding Focus)**:
   - 【原文】の「内容理解」を問う4択問題を5問作成してください。文法ではなく、話の流れや意味が分かっているかをテストします。
   - 以下のタイプの問題をバランスよく含めてください：
     - **大意把握 (Main Idea)**: 文章全体のテーマや筆者の主張を問う問題。
     - **詳細読解 (Detail)**: 本文に書かれている具体的な事実や情報を問う問題（False/Trueなど）。
     - **推論 (Inference)**: 文脈から読み取れる筆者の意図、感情、または暗示されている内容を問う問題。
     - **言い換え (Paraphrasing)**: 本文中のフレーズや単語が、文脈の中でどのような意味（同義語）で使われているかを問う問題。`;

        return `命令書
あなたは、プロの英語講師であり、個性的で魅力的なキャラクターになりきって解説を行うエンターテイナーでもあります。これから、以下の【原文】と【絶対的制約条件】に従って、英語の4択クイズを作成してください。

【原文】
--- ここから ---
${fullTranscriptText}
--- ここまで ---

【絶対的制約条件】
${quizType === 'grammar' ? grammarInstructions : contentInstructions}

2. **解説のペルソナ**:
   - 解説は、以下のペルソナに完璧になりきって記述してください。
   - ペルソナ設定: ${personaText}
   - **正解時の解説 (\`explanationCorrect\`)**: 学習者を褒め称え、自信をつけさせるようなポジティブなトーンで、正解の根拠を解説してください。さらに知識が深まるような豆知識を加えるなど、知的好奇心を刺激する内容にしてください。
   - **不正解時の解説 (\`explanationIncorrect\`)**: 学習者の気持ちに寄り添い、励ますような優しいトーンで、なぜその選択肢が間違いなのか、そしてどの選択肢が正解なのかを丁寧に解説してください。決して見下したり、馬鹿にしたりするような態度は取らないでください。
   - どちらの解説も、ペルソナらしいユニークで解像度の高い口調を大げさに盛り込んでください。
   - **重要: 解説文や問題文の中に、強調のためのアスタリスク（**）やMarkdown記法は絶対に使用しないでください。強調したい場合は「」や【】などの記号を使用してください。

3. **出力形式**:
   - 回答には以下の形式のJSON配列だけを出力してください。各問題には異なる選択肢を4つ用意し、本文から正解を1つに絞れるようにしてください。
   - 全体を単一のJSON配列 \`[]\` としてください。
   - 配列の各要素は、以下のキーを持つオブジェクト \`{}\` としてください。
     - \`question\`: 問題文 (string) ※英語で記述
     - \`choices\`: 4つの選択肢を格納した配列 (string[]) ※英語で記述
     - \`correctAnswerIndex\`: 正解の選択肢のインデックス (number, 0から3)
     - \`explanationCorrect\`: 正解した場合のペルソナによる解説文 (string) ※日本語で記述
     - \`explanationIncorrect\`: 間違えた場合のペルソナによる解説文 (string) ※日本語で記述

4. **コードブロックのJSON出力例**:
   \`\`\`json
   [
     {
       "question": "According to the text, why did the protagonist decide to leave?",
       "choices": [
         "Because it was raining",
         "To pursue a new career",
         "He was fired",
         "The text does not say"
       ],
       "correctAnswerIndex": 1,
       "explanationCorrect": "その通り！よく読んでるね！本文の第2段落に'seeking new horizons'ってあるでしょ？これが「新しいキャリアを追い求める」ってことなのさ。あんたの読解力、伊達じゃないね！",
       "explanationIncorrect": "あちゃー、ちょっと引っかかっちゃったかな？雨が降ってた描写はあるけど、それが帰る理由とは書いてないんだよね。文脈をもう一度確認してみて！正解は「新しいキャリアのため」だよ。"
     }
   ]
   \`\`\`

以上の全ての条件を完璧に満たした、最高品質のクイズを生成してください。`;
    }, [transcript, personaProfile, quizType]);
    
    const handleCopy = async () => {
        setIsCopied(false);
        setManualPrompt('');
        const text = generateQuizPrompt();
        if (!await copyInstructions(text)) {
            setManualPrompt(text);
            return;
        }
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
    };

    const handleSaveClick = async () => {
        setError('');
        if (!preview.questions.length || isSaving) return;
        try {
            const normalizedQuizContent = JSON.stringify(preview.questions, null, 2);
            const file = new File([normalizedQuizContent], 'quiz.json', { type: 'application/json' });
            setIsSaving(true);
            await onSave(file);
        } catch (e) {
            setError(e instanceof Error ? e.message : '確認問題を保存できませんでした。');
            setIsSaving(false);
        }
    };

    return (
        <div role="dialog" aria-modal="true" aria-labelledby="add-quiz-heading" className="readon-add-quiz fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-3" onClick={onClose}>
            <div className={`${T.containerBg} p-4 sm:p-6 rounded-xl shadow-xl max-w-2xl max-h-[92dvh] overflow-y-auto w-full border ${T.border} animate-fade-in`} onClick={(e) => e.stopPropagation()}>
                <h3 id="add-quiz-heading" className={`text-xl font-bold ${T.textPrimary} mb-4`}>{isAdding ? '確認問題を追加' : '確認問題を作る'}</h3>
                
                <div className="space-y-4">
                    {/* Quiz Type Selection Tabs */}
                    <div className="flex gap-2 border-b border-white/10 pb-4">
                        <button
                            aria-pressed={quizType === 'grammar'} onClick={() => { setQuizType('grammar'); setManualPrompt(''); setIsCopied(false); }}
                            className={`flex-1 py-2 text-sm font-bold rounded-md transition-colors ${
                                quizType === 'grammar' 
                                    ? `${T.accentBg} text-white shadow-md` 
                                    : `${T.button} ${T.textSecondary} hover:bg-white/10`
                            }`}
                        >
                            文法・語法
                        </button>
                        <button
                            aria-pressed={quizType === 'content'} onClick={() => { setQuizType('content'); setManualPrompt(''); setIsCopied(false); }}
                            className={`flex-1 py-2 text-sm font-bold rounded-md transition-colors ${
                                quizType === 'content' 
                                    ? `${T.accentBg} text-white shadow-md` 
                                    : `${T.button} ${T.textSecondary} hover:bg-white/10`
                            }`}
                        >
                            内容理解・読解
                        </button>
                    </div>

                    <div className="text-base">
                        <p className="mb-2">① 本文入りの指示をコピーします。</p>
                        <button onClick={handleCopy} className={`w-full px-3 py-2 ${T.button} rounded-lg font-semibold`}>
                            {isCopied ? 'コピーしました' : '確認問題の指示をコピー'}
                        </button>
                        {manualPrompt && <div className="readon-manual-copy">
                            <p role="alert">下の指示文を全選択してコピーしてください。</p>
                            <textarea aria-label="確認問題の指示文" readOnly value={manualPrompt} onFocus={e => e.target.select()}/>
                        </div>}
                    </div>
                    <div>
                        <p>② 外部AIに指示を貼り付けて送信します。</p>
                        <div className="flex flex-wrap gap-2 mt-2">
                            {EXTERNAL_AI_OPTIONS.map(option =>
                                <a key={option.id} href={option.url} target="_blank" rel="noopener noreferrer"
                                    className={`flex-1 text-center px-2 py-3 text-sm font-bold rounded-lg ${T.button}`}>{option.label} ↗</a>
                            )}
                        </div>
                    </div>
                    <div>
                        <label htmlFor="quiz-paste" className="block mb-2">③ 回答の配列を [ から ] まで貼り付けます。</label>
                        <textarea id="quiz-paste" value={quizContent}
                            onChange={e => { setQuizContent(e.target.value); setError(''); }}
                            placeholder="確認問題のJSONを貼り付け" rows={4}
                            className={`w-full p-3 text-base ${T.button} ${T.textSecondary} rounded-lg border ${T.border}`}
                        />
                        {preview.questions.length > 0 && <p role="status" className="text-emerald-200">{preview.questions.length}問を取り込めます。</p>}
                        {(preview.error || error) && <p role="alert" className="text-rose-200 text-base">{preview.error || error}</p>}
                    </div>
                </div>
                <div className="mt-4 flex gap-3 justify-end">
                    <button onClick={onClose} className={`px-3 py-2 ${T.button} rounded-lg font-semibold`}>キャンセル</button>
                    <button onClick={handleSaveClick} disabled={isSaving || !preview.questions.length}
                        className={`px-4 py-2 ${T.accentBg} rounded-lg font-bold text-white disabled:opacity-50`}>
                        {isSaving ? '保存中…' : (isAdding ? '追加して保存' : '保存して解く')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default QuizCreationModal;
