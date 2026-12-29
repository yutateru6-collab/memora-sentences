

import React, { useState, useEffect, useRef } from 'react';
import UploadScreen from './components/UploadScreen';
import ReaderScreen from './components/ReaderScreen';
import DeckListScreen from './components/DeckListScreen';
import FlashcardScreen from './components/FlashcardScreen';
import { CardListScreen } from './components/CardListScreen';
import DeckEditScreen from './components/DeckEditScreen';
import GameScreen from './components/GameScreen';
import QuizScreen from './components/QuizScreen';
import BoardScreen from './components/BoardScreen';
import AmazonScreen from './components/AmazonScreen';
import { SnsScreen } from './components/SnsScreen'; // Import SnsScreen
import { PromptLibraryScreen, PromptPersonaSelection } from './components/PromptLibraryScreen';
import CreateHomeScreen from './components/CreateHomeScreen';
import { LegendScreen } from './components/LegendScreen';
import { TranscriptEntry, StoredMaterial, StoredFolder, Card, QuizQuestion, InlineNote, SRSState, BoardThread, AmazonData, LegendData, SnsThreadData } from './types';
import { cardsWithHistory, isDue, reviewOrder } from './lib/srs';
import { initDB, saveCardReview, saveMaterial, getAllMaterials, getMaterialById, deleteMaterial, updateMaterial, addFolder, getAllFolders, updateFolder, deleteFolderAndReassign } from './lib/db';
import { parseImportCards, parseStoredCards, remapCardStats } from './lib/cards';
import { jsonFile, materialSummary, prepareMaterial, type NewMaterial } from './lib/materials';
import { parseQuizContent } from './lib/quiz';
import { SAMPLE_KEY, SAMPLE_NAME, sampleSource } from './lib/sample';

type View = 'create' | 'upload' | 'reader' | 'deckList' | 'flashcard' | 'cardList' | 'editDeck' | 'game' | 'promptLibrary' | 'quiz' | 'board' | 'amazon' | 'legend' | 'sns';

const memoraRoleByView: Record<View, 'create' | 'read' | 'memorize' | 'quiz' | 'play' | 'organize' | 'explore'> = {
  create: 'create',
  upload: 'read',
  reader: 'read',
  deckList: 'memorize',
  flashcard: 'memorize',
  cardList: 'organize',
  editDeck: 'organize',
  game: 'play',
  promptLibrary: 'explore',
  quiz: 'quiz',
  board: 'explore',
  amazon: 'explore',
  legend: 'explore',
  sns: 'explore',
};

export interface Theme {
  name: string;
  bg: string;
  panelBg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentBg: string;
  accentBgHover: string;
  button: string;
  buttonStrong: string;
  highlightBg: string;
  border: string;
  containerBg: string;
  ring: string;
  ringOffset: string;
}

export type Themes = Record<string, Theme>;

const themes: Themes = {
  dark: {
    name: 'ダーク',
    bg: 'bg-slate-900',
    panelBg: 'bg-slate-900/90',
    textPrimary: 'text-white',
    textSecondary: 'text-slate-200',
    textMuted: 'text-slate-400',
    accent: 'accent-sky-500',
    accentBg: 'bg-sky-600',
    accentBgHover: 'hover:bg-sky-500',
    button: 'bg-slate-700 hover:bg-slate-600 text-white',
    buttonStrong: 'bg-slate-600 hover:bg-slate-500 text-white',
    highlightBg: 'bg-sky-900/30',
    border: 'border-slate-700',
    containerBg: 'bg-slate-800',
    ring: 'focus:ring-sky-500',
    ringOffset: 'focus:ring-offset-slate-900',
  },
  forest: {
    name: 'フォレスト',
    bg: 'bg-green-900',
    panelBg: 'bg-green-900/90',
    textPrimary: 'text-green-50',
    textSecondary: 'text-green-100',
    textMuted: 'text-green-300',
    accent: 'accent-emerald-500',
    accentBg: 'bg-emerald-600',
    accentBgHover: 'hover:bg-emerald-500',
    button: 'bg-green-800 hover:bg-green-700 text-green-50',
    buttonStrong: 'bg-green-700 hover:bg-green-600 text-white',
    highlightBg: 'bg-emerald-900/30',
    border: 'border-green-700',
    containerBg: 'bg-green-800',
    ring: 'focus:ring-emerald-500',
    ringOffset: 'focus:ring-offset-green-900',
  },
   ocean: {
    name: 'オーシャン',
    bg: 'bg-cyan-950',
    panelBg: 'bg-cyan-950/90',
    textPrimary: 'text-cyan-50',
    textSecondary: 'text-cyan-100',
    textMuted: 'text-cyan-300',
    accent: 'accent-cyan-500',
    accentBg: 'bg-cyan-600',
    accentBgHover: 'hover:bg-cyan-500',
    button: 'bg-cyan-900 hover:bg-cyan-800 text-cyan-50',
    buttonStrong: 'bg-cyan-800 hover:bg-cyan-700 text-white',
    highlightBg: 'bg-cyan-900/30',
    border: 'border-cyan-800',
    containerBg: 'bg-cyan-900',
    ring: 'focus:ring-cyan-500',
    ringOffset: 'focus:ring-offset-cyan-950',
  },
  light: {
    name: 'ライト',
    bg: 'bg-gray-50',
    panelBg: 'bg-white/90',
    textPrimary: 'text-gray-900',
    textSecondary: 'text-gray-700',
    textMuted: 'text-gray-500',
    accent: 'accent-blue-500',
    accentBg: 'bg-blue-600',
    accentBgHover: 'hover:bg-blue-500',
    button: 'bg-white border border-gray-200 hover:bg-gray-50 text-gray-700',
    buttonStrong: 'bg-gray-100 hover:bg-gray-200 text-gray-900 border border-gray-300',
    highlightBg: 'bg-blue-50',
    border: 'border-gray-200',
    containerBg: 'bg-white border border-gray-200 shadow-sm',
    ring: 'focus:ring-blue-500',
    ringOffset: 'focus:ring-offset-white',
  },
};

const App: React.FC = () => {
  const [view, setView] = useState<View>('create');
  const [openPasteJsonMode, setOpenPasteJsonMode] = useState(false);
  const [pendingPromptPersonas, setPendingPromptPersonas] = useState<PromptPersonaSelection[] | null>(null);
  const [readerNotice, setReaderNotice] = useState('');
  const [gameOrigin, setGameOrigin] = useState<'upload' | 'deckList'>('upload');
  const [notice, setNotice] = useState('');
  const [isOpeningSample, setIsOpeningSample] = useState(false);
  const openingSample = useRef(false);
  const [isReady, setIsReady] = useState(false);
  const [reviewTime, setReviewTime] = useState(Date.now);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [readerCards, setReaderCards] = useState<Card[]>([]); // Cards specifically loaded for Reader
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [materialName, setMaterialName] = useState('');
  const [storedMaterials, setStoredMaterials] = useState<StoredMaterial[]>([]);
  const [storedFolders, setStoredFolders] = useState<StoredFolder[]>([]);
  const [currentMaterial, setCurrentMaterial] = useState<StoredMaterial | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [themeName, setThemeName] = useState<string>('dark');
  const [personaProfile, setPersonaProfile] = useState<string | null>(null);
  const [backgroundInfo, setBackgroundInfo] = useState<string | null>(null);
  const [bgmFile, setBgmFile] = useState<File | undefined>(undefined);
  const [annotationFile, setAnnotationFile] = useState<File | undefined>(undefined);
  const [hasWordFile, setHasWordFile] = useState(false);
  const [hasQuizFile, setHasQuizFile] = useState(false);
  const [boardData, setBoardData] = useState<BoardThread | null>(null);
  const [amazonData, setAmazonData] = useState<AmazonData | null>(null);
  const [legendData, setLegendData] = useState<LegendData | null>(null);
  const [snsData, setSnsData] = useState<SnsThreadData | null>(null);

  // Computed SRS stats
  const dueCardCount = storedMaterials.reduce((count, material) =>
      count + (material.hasWordFile ? Object.values<SRSState>(material.cardStats || {}).filter(stat => stat.dueDate <= reviewTime).length : 0), 0);

  useEffect(() => {
    if (view !== 'reader') setReaderNotice('');
    if (view !== 'upload') setNotice('');
  }, [view]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 5500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!isReady || (view !== 'upload' && view !== 'create')) return;
    const refresh = () => setReviewTime(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 30000);
    const onFocus = () => { void loadStoredData(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [isReady, view]);

  useEffect(() => () => { if (mediaUrl) URL.revokeObjectURL(mediaUrl); }, [mediaUrl]);

  const T = themes[themeName] || themes.dark;

  useEffect(() => {
    initDB().then(success => {
      if (success) {
        void loadStoredData().then(() => setIsReady(true));
      } else {
        setError("データベースの初期化に失敗しました。");
      }
    }).catch(() => setError('端末の保存領域を開けません。ブラウザのサイトデータ設定を確認してください。'));
  }, []);

  useEffect(() => {
    document.body.className = T.bg;
  }, [T]);

  const loadStoredData = async () => {
      try {
          const materials = await getAllMaterials();
          setStoredMaterials(materials);
          const folders = await getAllFolders();
          setStoredFolders(folders);
          
          setReviewTime(Date.now());
      } catch (e) {
          console.error("Failed to load stored data:", e);
      }
  };

  const stripStructuralMarkdown = (line: string) => line
    .trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/^`+|`+$/g, '')
    .trim();

  const applySelectedPersonaMetadata = (
      entries: TranscriptEntry[],
      selections: PromptPersonaSelection[] | null
  ): TranscriptEntry[] => {
      if (!selections || selections.length === 0 || entries.length === 0) return entries;

      const nextEntries = entries.map(entry => ({ ...entry }));
      const firstExplanation = nextEntries[0].explanation || '';
      const existingProfileMatch = firstExplanation.match(/__PERSONA_PROFILE__([\s\S]*?)__END_PERSONA__/);
      const existingProfile = existingProfileMatch ? existingProfileMatch[1] : '';

      // A pasted response may have been generated in an earlier session with different settings.
      if (/役割\s*[:：]\s*\S/.test(existingProfile) && /性格\s*[:：]\s*\S/.test(existingProfile)) return entries;
      const profileNames = existingProfile
          .split(/\r?\n/)
          .map(line => stripStructuralMarkdown(line).match(/^(?:\d+[.)]\s*)?(?:名前|name)\s*[:：]\s*(.+)$/i)?.[1]?.trim())
          .filter((name): name is string => !!name);

      const speakerNames: string[] = [];
      for (const entry of nextEntries) {
          const explanation = (entry.explanation || '')
              .replace(/__PERSONA_PROFILE__[\s\S]*?__END_PERSONA__/, '')
              .replace(/__BACKGROUND_INFO__[\s\S]*?__END_BACKGROUND__/, '');
          for (const rawLine of explanation.split(/\r?\n/)) {
              const line = stripStructuralMarkdown(rawLine);
              const match = line.match(/^\s*(?:\[解説\]\s*)?([^:：\n]{1,60})\s*[:：]/);
              if (!match) continue;
              const name = match[1].replace(/[（(][^）)]*[）)]\s*$/, '').trim();
              if (name && !speakerNames.includes(name)) speakerNames.push(name);
              if (speakerNames.length >= selections.length) break;
          }
          if (speakerNames.length >= selections.length) break;
      }

      const canonicalProfile = selections.map((selection, index) => {
          const name = speakerNames[index] || profileNames[index] || selection.name.trim() || `解説者${index + 1}`;
          return `名前: ${name}\n役割: ${selection.role}\n性格: ${selection.trait}`;
      }).join('\n\n');

      const withoutOldProfile = firstExplanation.replace(/__PERSONA_PROFILE__[\s\S]*?__END_PERSONA__/, '');
      nextEntries[0].explanation = `__PERSONA_PROFILE__【解説担当】\n${canonicalProfile}\n__END_PERSONA__${withoutOldProfile}`;
      return nextEntries;
  };

  const handleLoad = async (data: NewMaterial): Promise<boolean> => {
    setError(null);
    const { plan } = data;
    try {
      if (!plan.other && !plan.transcript.length && !data.mediaFile && !plan.cards.length) {
        throw new Error('本文、音声、単語カードのいずれかを追加してください。');
      }
      const entries = plan.shared || data.sampleKey
        ? plan.transcript
        : applySelectedPersonaMetadata(plan.transcript, pendingPromptPersonas);
      const duration = data.mediaFile ? await getDuration(data.mediaFile) : undefined;
      // Persist the previewed questions, transcript and deck in one record.
      const id = await saveMaterial({
        name: data.name.trim() || plan.suggestedName || data.mediaFile?.name.replace(/\.[^/.]+$/, '') || '教材',
        mediaFile: data.mediaFile,
        textFile: plan.other ? jsonFile(plan.other.content, 'other.json') :
          entries.length ? jsonFile(entries, 'transcript.json') : undefined,
        duration,
        wordFile: plan.cards.length ? jsonFile(plan.cards, 'words.json') : undefined,
        quizFile: plan.questions.length ? jsonFile(plan.questions, 'quiz.json') : undefined,
        thumbnail: data.thumbnail,
        sampleKey: data.sampleKey,
        materialKind: plan.other ? 'other' : 'reading',
      });
      setPendingPromptPersonas(null);
      await loadStoredData();
      if (data.mediaFile || entries.length || plan.other) await handleLoadFromDB(id);
      if (entries.length) {
        setReaderNotice(data.sampleKey ? 'サンプルを教材一覧に保存しました' : `保存しました　${materialSummary(plan)}`);
      } else if (!plan.other && !data.mediaFile) {
        setNotice(`単語カードを${plan.cards.length}枚保存しました`);
      }
      return true;
    } catch (err) {
      setError(err instanceof DOMException && err.name === 'QuotaExceededError'
        ? '保存領域が足りません。端末の空き容量を確認してください。'
        : err instanceof Error && err.message ? err.message : '教材を保存できませんでした。');
      return false;
    }
  };

  const handleSample = async () => {
    if (!isReady || openingSample.current) return;
    openingSample.current = true;
    setIsOpeningSample(true);
    try {
      const existing = storedMaterials.find(material => material.sampleKey === SAMPLE_KEY);
      if (existing) await handleLoadFromDB(existing.id);
      else await handleLoad({
        name: SAMPLE_NAME,
        plan: prepareMaterial(sampleSource),
        sampleKey: SAMPLE_KEY,
        thumbnail: '/memora-world/read-v2.webp',
      });
    } finally {
      openingSample.current = false;
      setIsOpeningSample(false);
    }
  };

  const getDuration = (file: File): Promise<number> =>
    new Promise((resolve, reject) => {
      const src = URL.createObjectURL(file);
      const audio = new Audio(src);
      audio.onloadedmetadata = () => {
        URL.revokeObjectURL(src);
        resolve(audio.duration);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(src);
        reject(new Error('音声・動画を読み取れません。再生できるファイルを選び直してください。'));
      };
    });

  const handleLoadFromDB = async (id: number) => {
      setError(null);
      try {
          const material = await getMaterialById(id);
          setCurrentMaterial(material);
          setMaterialName(material.name);
          setBgmFile(material.bgmFile);
          setAnnotationFile(material.annotationFile);
          setHasWordFile(!!material.wordFile);
          setHasQuizFile(!!material.quizFile);

          if (material.mediaFile) {
              setMediaUrl(URL.createObjectURL(material.mediaFile));
          } else {
              setMediaUrl(null);
          }

          // Load Word File for Reader (if exists)
          if (material.wordFile) {
              try {
                  const parsedWords = await parseCards(material.wordFile);
                  setReaderCards(parsedWords);
              } catch (e) {
                  console.warn("Failed to load reader cards", e);
                  setReaderCards([]);
              }
          } else {
              setReaderCards([]);
          }

          if (material.textFile) {
              const text = await material.textFile.text();
              try {
                  const parsed = JSON.parse(text);
                  
                  // Check if it is Board Data (Saved JSON)
                  if (parsed.posts && Array.isArray(parsed.posts)) {
                      setBoardData(parsed);
                      setView('board');
                      return;
                  }

                  // Check if it is Amazon Data
                  if (parsed.mode === 'amazon' && parsed.product) {
                      setAmazonData(parsed);
                      setView('amazon');
                      return;
                  }

                  // Check if it is Legend Data
                  if (parsed.mode === 'legend' && parsed.content) {
                      setLegendData(parsed);
                      setView('legend');
                      return;
                  }

                  // Check if it is SNS Data (X style)
                  if (parsed.mode === 'x_thread' && parsed.main_post) {
                      setSnsData(parsed);
                      setView('sns');
                      return;
                  }

                  // Normal Transcript Logic
                  let entries: TranscriptEntry[] = [];
                  let profile: string | null = null;
                  let bgInfo: string | null = null;
                  
                  if (Array.isArray(parsed)) {
                      entries = parsed.filter((entry: TranscriptEntry) => typeof entry?.english === 'string' && entry.english.trim());
                      if (entries.length === 0) {
                          throw new Error('本文が空の教材は開けません。元の貼り付けデータから再取り込みしてください。');
                      }
                      if (entries.length > 0 && entries[0].explanation) {
                          let expl = entries[0].explanation;
                          const personaMatch = expl.match(/__PERSONA_PROFILE__([\s\S]*?)__END_PERSONA__/);
                          if (personaMatch) {
                              profile = personaMatch[1];
                              expl = expl.replace(personaMatch[0], '');
                          }
                          const bgMatch = expl.match(/__BACKGROUND_INFO__([\s\S]*?)__END_BACKGROUND__/);
                          if (bgMatch) {
                              bgInfo = bgMatch[1];
                              expl = expl.replace(bgMatch[0], '');
                          }
                          entries[0].explanation = expl;
                      }
                  } else {
                      throw new Error('本文データの形式を認識できません。');
                  }
                  setTranscript(entries);
                  setPersonaProfile(profile);
                  setBackgroundInfo(bgInfo);
                  setView('reader');
              } catch (e) {
                  console.error("Failed to parse transcript JSON", e);
                  setTranscript([]);
                  setError(e instanceof Error ? e.message : "トランスクリプトデータの解析に失敗しました。");
              }
          } else {
              setTranscript([]);
              setPersonaProfile(null);
              setBackgroundInfo(null);
              setView('reader'); // Go to reader even if no text
          }
          
      } catch (e) {
          console.error(e);
          setError("データの読み込みに失敗しました。");
      }
  };
  
  const parseCards = async (file: File) => parseStoredCards(await file.text());

  const handleStudy = async (id: number) => {
      try {
          const material = await getMaterialById(id);
          setCurrentMaterial(material);
          
          if (material.wordFile) {
              const parsedCards = await parseCards(material.wordFile);
              
              setCards(reviewOrder(cardsWithHistory(parsedCards, material), Date.now()));
              setMaterialName(material.name);
              setView('flashcard');
          }
      } catch (e) {
          console.error(e);
          setError("単語データの読み込みに失敗しました。");
      }
  };
  
  const handleCardList = async (id: number) => {
      try {
          const material = await getMaterialById(id);
          setCurrentMaterial(material);
          if (material.wordFile) {
               const parsedCards = await parseCards(material.wordFile);
               setCards(cardsWithHistory(parsedCards, material));
               setMaterialName(material.name);
               setView('cardList');
          }
      } catch (e) {
          console.error(e);
          setError("一覧データの読み込みに失敗しました。");
      }
  };

  const handleStartDailyReview = async () => {
      try {
          const allMaterials = await getAllMaterials();
          let allDueCards: Card[] = [];
          const now = Date.now();

          for (const material of allMaterials) {
              if (material.hasWordFile && material.cardStats) {
                   const fullMaterial = await getMaterialById(material.id);
                   if (fullMaterial.wordFile) {
                       const parsedCards = await parseCards(fullMaterial.wordFile);
                       
                       allDueCards.push(...cardsWithHistory(parsedCards, fullMaterial).filter(card => isDue(card, now)));
                   }
              }
          }

          if (allDueCards.length === 0) {
              alert("現在、復習が必要なカードはありません！");
              return;
          }

          // Shuffle review cards
          allDueCards.sort(() => Math.random() - 0.5);

          setCards(allDueCards);
          setMaterialName(`今日の復習 (${allDueCards.length}枚)`);
          setCurrentMaterial(null); // Virtual deck
          setView('flashcard');

      } catch (e) {
          console.error("Review generation failed", e);
          setError("復習セッションの作成に失敗しました。");
      }
  };

  const handleSaveCardStats = async (card: Card, newState: SRSState) => {
      const id = card.sourceMaterialId;
      const index = Number(card.id);
      if (!id || !Number.isInteger(index) || index < 0) {
          throw new Error('元の単語カードを特定できません。');
      }
      await saveCardReview(id, index, newState);
      setCards(previous => previous.map(item =>
          item.id === card.id && item.sourceMaterialId === id ? { ...item, srsState: newState } : item
      ));
      setStoredMaterials(previous => previous.map(material => material.id === id
          ? { ...material, cardStats: { ...material.cardStats, [index]: newState } }
          : material
      ));
      setReviewTime(Date.now());
  };

  const handleGame = async (id: number) => {
     try {
          const material = await getMaterialById(id);
          setCurrentMaterial(material);
          if (material.wordFile) {
               const parsedCards = await parseCards(material.wordFile);
               setCards(parsedCards);
               setMaterialName(material.name);
               setGameOrigin(view === 'deckList' ? 'deckList' : 'upload');
               setView('game');
          }
      } catch (e) {
          console.error(e);
          setError("ゲームデータの読み込みに失敗しました。");
      }
  };

  const handleStartQuiz = async (id: number) => {
       try {
          const material = await getMaterialById(id);
          setCurrentMaterial(material);
          if (material.quizFile) {
              const text = await material.quizFile.text();
              const questions = parseQuizContent(text);
              setQuizQuestions(questions);
          } else {
              setQuizQuestions([]);
          }
          if (material.textFile) {
              const text = await material.textFile.text();
              try {
                  const parsed = JSON.parse(text);
                  
                  // Check Board Data again if accidentally routed here
                   if (parsed.posts && Array.isArray(parsed.posts)) {
                      setBoardData(parsed);
                      setView('board');
                      return;
                  }
                  // Check Amazon Data
                  if (parsed.mode === 'amazon' && parsed.product) {
                      setAmazonData(parsed);
                      setView('amazon');
                      return;
                  }
                  // Check Legend Data
                  if (parsed.mode === 'legend' && parsed.content) {
                      setLegendData(parsed);
                      setView('legend');
                      return;
                  }
                  // Check SNS Data
                  if (parsed.mode === 'x_thread' && parsed.main_post) {
                      setSnsData(parsed);
                      setView('sns');
                      return;
                  }

                  let entries: TranscriptEntry[] = [];
                  let profile: string | null = null;
                  if (Array.isArray(parsed)) {
                      entries = parsed;
                      if (entries.length > 0 && entries[0].explanation && entries[0].explanation.includes('__PERSONA_PROFILE__')) {
                          const parts = entries[0].explanation.split('__END_PERSONA__');
                          profile = parts[0].replace('__PERSONA_PROFILE__', '');
                      }
                  }
                  setTranscript(entries);
                  setPersonaProfile(profile);
              } catch (e) {}
          }
          setMaterialName(material.name);
          setView('quiz');
      } catch (e) {
          console.error(e);
          setError(e instanceof Error ? e.message : '確認問題を読み込めませんでした。');
      }
  }

  const handleDeleteFromDB = async (id: number) => {
       const numericId = Number(id);
      if (isNaN(numericId)) return;
      setStoredMaterials(prev => prev.filter(m => m.id !== numericId));
      try {
          await deleteMaterial(numericId);
          if (currentMaterial?.id === numericId) setCurrentMaterial(null);
          loadStoredData(); // Refresh counts
      } catch (e) {
          console.error(e);
          setError("削除に失敗しました。");
          await loadStoredData();
      }
  };

  const handleUpdateMaterial = async (id: number, data: Parameters<typeof updateMaterial>[1]) => {
       try {
          let wordCount = 0;
          if (data.mediaFile instanceof File) {
              data = { ...data, duration: await getDuration(data.mediaFile) };
          }
          if (data.wordFile instanceof File) {
              const rows = parseImportCards(await data.wordFile.text(), []);
              const old = await getMaterialById(id);
              const previous = old.wordFile && old.cardStats ? await parseCards(old.wordFile) : [];
              wordCount = rows.length;
              data = { ...data, wordFile: jsonFile(rows, 'words.json'), cardStats: remapCardStats(previous, rows, old.cardStats) };
          }
          if (data.wordFile === null) data = { ...data, cardStats: {} };
          await updateMaterial(id, data);
          if (wordCount) setNotice(`単語カードを${wordCount}枚保存しました`);
          await loadStoredData();
          if (currentMaterial?.id === id) {
             const updated = await getMaterialById(id);
             setCurrentMaterial(updated);
             if (view === 'reader') {
                 if (data.bgmFile !== undefined) setBgmFile(updated.bgmFile);
                 if (data.wordFile !== undefined) setHasWordFile(!!updated.wordFile);
                 if (data.quizFile !== undefined) setHasQuizFile(!!updated.quizFile);
                 if (data.annotationFile !== undefined) setAnnotationFile(updated.annotationFile);
             }
          }
      } catch (e) {
          if (data.textFile instanceof File || data.wordFile instanceof File || data.mediaFile instanceof File) throw e;
          if (data.quizFile instanceof File) throw new Error('確認問題を保存できませんでした。空き容量を確認してください。');
          setError(e instanceof Error ? e.message : "更新に失敗しました。");
      }
  };

   const handleAddFolder = async (name: string) => {
      try { await addFolder(name); await loadStoredData(); } catch (e) { setError("失敗"); }
  };
  const handleUpdateFolder = async (id: number, name: string) => {
       try { await updateFolder(id, name); await loadStoredData(); } catch (e) { setError("失敗"); }
  };
  const handleDeleteFolder = async (id: number) => {
       try { await deleteFolderAndReassign(id); await loadStoredData(); } catch (e) { setError("失敗"); }
  };

  return (
    <div className={`memora-world memora-world--${memoraRoleByView[view]} min-h-screen ${T.bg} flex flex-col font-sans text-base transition-colors duration-300 relative`}>
      {notice && <div className="readon-notice" role="status">{notice}</div>}
      {view === 'create' && (
        <CreateHomeScreen
          dueCardCount={dueCardCount}
          onStartDailyReview={handleStartDailyReview}
          onOpenSample={handleSample}
          sampleDisabled={!isReady || isOpeningSample}
          sampleSaved={storedMaterials.some(material => material.sampleKey === SAMPLE_KEY)}
          error={error}
          onOpenLibrary={() => {
            if (isReady) setError(null);
            setPendingPromptPersonas(null);
            setView('upload');
          }}
          onOpenOtherModes={() => {
            setView('promptLibrary');
          }}
          onNavigateToPasteJSON={(personas) => {
            setPendingPromptPersonas(personas);
            setOpenPasteJsonMode(true);
            setView('upload');
          }}
        />
      )}
      {view === 'upload' && (
        <UploadScreen 
          onBack={() => setView('create')}
          onLoad={handleLoad}
          onOpenSample={handleSample}
          sampleDisabled={!isReady || isOpeningSample}
          error={error} 
          onClearError={() => setError(null)}
          storedMaterials={storedMaterials} 
          storedFolders={storedFolders}
          onLoadFromDB={handleLoadFromDB} 
          onDeleteFromDB={handleDeleteFromDB}
          onUpdateMaterial={handleUpdateMaterial}
          onAddFolder={handleAddFolder}
          onUpdateFolder={handleUpdateFolder}
          onDeleteFolder={handleDeleteFolder}
          onGoToDeckList={() => setView('deckList')}
          onStudy={handleStudy}
          onGame={handleGame}
          onStartQuiz={handleStartQuiz}
          T={T}
          setTheme={setThemeName}
          themes={themes}
          dueCardCount={dueCardCount}
          onStartDailyReview={handleStartDailyReview}
          initialOpenPasteJson={openPasteJsonMode}
          onClearPasteJson={() => setOpenPasteJsonMode(false)}
        />
      )}
      {view === 'reader' && (
        <ReaderScreen 
          mediaUrl={mediaUrl} 
          transcript={transcript}
          savedMessage={readerNotice}
          onBack={() => setView('upload')} 
          title={materialName}
          thumbnailUrl={currentMaterial?.thumbnail}
          duration={currentMaterial?.duration}
          bgmFile={bgmFile}
          annotationFile={annotationFile}
          materialId={currentMaterial!.id}
          hasWordFile={hasWordFile}
          registeredWords={readerCards} // Pass words here
          onStartStudy={handleStudy}
          T={T}
          personaProfile={personaProfile}
          backgroundInfo={backgroundInfo}
          hasQuizFile={hasQuizFile}
          onStartQuiz={handleStartQuiz}
          onUpdateMaterial={handleUpdateMaterial}
          globalMemo={currentMaterial?.globalMemo}
          inlineNotes={currentMaterial?.inlineNotes}
        />
      )}
      {view === 'board' && boardData && (
          <BoardScreen 
            data={boardData}
            onBack={() => setView('upload')}
            T={T}
            materialId={currentMaterial ? currentMaterial.id : 0}
            onUpdateMaterial={handleUpdateMaterial}
          />
      )}
      {view === 'amazon' && amazonData && (
          <AmazonScreen
            data={amazonData}
            onBack={() => setView('upload')}
            T={T}
            materialId={currentMaterial ? currentMaterial.id : 0}
            thumbnailUrl={currentMaterial?.thumbnail}
            onUpdateMaterial={handleUpdateMaterial}
          />
      )}
      {view === 'legend' && legendData && (
          <LegendScreen
            data={legendData}
            onBack={() => setView('upload')}
            T={T}
          />
      )}
      {view === 'sns' && snsData && (
          <SnsScreen
            data={snsData}
            onBack={() => setView('upload')}
            T={T}
            materialId={currentMaterial ? currentMaterial.id : 0}
            onUpdateMaterial={handleUpdateMaterial}
          />
      )}
      {view === 'deckList' && (
        <DeckListScreen 
          decks={storedMaterials.filter(m => m.hasWordFile)} 
          onStudy={handleStudy}
          onGame={handleGame}
          onRead={handleLoadFromDB}
          onViewList={handleCardList}
          onBack={() => setView('upload')}
          T={T}
        />
      )}
      {view === 'flashcard' && (
        <FlashcardScreen 
          cards={cards} 
          deckName={materialName} 
          onBack={() => setView('upload')} 
          onEditDeck={() => setView('editDeck')}
          T={T}
          setTheme={setThemeName}
          themes={themes}
          materialId={currentMaterial?.id || 0}
          duration={currentMaterial?.duration}
          onGoToReader={handleLoadFromDB}
          onGoToCardList={handleCardList}
          onSaveCardStats={handleSaveCardStats}
        />
      )}
      {view === 'cardList' && (
          <CardListScreen
            cards={cards}
            deckName={materialName}
            onBack={() => setView('flashcard')}
            T={T}
          />
      )}
      {view === 'editDeck' && (
        <DeckEditScreen 
            cards={cards}
            deckName={materialName}
            onBack={() => setView('flashcard')}
            T={T}
        />
      )}
      {view === 'game' && (
          <GameScreen 
            cards={cards}
            deckName={materialName}
            onBack={() => setView(gameOrigin)}
            T={T}
          />
      )}
      {view === 'quiz' && (
          <QuizScreen
            onRead={handleLoadFromDB}
            questions={quizQuestions}
            deckName={materialName}
            onBack={() => setView('upload')}
            T={T}
            bookmarks={currentMaterial?.quizBookmarks || []}
            onUpdateBookmarks={(bookmarks) => handleUpdateMaterial(currentMaterial!.id, { quizBookmarks: bookmarks })}
            transcript={transcript}
            personaProfile={personaProfile}
            materialId={currentMaterial!.id}
            onUpdateMaterial={handleUpdateMaterial}
            onReload={() => handleStartQuiz(currentMaterial!.id)}
          />
      )}
      {view === 'promptLibrary' && (
          <PromptLibraryScreen 
            onBack={() => setView('create')}
            onNavigateToPasteJSON={(personas) => {
                setPendingPromptPersonas(personas);
                setOpenPasteJsonMode(true);
                setView('upload');
            }}
            T={T}
          />
      )}
    </div>
  );
};

export default App;
