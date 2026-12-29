import { copyInstructions, EXTERNAL_AI_OPTIONS, type ExternalAiProvider } from '../lib/externalAi';
import React, { useCallback, useMemo, useState } from 'react';
import type { PromptPersonaSelection } from './PromptLibraryScreen';
import {
  buildReadingPrompt,
  readingTargets,
  READING_LEVELS,
  READING_LENGTHS,
  getReaderCompatibleRole,
  KNOWLEDGE_DEPTH_OPTIONS,
  type KnowledgeDepth,
} from '../lib/readingPrompt';
import '../create-home.css';
import '../create-depth.css';
import '../create-ai-picker.css';

interface CreateHomeScreenProps {
  onOpenLibrary: () => void;
  onOpenSample: () => void;
  sampleSaved: boolean;
  sampleDisabled: boolean;
  dueCardCount: number;
  onStartDailyReview: () => void;
  error: string | null;
  onOpenOtherModes: () => void;
  onNavigateToPasteJSON: (personas: PromptPersonaSelection[]) => void;
}

const EXTERNAL_AI_STORAGE_KEY = 'readon-preferred-external-ai';

const roleOptions = [
  'やさしく導く先生',
  'ギャル',
  '大学生',
  '高校教師',
  '司書',
  '主婦',
  '経営者',
  'おじいちゃん',
  'ゲーム実況者',
  'ミステリー小説の探偵',
  '異世界から来た騎士',
];

const traitOptions = [
  'やさしくて、まなびを楽しませてくれる！',
  'とにかく褒めてくれる',
  'ものすごく真面目',
  '完全なるポジティブ',
  '徹底的に論理的',
  '異常なまでに好奇心旺盛',
  'お節介すぎるほど世話好き',
  'ひねくれすぎな皮肉屋',
  '口がものすごく悪い',
  '過剰に詩的',
  '無理やりすぎる例え話が好き',
  '空気も凍るダジャレを挟む',
];

const knowledgeDepthShortLabels: Record<KnowledgeDepth, string> = {
  beginner: '初心者',
  familiar: 'ある程度',
  advanced: '詳しい',
  expert: '専門家級',
};

const roleShortLabels: Record<string, string> = {
  'やさしく導く先生': 'やさしい先生',
  'ミステリー小説の探偵': '名探偵',
  '異世界から来た騎士': '異世界の騎士',
};

const traitShortLabels: Record<string, string> = {
  'やさしくて、まなびを楽しませてくれる！': '親切で楽しい',
  'とにかく褒めてくれる': '褒め上手',
  'ものすごく真面目': '超真面目',
  '徹底的に論理的': '論理的',
  '完全なるポジティブ': '前向き',
  '異常なまでに好奇心旺盛': '好奇心旺盛',
  'お節介すぎるほど世話好き': '世話好き',
  'ひねくれすぎな皮肉屋': '皮肉屋',
  '口がものすごく悪い': '口が悪い',
  '無理やりすぎる例え話が好き': '例え話好き',
  '空気も凍るダジャレを挟む': 'ダジャレ好き',
};

const BookIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v16H6.5A2.5 2.5 0 0 0 4 21.5v-16ZM20 5.5A2.5 2.5 0 0 0 17.5 3H13v16h4.5a2.5 2.5 0 0 1 2.5 2.5v-16Z" />
  </svg>
);

const FeatherIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path strokeLinecap="round" strokeLinejoin="round" d="M20.5 3.5c-5.8-.4-10.8 1.7-13.7 5.8-1.7 2.4-2.2 5.1-1.8 7.9 2.7.4 5.5-.1 7.9-1.8 4.1-2.9 6.2-7.9 5.8-13.7l1.8 1.8Z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 20c4.4-4.5 8.5-8.1 12.6-11.1" />
  </svg>
);

const ClipboardIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5.5h6M9.5 3h5a1 1 0 0 1 1 1v3h-7V4a1 1 0 0 1 1-1Z" />
    <rect x="5" y="5.5" width="14" height="15.5" rx="2.5" />
    <path strokeLinecap="round" d="M8.5 11h7M8.5 14.5h7M8.5 18h4.5" />
  </svg>
);

const ImportIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v11m0 0 4-4m-4 4-4-4" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 14v4.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V14" />
  </svg>
);

const WandIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path strokeLinecap="round" strokeLinejoin="round" d="m4 20 10.5-10.5M13 5l1-2 1 2 2 1-2 1-1 2-1-2-2-1 2-1ZM18 12l.8-1.6.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8Z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="m3.5 17.5 3 3" />
  </svg>
);

const CreateHomeScreen: React.FC<CreateHomeScreenProps> = ({
  onOpenLibrary,
  onOpenSample,
  sampleDisabled,
  sampleSaved,
  dueCardCount,
  onStartDailyReview,
  error,
  onOpenOtherModes,
  onNavigateToPasteJSON,
}) => {
  const [topic, setTopic] = useState('');
  const [exampleKeyword, setExampleKeyword] = useState('');
  const [level, setLevel] = useState('日本の「英検準1級」レベル');
  const [knowledgeDepth, setKnowledgeDepth] = useState<KnowledgeDepth>('familiar');
  const [length, setLength] = useState('400');
  const [role, setRole] = useState('やさしく導く先生');
  const [trait, setTrait] = useState('やさしくて、まなびを楽しませてくれる！');
  const [reviewHelp, setReviewHelp] = useState(false);
  const [manualPrompt, setManualPrompt] = useState('');
  const targets = readingTargets(length);
  const [copied, setCopied] = useState(false);
  const [isAiPickerOpen, setIsAiPickerOpen] = useState(false);
  const [preferredAi, setPreferredAi] = useState<ExternalAiProvider | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = window.localStorage.getItem(EXTERNAL_AI_STORAGE_KEY);
      return saved === 'gemini' || saved === 'chatgpt' || saved === 'claude' ? saved : null;
    } catch {
      return null;
    }
  });

  const personalSettingsEnabled = useMemo(
    () => typeof window === 'undefined' || localStorage.getItem('use_personal_settings') !== 'false',
    [],
  );

  const preferredAiLabel = useMemo(
    () => EXTERNAL_AI_OPTIONS.find((option) => option.id === preferredAi)?.label || '',
    [preferredAi],
  );

  const generatePrompt = useCallback(() => {
    const usePersonalSettings = localStorage.getItem('use_personal_settings') !== 'false';
    return buildReadingPrompt({
      topic,
      additionalRequest: exampleKeyword,
      level,
      knowledgeDepth,
      length,
      role,
      trait,
      inspirationSeed: usePersonalSettings ? localStorage.getItem('inspiration_seed') || '' : '',
      angerSeed: usePersonalSettings ? localStorage.getItem('anger_seed') || '' : '',
    });
  }, [topic, exampleKeyword, level, knowledgeDepth, length, role, trait]);

  const copyPrompt = useCallback(async () => {
    const text = generatePrompt();
    setManualPrompt('');
    setCopied(false);
    if (!await copyInstructions(text)) {
      setManualPrompt(text);
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }, [generatePrompt]);

  React.useEffect(() => {
    setManualPrompt('');
    setCopied(false);
  }, [generatePrompt]);

  const rememberExternalAi = useCallback((provider: ExternalAiProvider) => {
    setPreferredAi(provider);
    setIsAiPickerOpen(false);
    try {
      window.localStorage.setItem(EXTERNAL_AI_STORAGE_KEY, provider);
    } catch {
      // Browsers with storage disabled can still open the selected AI normally.
    }
  }, []);

  const selectedPersona: PromptPersonaSelection = useMemo(
    () => ({ name: '', role: getReaderCompatibleRole(role), trait }),
    [role, trait],
  );

  return (
    <main className="create-home" data-testid="create-home">
      <div className="create-home__ambient create-home__ambient--one" aria-hidden="true" />
      <div className="create-home__ambient create-home__ambient--two" aria-hidden="true" />
      <div className="create-home__content">
        <section className="create-home__hero" aria-labelledby="create-home-title">
          <img
            className="create-home__hero-art"
            src="/memora-world/create-v1.webp"
            alt=""
            aria-hidden="true"
            draggable={false}
            loading="eager"
            decoding="async"
          />

          <button type="button" className="create-home__library-button" aria-label="本棚を開く" onClick={onOpenLibrary}>
            <BookIcon />
            <span>教材一覧</span>
          </button>

          <div className="create-home__hero-copy">
            <div className="create-home__brand-lockup">
              <h1 id="create-home-title" aria-label="リードン READON">
                <span className="create-home__brand-reading">リードン</span>
                <span className="create-home__brand-name">READON</span>
              </h1>
              <p className="create-home__brand-tagline">好きからつくる、英語長文。</p>
            </div>
            <p className="create-home__hero-description">
              <span>好きなテーマで</span>
              <span>自分だけの</span>
              <span><strong>英語教材</strong>を作ろう！</span>
            </p>
          </div>
        </section>

        <nav className="readon-shortcuts" aria-label="すぐに学習">
          <button type="button" onClick={onOpenLibrary}><BookIcon /> 教材一覧</button>
          <button type="button" onClick={() => dueCardCount ? onStartDailyReview() : setReviewHelp(open => !open)}
            aria-expanded={dueCardCount ? undefined : reviewHelp}>
            <span className="readon-star" aria-hidden="true">✦</span>今日の復習
            <span className={dueCardCount ? 'has-reviews' : ''}>{dueCardCount}枚</span>
          </button>
          {reviewHelp && !dueCardCount && <p role="status">今は復習の時間になったカードがありません。教材の「単語」を学習すると、次の復習日にここから始められます。</p>}
          <button type="button" onClick={onOpenSample} className="readon-sample" disabled={sampleDisabled}>
            <img src="/memora-world/read-v2.webp" alt="" />
            <span><strong>{sampleSaved ? 'サンプルをもう一度読む' : 'サンプルを読む'}</strong>
              <small>ピコと消えた星　100語・3問</small>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        </nav>
        {error && <p role="alert" className="readon-warning">{error}</p>}

        <section className="create-home__glass-card create-home__topic-card" aria-label="長文の内容">
          <label className="create-home__field">
            <span className="create-home__field-label"><span aria-hidden="true">★</span> テーマ</span>
            <input
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="空欄なら日本のラーメン文化"
              data-testid="create-topic"
            />
          </label>

          <label className="create-home__field create-home__field--keyword">
            <span className="create-home__field-label"><FeatherIcon /> 入れたいこと <small>（任意）</small></span>
            <input
              value={exampleKeyword}
              onChange={(event) => setExampleKeyword(event.target.value)}
              placeholder="使いたい単語や内容など"
              data-testid="create-keyword"
            />
          </label>
        </section>

        <section className="create-home__choice-grid" aria-label="教材の英語レベル、テーマへの詳しさ、長さ">
          <label className="create-home__glass-card create-home__choice-card create-home__choice-card--level">
            <span className="create-home__choice-title"><span aria-hidden="true">✦</span> 英語レベル</span>
            <div className="create-home__select-wrap">
              <BookIcon />
              <select value={level} onChange={(event) => setLevel(event.target.value)} data-testid="create-level" title={level}>
                {Object.entries(READING_LEVELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <small>英検・CEFR・共通テスト</small>
          </label>

          <label className="create-home__glass-card create-home__choice-card create-home__choice-card--knowledge">
            <span className="create-home__choice-title"><span aria-hidden="true">✦</span> テーマの知識</span>
            <div className="create-home__select-wrap">
              <BookIcon />
              <select
                value={knowledgeDepth}
                onChange={(event) => setKnowledgeDepth(event.target.value as KnowledgeDepth)}
                data-testid="create-depth"
                title={KNOWLEDGE_DEPTH_OPTIONS.find((option) => option.value === knowledgeDepth)?.label}
              >
                {KNOWLEDGE_DEPTH_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{knowledgeDepthShortLabels[option.value]}</option>
                ))}
              </select>
            </div>
            <small>背景知識・マニアック度を選びます</small>
          </label>

          <label className="create-home__glass-card create-home__choice-card create-home__choice-card--length">
            <span className="create-home__choice-title"><span aria-hidden="true">★</span> 長文の長さ</span>
            <div className="create-home__select-wrap">
              <FeatherIcon />
              <select value={length} onChange={(event) => setLength(event.target.value)} data-testid="create-length" title={`約${length}語`}>
                {Object.entries(READING_LENGTHS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <small>本文の語数の目安です</small>
          </label>
        </section>

        <section className="create-home__glass-card create-home__persona-card" aria-labelledby="persona-heading">
          <div className="create-home__persona-heading-row">
            <h2 id="persona-heading"><span aria-hidden="true">✦</span> 解説キャラ</h2>
            <span className="create-home__persona-sparkles" aria-hidden="true">★ · ✧ · ★</span>
          </div>

          <div className="create-home__persona-summary">
            <div className="create-home__persona-copy">
              <p><span className="create-home__pill">役割</span> {role}</p>
              <p><span className="create-home__pill create-home__pill--star">性格</span> {trait}</p>
            </div>
          </div>

          <div className="create-home__persona-controls">
            <label>
              <span>役割</span>
              <select value={role} onChange={(event) => setRole(event.target.value)} data-testid="create-role" title={role}>
                {roleOptions.map((option) => <option key={option} value={option}>{roleShortLabels[option] || option}</option>)}
              </select>
            </label>
            <label>
              <span>性格</span>
              <select value={trait} onChange={(event) => setTrait(event.target.value)} data-testid="create-trait" title={trait}>
                {traitOptions.map((option) => <option key={option} value={option}>{traitShortLabels[option] || option}</option>)}
              </select>
            </label>
          </div>
        </section>

        <section className="create-home__actions" aria-label="教材作成アクション">
          <p className="readon-target" aria-live="polite">
            <span>英文{length}語</span><span>単語 約{targets.cards}枚</span><span>確認問題 {targets.questions}問</span>
          </p>
          <button type="button" className="create-home__action create-home__action--copy" onClick={copyPrompt} data-testid="create-copy">
            <span className="create-home__action-icon"><ClipboardIcon /></span>
            <span className="create-home__action-copy"><strong>{copied ? '① コピーしました！' : '① 指示をコピー'}</strong><small>選んだ条件で依頼文を作成</small></span>
            <span className="create-home__chevron" aria-hidden="true">›</span>
          </button>

          {manualPrompt && (
            <div className="readon-manual-copy">
              <p role="alert">自動コピーできませんでした。下の指示文を全選択してコピーしてください。</p>
              <textarea aria-label="手動コピー用の指示文" readOnly onFocus={event => event.target.select()} value={manualPrompt} />
            </div>
          )}
          <button
            type="button"
            className="create-home__action create-home__action--primary"
            onClick={() => setIsAiPickerOpen((open) => !open)}
            data-testid="create-open-ai-studio"
            aria-expanded={isAiPickerOpen}
            aria-controls="create-external-ai-picker"
          >
            <span className="create-home__action-icon"><WandIcon /></span>
            <span className="create-home__action-copy">
              <strong>② 外部AIで生成</strong>
              <small>{preferredAiLabel ? `前回は ${preferredAiLabel} を使用` : 'AIに指示を貼り付けて送信'}</small>
            </span>
            <span className="create-home__chevron" aria-hidden="true">›</span>
          </button>

          {isAiPickerOpen && (
            <div className="create-home__ai-picker" id="create-external-ai-picker" data-testid="create-ai-picker">
              <div className="create-home__ai-picker-head">
                <strong>使うAIを選ぶ</strong>
                <button
                  type="button"
                  className="create-home__ai-picker-close"
                  onClick={() => setIsAiPickerOpen(false)}
                  aria-label="AI選択を閉じる"
                >
                  ×
                </button>
              </div>

              <div className="create-home__ai-options">
                {EXTERNAL_AI_OPTIONS.map((option) => (
                  <a
                    key={option.id}
                    className="create-home__ai-option"
                    href={option.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => rememberExternalAi(option.id)}
                    data-testid={`create-ai-${option.id}`}
                  >
                    <span className="create-home__ai-option-mark" data-provider={option.id}>{option.mark}</span>
                    <span className="create-home__ai-option-copy">
                      <strong>{option.label}</strong>
                      <small>アプリ / Webで開く</small>
                    </span>
                    {preferredAi === option.id && <span className="create-home__ai-option-badge">前回</span>}
                  </a>
                ))}
              </div>

              <p className="create-home__ai-picker-note">
                ①の指示を貼り付けて送信します。回答が完成したら全文をコピーし、この画面に戻って③を押してください。
              </p>
            </div>
          )}

          <button
            type="button"
            className="create-home__action create-home__action--import"
            onClick={() => onNavigateToPasteJSON([selectedPersona])}
            data-testid="create-import"
          >
            <span className="create-home__action-icon"><ImportIcon /></span>
            <span className="create-home__action-copy"><strong>③ 回答を取り込む</strong><small>AIの回答を全文貼り付け</small></span>
            <span className="create-home__chevron" aria-hidden="true">›</span>
          </button>
        </section>

        <footer className="create-home__footer">
          <p className="readon-footer-links">
            <a href="/ai.html" style={{ textDecoration: 'underline', textUnderlineOffset: '3px' }}>アプリの説明をAIに渡す</a>
            <a href="/ai-export.html" style={{ textDecoration: 'underline', textUnderlineOffset: '3px' }}>教材をClaudeに渡す</a>
          </p>
          <img className="create-home__footer-flowers" src="/create-home/footer-flowers.webp" alt="" aria-hidden="true" draggable={false} loading="lazy" decoding="async" />
          <div className="create-home__footer-note">
            <span aria-hidden="true">♢</span>
            <span>{personalSettingsEnabled ? '入力済みのパーソナル設定も指示文に含まれます' : 'パーソナル設定は現在オフです'}</span>
          </div>

          <button
            type="button"
            className="create-home__other-modes"
            onClick={onOpenOtherModes}
            aria-label="匿名掲示板など、その他の教材をつくる"
          >
            その他の教材
          </button>
        </footer>
      </div>
    </main>
  );
};

export default CreateHomeScreen;

