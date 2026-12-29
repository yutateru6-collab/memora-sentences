import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const base = new URL(process.env.APP_URL || 'http://127.0.0.1:3000');
if (!['localhost','127.0.0.1','[::1]'].includes(base.hostname)) {
  throw new Error('Use a local server. This test sets review history in an isolated browser database.');
}
const artifacts = process.env.LEARNING_QA_DIR || 'qa-artifacts/learning';
await mkdir(artifacts, { recursive: true });

const cards = [
  { front: 'contrast', back: '対比' }, { front: 'contribute', back: '貢献する' },
  { front: 'change', back: '変化' }, { front: 'study', back: '勉強する' },
];
const question = {
  question: 'What do we contribute to?',
  choices: ['Change.', 'Rain.', 'Silence.', 'A book.'],
  correctAnswerIndex: 0, explanation: '第1段落の contribute to change が根拠です。',
};
const raw = (values = cards, questions = [question]) => [
  '【段落】', 'We contribute to change.', '私たちは変化に貢献します。', '[解説] contribute to は「〜に貢献する」。',
  '【段落】', 'We contributed yesterday.', '昨日も貢献しました。', '[解説] contributed は過去形です。',
  'A contribution can help.', '貢献は役に立ちます。', '[解説] A contribution が主語です。',
  '----------', JSON.stringify({ cards: values, questions }), '----------', '背景知識',
].join('\n');

// Read both old File records and the serialized text format used on mobile.
async function materials(page, mutation) {
  return page.evaluate(async input => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('AudioSyncReaderDB', 2);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const records = await new Promise((resolve, reject) => {
      const tx = db.transaction('materials', input ? 'readwrite' : 'readonly');
      const store = tx.objectStore('materials');
      const req = store.getAll();
      req.onsuccess = () => {
        if (!input) return;
        const record = req.result[input.index || 0];
        if (!record) { tx.abort(); return; }
        Object.assign(record, input.patch);
        store.put(record);
      };
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
    const unpack = async value => value ? JSON.parse(value.__memoraTextFile ? value.text : await value.text()) : [];
    return Promise.all(records.map(async r => ({
      id:r.id, name:r.name, stats:r.cardStats || {}, sample:r.sampleKey, bookmarks:r.quizBookmarks || [],
      cards:await unpack(r.wordFile), questions:await unpack(r.quizFile), transcript:await unpack(r.textFile),
    })));
  }, mutation);
}

const day = 86_400_000;
const stat = (interval, offset) => ({
  interval, efactor:2.5, repetition:interval === 1 ? 1 : 3, dueDate:Date.now() + offset * day,
});

async function exercise(engine, width, height) {
  const label = `${engine.name()}-${width}`;
  const browser = await engine.launch();
  const context = await browser.newContext({
    locale:'ja-JP', viewport:{width,height}, isMobile:width < 700, hasTouch:width < 700, acceptDownloads:true,
  });
  const issues = [];
  // Do not navigate to an AI or send prompts, even if a URL is accidentally clicked.
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === base.origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ status:200, contentType:'text/css', body:'' });
    issues.push(`Outgoing request ${url.origin}`);
    return route.abort();
  });
  await context.addInitScript(() => {
    window.copiedText = '';
    Object.defineProperty(navigator, 'clipboard', { configurable:true, value:{
      writeText: async text => {
        if (window.denyCopy) throw new Error('copy blocked for test');
        window.copiedText = text;
      },
    }});
    document.execCommand = () => false;
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', err => issues.push(err.message));
  page.on('dialog', async dialog => { issues.push(dialog.message()); await dialog.dismiss(); });
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
  const section = selector => page.locator(selector);
  const see = text => page.getByText(text, { exact:true }).first().waitFor();
  const click = name => button(name).click();
  const bodyText = () => page.locator('body').innerText();
  const shot = async (name, fullPage = false) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 1, `${label}/${name} overflow ${overflow}px`);
    await page.screenshot({ path:`${artifacts}/${label}-${name}.png`, fullPage, animations:'disabled', timeout:30000 });
  };
  const mark = text => console.log(`${label} ✓ ${text}`);
  const home = async () => {
    await page.goto(base.href, { waitUntil:'domcontentloaded' });
    await section('.readon-sample:enabled').waitFor();
  };
  const importer = async () => {
    await page.getByTestId('create-import').click();
    await section('#add-material-data').waitFor();
  };
  const paste = async text => {
    const field = section('#add-material-data');
    await field.focus();
    await field.evaluate((node, text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      node.dispatchEvent(new ClipboardEvent('paste', { bubbles:true, cancelable:true, clipboardData:data }));
    }, text);
    await page.getByTestId('material-paste-preview').waitFor();
  };
  const submit = button('教材として取り込む');
  const modal = page.getByTestId('material-paste-preview');
  const checkWord = async (word, meaning, lemma) => {
    await section('[id^="pacer-word-"]').filter({hasText:new RegExp(`^${word}$`,'i')}).first().click();
    const popup = page.getByRole('dialog', { name:/の単語情報/ });
    await popup.waitFor();
    const text = await popup.innerText();
    assert.ok(text.includes(meaning), text);
    if (lemma) assert.ok(text.includes(`原形 ${lemma}`), text);
    assert.ok(!text.includes('対比'));
    await shot(`word-${word}`);
    if (width < 640) await click('単語情報を閉じる');
    else await page.mouse.click(4,300);
    await popup.waitFor({state:'hidden'});
  };
  const library = async () => {
    await home();
    await click('教材一覧');
    await see('教材ライブラリ');
  };

  try {
    await home();
    assert.equal((await materials(page)).length, 0);
    await shot('home',true);
    await click(/今日の復習.*0枚/);
    await page.getByText(/今は復習の時間/).waitFor();
    await click(/今日の復習.*0枚/);
    await page.getByTestId('create-topic').fill('星の明るさ');
    await page.getByTestId('create-level').selectOption('CEFR A2');
    for (const [words, count, quizzes] of [['100',6,2],['200',10,3],['400',20,4],['600',30,5]]) {
      await page.getByTestId('create-length').selectOption(words);
      await page.getByTestId('create-copy').click();
      const prompt = await page.evaluate(() => window.copiedText);
      for (const expected of ['星の明るさ','CEFR A2',`約${words}語`,`約${count}枚`,`4択問題を${quizzes}問`,'correctAnswerIndex']) {
        assert.ok(prompt.includes(expected), expected);
      }
    }
    await page.getByTestId('create-open-ai-studio').click();
    for (const [key, target] of [['gemini','https://gemini.google.com/app'],['chatgpt','https://chatgpt.com/'],['claude','https://claude.ai/new']]) {
      const link = page.getByTestId(`create-ai-${key}`);
      assert.equal(await link.getAttribute('href'), target);
      assert.equal(await link.getAttribute('target'), '_blank');
      assert.match(await link.getAttribute('rel'), /noreferrer/);
    }
    await shot('ai',true);
    await click('AI選択を閉じる');
    await page.evaluate(() => { window.denyCopy = true; });
    await page.getByTestId('create-copy').click();
    const manual = page.getByLabel('手動コピー用の指示文');
    await manual.waitFor();
    assert.equal(await manual.inputValue(), await page.evaluate(() => window.copiedText));
    await shot('manual-copy',true);
    mark('home, four lengths, level, AI links and clipboard fallback');

    const prompt = await manual.inputValue();
    await importer();
    for (const [input, expected] of [
      [prompt,/作成用の指示文/], [raw().replaceAll('----------','---'),/ハイフン10個/],
      [raw([]),/0枚/], [raw(cards,[{...question,correctAnswerIndex:4}]),/正解番号/],
      [raw(cards,[{...question,choices:['A','B','C','C']}]),/重複/],
    ]) {
      await paste(input);
      assert.match(await modal.getByRole('alert').innerText(), expected);
      assert.ok(await submit.isDisabled());
      assert.equal((await materials(page)).length, 0);
      if (input.includes('\n---\n')) await shot('delimiter-error');
      await click('貼り直す');
    }
    await paste('We can read this.\nこの文を読めます。');
    assert.ok(await submit.isDisabled());
    await page.getByRole('checkbox',{name:/本文だけ/}).check();
    assert.ok(await submit.isEnabled());
    await click('貼り直す');
    await paste(raw());
    assert.match(await modal.innerText(), /3文・4枚・1問/);
    await shot('valid-import');
    await section('#add-material-name').fill('復習テスト');
    await section('#add-material-name').blur();
    await submit.click();
    await section('#sentence-2').waitFor();
    assert.match(await bodyText(),/本文3文・単語4枚・確認問題1問/);
    const imported = (await materials(page))[0];
    assert.equal(imported.name,'復習テスト');
    assert.deepEqual(imported.cards,cards);
    assert.deepEqual(imported.questions,[question]);
    mark('rejected inputs, explicit text-only consent and atomic import');

    await checkWord('contribute','貢献する');
    await checkWord('contributed','貢献する','contribute');
    assert.equal(await section('#pacer-word-8').getAttribute('data-word-card'),null);
    await click('段落で読む');
    assert.equal(await section('.memora-reader-sentence').count(),2);
    assert.equal(await section('#pacer-word-5').getAttribute('data-word-card'),'contribute');
    assert.match(await section('#paragraph-1').textContent(),/We contributed yesterday\. A contribution can help\./);
    await checkWord('contributed','貢献する','contribute');
    await section('.memora-reader-complete').getByRole('button',{name:'確認問題を解く'}).click();
    await see(question.question);
    await section('.readon-question button').filter({hasText:'Rain.'}).click();
    await see('正解は A です');
    await see(question.explanation);
    await click(/復習する/);
    await section('.readon-question button').filter({hasText:'Change.'}).click();
    await see('正解！');
    await click('本文を読む');
    await section('#sentence-2').waitFor();
    assert.deepEqual((await materials(page))[0].bookmarks,[0]);
    mark('exact word, inflection, paragraphs, quiz, saved bookmark and retry');
    await click('教材ライブラリに戻る');
    await click('4択ゲーム');
    const play = async (wordIndex, correct) => {
      const {front, back} = cards[wordIndex];
      await page.getByRole('heading', { name:front, exact:true }).waitFor();
      const choices = section('.readon-game main button');
      const meanings = await choices.allTextContents();
      assert.equal(new Set(meanings).size,4);
      assert.ok(meanings.includes(back));
      if (wordIndex === 0) await shot('game-question');
      await click(correct ? back : meanings.find(value => value !== back));
      assert.equal(await section('.readon-game main button:disabled').count(),4);
    };
    for (let i = 0; i < cards.length; ++i) await play(i, i !== 1);
    await see('4問中 3問正解');
    assert.deepEqual(await section('.readon-game-result dt').allTextContents(), ['contribute']);
    await shot('game-result');
    await click('間違えた1語だけ再挑戦');
    await see('1 / 1');
    await play(1, true);
    await see('1問中 1問正解');
    await see('全問正解！');
    assert.equal(await section('.readon-game main button').count(),0);
    await click('全問でもう一度');
    await see('1 / 4');
    await click('← 戻る');
    await see('教材ライブラリ');
    mark('finite 4-choice round, score, wrong-only round, full restart and return');

    const future = stat(1, 1);
    const history = stat(12, -1);
    await materials(page,{patch:{cardStats:{0:future,2:history}, globalMemo:'PRIVATE_MARKER',inlineNotes:[]}});
    await home();
    await click(/今日の復習.*1枚/);
    await see('change');
    await click('答えを表示');
    await see('変化');
    await see('30日後');
    await shot('review-filtered');
    const before = Date.now();
    await click(/できた/);
    await see('今日の復習、おわり！');
    const updated = (await materials(page))[0].stats;
    assert.deepEqual(updated[0],future);
    assert.equal(updated[2].interval,30);
    assert.equal(updated[2].repetition,4);
    assert.ok(updated[2].dueDate >= before + 30 * day - 100 && updated[2].dueDate <= Date.now() + 30 * day + 100);
    assert.deepEqual(Object.keys(updated),['0','2']);
    await home();
    await button(/今日の復習.*0枚/).waitFor();
    await click('教材一覧');
    await click('単語');
    await see('contribute');
    await click('答えを表示');
    for (const text of ['今すぐ','1日後','3日後','7日後']) await see(text);
    await shot('review-initial');
    await click(/もう一度/);
    await see('もう一度挑戦');
    await see('contribute');
    assert.equal((await materials(page))[0].stats[1].interval,0);
    await home();
    await click(/今日の復習.*1枚/);
    await see('contribute');
    await click('答えを表示');
    await click(/もう一度/);
    await see('もう一度挑戦');
    await button('答えを表示').waitFor();
    await see('contribute');
    assert.equal(await section('.memora-flashcard-complete').count(),0);
    await shot('again');
    await click('答えを表示');
    await click(/できた/);
    await see('今日の復習、おわり！');
    assert.equal((await materials(page))[0].stats[1].interval,3);
    mark('original card ID, 12→30 days, 0/1/3/7 days, immediate repeat, single-card repeat after reload');

    await library();
    await section('.readon-share summary').click();
    const downloadEvent = page.waitForEvent('download');
    await click('共有用ファイルを保存');
    const download = await downloadEvent;
    const fileName = download.suggestedFilename();
    assert.match(fileName, /\.readon\.json$/);
    const data = await readFile(await download.path());
    const exported = JSON.parse(data.toString());
    assert.deepEqual(exported.cards,cards);
    assert.deepEqual(exported.questions,[question]);
    assert.doesNotMatch(data.toString(), /PRIVATE_MARKER|cardStats|quizBookmarks|inlineNotes|sourceMaterialId/);
    await home();
    await importer();
    await page.getByLabel('教材ファイル').setInputFiles({name:fileName, mimeType:'application/json',buffer:data});
    await modal.waitFor();
    assert.match(await modal.innerText(), /3文・4枚・1問/);
    await submit.click();
    await section('#sentence-2').waitFor();
    const saved = await materials(page);
    assert.equal(saved.length,2);
    assert.deepEqual(saved[1].questions,[question]);
    assert.deepEqual(saved[1].stats,{});
    assert.deepEqual(saved[1].bookmarks,[]);
    assert.equal(saved[1].name,imported.name);
    assert.deepEqual(saved[1].transcript,imported.transcript);
    mark('actual .readon.json download and re-import, no personal history');

    await home();
    await click(/サンプルを読む/);
    await section('#sentence-8').waitFor();
    assert.match(await bodyText(),/100語・3段落/);
    await click('段落で読む');
    assert.equal(await section('.memora-reader-sentence').count(),3);
    await shot('sample-paragraph');
    await checkWord('counted','数えた','count');
    if (width < 700) await page.getByTitle('日本語訳を表示').first().click();
    else await page.getByTitle('日本語訳の表示/非表示').first().click();
    await section('#sentence-jp-8').waitFor();
    await click('一文ずつ');
    assert.equal(await section('.memora-reader-sentence').count(),9);
    await home();
    await click(/サンプルをもう一度読む/);
    await section('#sentence-8').waitFor();
    const afterSample = await materials(page);
    assert.equal(afterSample.length,3);
    assert.equal(afterSample.filter(item => item.sample).length,1);
    assert.deepEqual([afterSample[2].cards.length,afterSample[2].questions.length],[8,3]);
    mark('sample, paragraph and translation toggle, lemma and duplicate prevention');

    if (width < 700) { await click('その他の機能を開く'); await click('PDF'); }
    else await page.getByTitle('教材PDF印刷・B5対訳出力').click();
    await section('.handout-question').first().waitFor({ state:'attached' });
    await shot('print-settings');
    const paper = section('#textbook-print-area');
    await page.emulateMedia({media:'print'});
    await paper.waitFor();
    const printStyles = await paper.evaluate(element => {
      const colors = [];
      while (element) {
        const style = getComputedStyle(element);
        colors.push([style.backgroundColor, style.backgroundImage]);
        element = element.parentElement;
      }
      return colors;
    });
    for (const style of printStyles) assert.deepEqual(style,['rgb(255, 255, 255)','none']);
    assert.ok(!await section('.print-options').isVisible());
    await page.emulateMedia({media:'screen'});
    for (const [preset, count, keys] of [['生徒用（英文＋問題）',3,0], ['解答・解説のみ',0,3], ['すべて（解答は別ページ）',3,3]]) {
      await click(preset);
      assert.equal(await paper.locator('.handout-question').count(),count);
      assert.equal(await paper.locator('.handout-answer').count(),keys);
      assert.equal(await paper.locator('.handout-new-page').count(),count && keys ? 1 : 0);
      await click('選んだ項目をコピー');
      const copy = await page.evaluate(() => window.copiedText);
      assert.equal(copy.includes('【解答・解説】'),keys > 0);
      assert.equal(copy.includes('【確認問題】'),count > 0);
      if (width < 700) {
        await click('プレビュー');
        await paper.waitFor();
        await shot(`paper-${count}-${keys}`);
        await click('設定に戻る');
      }
    }
    await click('閉じる');
    await section('.memora-reader-complete button').last().click();
    await see('Question 3');
    assert.equal(await section('.readon-question').count(),3);
    await shot('sample-quiz');
    mark('PDF presets and text copy, direct 3-question sample quiz');

    // Two due cards share their index but belong to different materials.
    await materials(page,{index:0,patch:{cardStats:{0:future,2:history}}});
    await materials(page,{index:2,patch:{cardStats:{2:stat(8,-1)}}});
    await home();
    await click(/今日の復習.*2枚/);
    const originals = new Set();
    for (let i=0; i<2; i++) {
      await button('答えを表示').waitFor();
      const front = (await section('.memora-flashcard-card').innerText()).trim();
      assert.ok(front === 'change' || front === 'missing',front);
      originals.add(front);
      await click('答えを表示');
      await see(front === 'change' ? '30日後' : '20日後');
      await click(/できた/);
    }
    await see('今日の復習、おわり！');
    assert.equal(originals.size,2);
    const graded = await materials(page);
    assert.deepEqual(graded[0].stats[0],future);
    assert.equal(graded[0].stats[2].interval,30);
    assert.equal(graded[2].stats[2].interval,20);
    mark('same ID across materials keeps separate history');

    await home();
    await importer();
    await paste(raw(cards.slice(0,3)));
    await section('#add-material-name').fill('3語の教材');
    await section('#add-material-name').blur();
    await submit.click();
    await section('#sentence-2').waitFor();
    await click('教材ライブラリに戻る');
    await section('article.memora-material-card').filter({hasText:'3語の教材'}).getByRole('button',{name:'4択ゲーム'}).click();
    await page.getByText(/4種類の意味が必要/).waitFor();
    mark('too few choices gives a clear message');

    // Library attachments should be held to the same standard as new imports.
    await materials(page,{ index:3, patch:{cardStats:{2:history}} });
    await library();
    const shortDeck = section('article.memora-material-card').filter({hasText:'3語の教材'});
    const file = data => ({name:'data.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))});
    const replaceWords = async data => {
      await shortDeck.getByTitle('単語追加').click();
      await shortDeck.getByLabel('単語ファイル').setInputFiles(file(data));
    };
    await replaceWords([]);
    await shortDeck.getByRole('alert').filter({hasText:'0枚'}).waitFor();
    assert.equal((await materials(page))[3].cards.length,3);
    await replaceWords([cards[2],cards[0]]);
    await see('単語カードを2枚保存しました');
    const revised = (await materials(page))[3];
    assert.deepEqual(revised.cards,[cards[2],cards[0]]);
    assert.deepEqual(revised.stats,{0:history});
    await shortDeck.getByTitle('音源・テキスト追加').click();
    await shortDeck.getByLabel('音源またはタイムスタンプ').setInputFiles(file([]));
    await shortDeck.getByRole('alert').filter({hasText:'タイムスタンプ'}).waitFor();
    await shortDeck.getByTitle('音源・テキスト追加').click();
    await shortDeck.getByRole('button',{name:'貼付'}).click();
    const timing = page.getByLabel('追加するタイムスタンプ');
    await timing.fill(JSON.stringify([{english:'Something else.',start:0,end:2}]));
    await click('保存');
    await page.getByRole('alert').filter({hasText:'一致しません'}).waitFor();
    assert.deepEqual((await materials(page))[3],revised);
    const timings = revised.transcript.map(({english},i) => ({english,start:3*i,end:3*i+2}));
    await timing.fill(JSON.stringify(timings));
    await click('保存');
    await section('#sentence-2').waitFor();
    const timed = (await materials(page))[3];
    assert.equal(timed.transcript[2].end,8);
    assert.equal(timed.transcript[1].paragraph,2);
    assert.equal(timed.transcript[0].explanation,revised.transcript[0].explanation);
    assert.deepEqual(timed.stats,revised.stats);
    mark('replacement cards keep their history and mismatched timestamps cannot replace a passage');

    await home();
    await importer();
    await paste(raw().replace(JSON.stringify({cards,questions:[question]}),JSON.stringify(cards)));
    await modal.getByText(/確認問題はありません/).waitFor();
    await submit.click();
    await section('#sentence-2').waitFor();
    await section('.memora-reader-complete button').last().click();
    const quizModal = page.getByRole('dialog',{name:'確認問題を作る'});
    await quizModal.waitFor();
    await click('確認問題の指示をコピー');
    assert.match(await page.evaluate(() => window.copiedText),/We contribute to change\./);
    await section('#quiz-paste').fill(JSON.stringify([{...question,correctAnswerIndex:4}]));
    await quizModal.getByRole('alert').filter({hasText:'0〜3'}).waitFor();
    assert.equal(await button('保存して解く').isEnabled(), false);
    await shot('add-quiz-error');
    await section('#quiz-paste').fill(JSON.stringify([question]));
    await click('保存して解く');
    await see('Question 1');
    await click(/問題を追加/);
    const another = {...question,question:'Which word is mentioned?'};
    await section('#quiz-paste').fill(JSON.stringify([another]));
    await click('追加して保存');
    await see('Question 2');
    assert.deepEqual((await materials(page)).at(-1).questions,[question,another]);
    mark('old vocabulary-only format, create a quiz, reject invalid answer indices, append questions');

    await home();
    await click(/その他の教材をつくる/);
    await click(/好きな内容の長文/);
    await section('#custom-reading-level').selectOption('CEFR B1');
    await section('#custom-reading-length').selectOption('100');
    await page.getByTestId('custom-reading-copy').click();
    const detailed = await page.evaluate(() => window.copiedText);
    for (const item of ['CEFR B1','約100語','約6枚','4択問題を2問','2段落','correctAnswerIndex']) {
      assert.ok(detailed.includes(item),item);
    }
    assert.ok(!detailed.includes('その英検レベル'));
    assert.equal(await section('.readon-detail-actions a').count(),4);
    await page.evaluate(() => { window.denyCopy = true; });
    await page.getByTestId('custom-reading-copy').click();
    assert.equal(await page.getByLabel('長文作成の指示文').inputValue(),detailed);
    await shot('detail-copy');
    await click('③ 回答を取り込む');
    await paste(detailed);
    assert.match(await modal.getByRole('alert').innerText(),/作成用の指示文/);
    await click('貼り直す');
    await paste('It was cold.\n寒い日でした。');
    assert.ok(await submit.isDisabled());
    await page.getByRole('checkbox',{name:/本文だけ/}).check();
    await submit.click();
    await section('#sentence-0').waitFor();
    await see('保存しました　本文1文・単語0枚・確認問題0問');
    const textOnly = (await materials(page)).at(-1);
    assert.equal(textOnly.transcript.length,1);
    assert.ok(!textOnly.cards.length && !textOnly.questions.length);
    mark('advanced level instructions, copy fallback and explicit text-only save');

    assert.deepEqual(issues,[]);
  } catch (error) {
    console.error(`${label} failed`, error.message.slice(0,750), issues);
    await page.screenshot({path:`${artifacts}/${label}-failure.png`, animations:'disabled'}).catch(()=>{});
    await writeFile(`${artifacts}/${label}-failure.txt`, (await bodyText()).slice(0,1400));
    throw error;
  } finally {
    await browser.close();
  }
}

const targets = [[chromium,390,844], [webkit,393,852], [chromium,1366,880], [chromium,320,568]];
for (const [engine,width,height] of targets) {
  if (process.env.QA_WIDTH && Number(process.env.QA_WIDTH) !== width) continue;
  await exercise(engine, width, height);
}
