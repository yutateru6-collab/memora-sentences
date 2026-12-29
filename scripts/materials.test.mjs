import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseImportCards, parseStoredCards, remapCardStats } from '../lib/cards.ts';
import { parseQuizContent } from '../lib/quiz.ts';
import { attachTimings, jsonFile, materialSummary, prepareMaterial, prepareTimedMaterial, teachingMaterial } from '../lib/materials.ts';
import { sampleSource, SAMPLE_NAME } from '../lib/sample.ts';
import { paragraphIndices } from '../lib/paragraphs.ts';
import { validateGeneratedReadingMaterial } from '../lib/readingMaterialValidation.ts';
import { buildReadingPrompt, readingJsonExample, readingTargets } from '../lib/readingPrompt.ts';
import { answersOnly, handoutText, studentItems } from '../lib/handout.ts';

const sample = prepareMaterial(sampleSource);
const vocab = [{ front: 'visit', back: '訪れる' }, { front: 'park', back: '公園' }];
const question = {
  question: 'Where did they go?', choices: ['The moon', 'The park', 'The library', 'The sea'],
  correctAnswerIndex: 1, explanation: '公園に行きました。',
};
const passage = 'They visited the park.\n彼らは公園に行きました。\n[解説] visited は visit の過去形。';
const divider = '\n----------\n';
const source = (block, sep = divider) => [passage, typeof block === 'string' ? block : JSON.stringify(block), '背景'].join(sep);

test('built-in story has 100 English words, 3 paragraphs, vocabulary and answerable questions', () => {
  assert.equal(sample.transcript.reduce((n, item) => n + item.english.split(/\s+/).length, 0), 100);
  assert.deepEqual(paragraphIndices(sample.transcript), [[0, 1], [2, 3, 4], [5, 6, 7, 8]]);
  assert.deepEqual(sample.questions.map(q => q.correctAnswerIndex), [1, 3, 0]);
  assert.equal(materialSummary(sample), '本文9文・単語8枚・確認問題3問');
  assert.equal(sample.cards.find(c => c.front === 'shone').lemma, 'shine');
  assert.equal(validateGeneratedReadingMaterial(sampleSource).valid, true);
  assert.deepEqual(sample.warnings, []);
  assert.deepEqual(paragraphIndices([{},{},{}]), [[0, 1, 2]]);
});

test('AI prompt gives a single parseable cards + questions format at each length and level', () => {
  for (const [length, cards, questions, paragraphs] of [['100',6,2,2],['200',10,3,3],['400',20,4,4],['600',30,5,4]]) {
    assert.deepEqual(readingTargets(length), { cards, questions, paragraphs });
    const prompt = buildReadingPrompt({
      topic: '夜空', additionalRequest: '望遠鏡', level: 'CEFR A2', length,
      role: 'やさしく導く先生', trait: '明るい',
    });
    for (const phrase of ['夜空','望遠鏡','CEFR A2',`約${cards}枚`,`4択問題を${questions}問`,`${paragraphs}段落`,'【段落】','lemma']) {
      assert.ok(prompt.includes(phrase), phrase);
    }
    const parts = prompt.split(divider);
    assert.equal(parts.length, 3);
    assert.equal(parts[1], readingJsonExample);
    const plan = prepareMaterial(source(parts[1]));
    assert.equal(plan.cards[0].lemma, 'visit');
    assert.equal(plan.questions[0].choices.length, 4);
    assert.throws(() => prepareMaterial(prompt), /指示文/);
  }
});

test('incorrect section boundaries cannot silently turn a word deck into zero cards', () => {
  for (const separator of ['\n---\n','\nーーー\n','\n===\n','\n──────────\n','\n----------文字\n','\n',' ']) {
    assert.throws(() => prepareMaterial(source(vocab, separator)), /区切り|ハイフン/);
  }
  assert.throws(() => prepareMaterial(source(vocab) + divider + '余分'), /3本/);
  assert.throws(() => prepareMaterial(passage + divider + '文字'), /1本/);
  assert.throws(() => prepareMaterial(source(' ')), /0枚/);
  assert.throws(() => prepareMaterial(source([])), /0枚/);
  assert.throws(() => prepareMaterial(source({ cards: [], questions: [question] })), /0枚/);
  assert.throws(() => prepareMaterial(source('[{"front": "hello"')), /JSON/);
  assert.throws(() => prepareMaterial(source([{front:'one'}])), /1枚目.*back/);
  assert.throws(() => prepareMaterial(source([...vocab, {front:'',back:'空'}])), /3枚目.*front/);
  assert.throws(() => prepareMaterial('日本語のみ'), /英文を1文も/);
  assert.throws(() => prepareMaterial('    '), /空/);
  assert.throws(() => prepareMaterial(JSON.stringify(vocab)), /単語カード/);
  const text = prepareMaterial(passage);
  assert.match(text.warnings.join(' '), /0枚/);
  assert.equal(text.cards.length, 0);
  const short = prepareMaterial(passage + divider + JSON.stringify(vocab));
  assert.equal(short.cards.length, 2);
  assert.match(short.warnings.join(' '), /2本目/);
});

test('legacy 12-sentence material keeps its metadata and tolerates 29 cards and recoverable punctuation', () => {
  const raw = readFileSync(new URL('../tools/fixtures/chiikawa-user-material.txt', import.meta.url), 'utf8');
  const original = prepareMaterial(raw);
  assert.equal(original.transcript.length, 12);
  assert.equal(original.cards.length, 30);
  assert.equal(original.questions.length, 0);
  assert.match(original.transcript[0].explanation, /__BACKGROUND_INFO__/);
  assert.match(original.transcript[0].explanation, /__PERSONA_PROFILE__/);
  const [text, cards, info] = raw.split(divider);
  const reduced = JSON.parse(cards).slice(0, -1);
  const repaired = prepareMaterial(['```markdown',text,'——————————',JSON.stringify(reduced).replace(/\]$/, ',]'),'----------',info,'```'].join('\r\n'));
  assert.equal(repaired.cards.length, 29);
  assert.deepEqual(repaired.transcript, original.transcript);
  assert.equal(repaired.repairs.length, 3);
  assert.match(repaired.warnings.join(' '), /確認問題/);
});

test('all four choices, the index and the explanation are validated before persistence', () => {
  const plan = q => prepareMaterial(source({ cards: vocab, questions: [question,q] }));
  assert.deepEqual(plan(question).questions[1], question);
  for (const fields of [
    {question:' '},{choices:['A','B','C']},{choices:['A','B','C','a ']},{choices:['A','B',1,'D']},
    {correctAnswerIndex:-1},{correctAnswerIndex:4},{correctAnswerIndex:1.5},{correctAnswerIndex:'2'},{explanation:{}},
  ]) assert.throws(() => plan({...question,...fields}), /2問目/);
  assert.throws(() => prepareMaterial(source({cards:vocab,questions:[]})), /確認問題が空/);
  assert.throws(() => prepareMaterial(source({cards:vocab,question:[question]})), /questions/);
  assert.deepEqual(parseQuizContent('```json\n' + JSON.stringify([question]) + '\n```'), [question]);
  assert.throws(() => parseQuizContent('some text'), /JSON/);
});

test('separate word-only data, legacy syntax and duplicate handling preserve index identity', () => {
  assert.equal(prepareMaterial('', 'visit / 訪れる\npark / 公園').cards.length, 2);
  assert.deepEqual(parseImportCards('[{"word":"cat","meaning":"猫"}]'), [{ front:'cat', back:'猫' }]);
  assert.equal(parseImportCards('🌟 visit [ヴィ]ズィット / 訪れる / 語源のヒント / We visit often.')[0].front, 'visit');
  assert.throws(() => prepareMaterial(source(vocab), 'dog / 犬'), /両方/);
  assert.throws(() => prepareMaterial('', 'dog / 犬\nbroken'), /2行目/);
  assert.throws(() => prepareMaterial('', JSON.stringify([question])), /確認問題/);
  const raw = JSON.stringify([...vocab, {front:'VISIT', back:'訪問する'}]);
  const existing = parseStoredCards(raw);
  assert.deepEqual(existing.map(card => card.id), [0, 1, 2]);
  const damaged = JSON.stringify([{},vocab[1],null,vocab[0]]);
  assert.deepEqual(parseStoredCards(damaged).map(card => [card.id,card.front]), [[1,'park'],[3,'visit']]);
  assert.deepEqual(parseStoredCards('[]'), []);
  assert.throws(() => parseImportCards('[]'), /0枚/);
  assert.throws(() => parseImportCards(damaged), /1枚目/);
  const plan = prepareMaterial(source(raw));
  assert.deepEqual(plan.cards, vocab);
  assert.match(plan.warnings.join(' '), /重複/);
  const state = { interval: 12, dueDate: 123, repetition: 3, efactor: 2.5 };
  assert.deepEqual(remapCardStats(existing, [vocab[1],vocab[0]], {1:state}), {0:state});
  assert.deepEqual(remapCardStats(existing, [{front:'park', back:'駐車する'}], {1:state}), {});
});

test('timed transcripts require real time ranges even in the optional file slot', () => {
  const timed = [{english:'We visited.',start:0,end:1.5,words:[{word:'We',start:0,end:0.4}]}];
  const plan = prepareTimedMaterial(JSON.stringify(timed), 'visit / 訪れる');
  assert.equal(plan.transcript[0].end,1.5);
  assert.equal(plan.cards.length,1);
  assert.throws(() => prepareTimedMaterial('Hello.'), /タイムスタンプ/);
  assert.throws(() => prepareTimedMaterial('[{"english":"Yes."}]'), /開始秒/);
  assert.throws(() => prepareTimedMaterial('[{"english":"Yes.","start":4,"end":3}]'), /終了秒/);
  assert.throws(() => prepareTimedMaterial('{"timestamps":[]}'), /音源/);
});

test('existing passages only accept complete matching sentence or word timings', async () => {
  const data = [
    {english:'We visited.',japanese:'訪れました。',paragraph:1,explanation:'過去形。'},
    {english:'It was cold!',japanese:'寒かったです。',paragraph:2},
  ];
  const original = jsonFile(data,'text.json');
  const sentences = [{english:'We visited',start:0,end:1.5},{english:'It was cold',start:2,end:4}];
  const read = async content => JSON.parse(await (await attachTimings(JSON.stringify(content),original)).text());
  const updated = await read(sentences);
  assert.equal(updated[1].english,data[1].english);
  assert.equal(updated[0].japanese,data[0].japanese);
  assert.equal(updated[0].explanation,data[0].explanation);
  assert.equal(updated[1].paragraph,2);
  assert.equal(updated[1].start,2);
  const timestamps = ['We','visited','.','It','was','cold!'].map((word,i)=>({word,start:i,end:i+0.7}));
  const words = await read({timestamps});
  assert.equal(words[1].start,3);
  assert.equal(words[1].end,5.7);
  assert.equal(words[0].words.length,3);
  await assert.rejects(read([]),/タイムスタンプ/);
  await assert.rejects(read(sentences.slice(1)),/一致しません/);
  await assert.rejects(read([...sentences].reverse()),/一致しません/);
  await assert.rejects(read({timestamps:[]}),/timestamps/);
  await assert.rejects(read({timestamps:timestamps.slice(1)}),/一致しません/);
  await assert.rejects(read({timestamps:[...timestamps,{word:'orphan',start:6,end:7}]}),/一致しません/);
  await assert.rejects(read({timestamps:[{word:'We',start:-1,end:0}]}),/開始・終了秒/);
  await assert.rejects(attachTimings(JSON.stringify({timestamps})),/先に本文/);
  await assert.rejects(attachTimings('bad file',original),/JSON/);
  assert.deepEqual(JSON.parse(await original.text()),data);
});

test('teacher file is reusable and allowlisted, including nested card and question properties', async () => {
  const secret = 'PRIVATE_MARKER';
  const exported = await teachingMaterial({
    id: 14, name: SAMPLE_NAME, cardStats:{0:secret}, quizBookmarks:[2], globalMemo:secret, inlineNotes:[secret],
    thumbnail:secret, mediaFile:secret, annotationFile:secret, folderId:42, sampleKey:secret,
    textFile:jsonFile(sample.transcript.map(item=>({...item,note:secret})),'text.json'),
    wordFile:jsonFile(sample.cards.map(item=>({...item,id:54,srsState:secret})),'words.json'),
    quizFile:jsonFile(sample.questions.map(item=>({...item,bookmark:secret})),'quiz.json'),
  });
  const data = JSON.stringify(exported);
  assert.ok(!data.includes(secret));
  assert.deepEqual(Object.keys(exported), ['format','version','name','transcript','cards','questions']);
  const restored = prepareMaterial(data);
  assert.equal(restored.shared, true);
  assert.equal(restored.suggestedName, SAMPLE_NAME);
  assert.deepEqual(restored.transcript, sample.transcript);
  assert.deepEqual(restored.cards, sample.cards);
  assert.deepEqual(restored.questions, sample.questions);
  assert.throws(() => prepareMaterial(JSON.stringify({...exported,version:2})), /バージョン/);
  assert.throws(() => prepareMaterial(JSON.stringify({...exported,transcript:[]})), /本文/);
  const plain = prepareMaterial(JSON.stringify({...exported,cards:[],questions:[]}));
  assert.match(plain.warnings.join(' '), /単語カード.*確認問題/);
});

test('handout text keeps key and explanations out of the student copy', () => {
  const all = { english:true, japanese:true, explanation:true, wordList:true, quiz:true, answers:true };
  const text = items => handoutText(SAMPLE_NAME, sample.transcript, sample.cards, sample.questions, items);
  const student = text(studentItems(all));
  assert.match(student, /Every night/);
  assert.match(student, /Q3\./);
  assert.doesNotMatch(student, /解答|手がかり|単語リスト|__PERSONA|__BACKGROUND/);
  assert.ok(!student.includes(sample.transcript[1].japanese));
  assert.doesNotMatch(text(answersOnly), /【確認問題】|What did Pico|単語リスト/);
  assert.match(text(answersOnly), /B\. He counted the stars\./);
  assert.ok(text(all).includes(sample.questions[2].explanation));
  assert.doesNotMatch(text(all), /__PERSONA|__BACKGROUND/);
});

test('other material types keep their original layout instead of being treated as English', () => {
  const modes = [{posts:[{}]}, {mode:'amazon',product:{},reviews:[]},
    {mode:'legend',content:[{}]}, {mode:'x_thread',main_post:{},replies:[]}];
  for (const mode of modes) {
    const plan = prepareMaterial(JSON.stringify(mode));
    assert.deepEqual(plan.other.content, mode);
    assert.equal(plan.transcript.length, 0);
  }
});
