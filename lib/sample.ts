export const SAMPLE_KEY = 'pico-night-1';
export const SAMPLE_NAME = 'ピコと消えた星';

const cards = [
  { front: 'counted', lemma: 'count', back: '数えた', pronunciation: '[カウ]ンティド', memo: '【語源・雑学】count は「数える」。count on 人 には「人を頼りにする」という別の意味もあります。\n【覚え方】星をひとつずつ指で数えるピコを思い出そう。\n【例文】I counted ten birds.' },
  { front: 'roof', lemma: 'roof', back: '屋根', pronunciation: '[ルー]フ', memo: '【語源・雑学】roof は家の外側の「屋根」。室内から見上げる「天井」は ceiling です。\n【覚え方】屋根の上のピコを on the roof と声に出そう。\n【例文】A cat was sleeping on the roof.' },
  { front: 'missing', lemma: 'missing', back: '見当たらない', pronunciation: '[ミ]シング', memo: '【語源・雑学】be missing は「あるはずのものが見当たらない」という状態を表します。\n【覚え方】空の星が一つだけ抜けている場面と結び付けよう。\n【例文】One page is missing.' },
  { front: 'instead', lemma: 'instead', back: 'その代わりに', pronunciation: 'イン[ステ]ッド', memo: '【語源・雑学】instead は「その代わりに」。文の末尾でも使えます。\n【覚え方】明るくする代わりに暗くしたピコの行動を思い浮かべよう。\n【例文】We stayed home instead.' },
  { front: 'covered', lemma: 'cover', back: '覆った', pronunciation: '[カ]ヴァード', memo: '【語源・雑学】cover は動詞の「覆う」に加え、本の「表紙」を指す名詞にもなります。\n【覚え方】ランプを帽子で覆う動きを cover A with B と覚えよう。\n【例文】I covered the box with a towel.' },
  { front: 'appeared', lemma: 'appear', back: '現れた', pronunciation: 'ア[ピア]ード', memo: '【語源・雑学】appear は「現れる」。反対の意味を表す dis- を付けると disappear「消える」になります。\n【覚え方】暗い空に星が一つずつ現れるところを想像しよう。\n【例文】A rainbow appeared in the sky.' },
  { front: 'bright', lemma: 'bright', back: '明るい', pronunciation: 'ブ[ライ]ト', memo: '【語源・雑学】bright は光が「明るい」ときにも、人が「頭の良い」ときにも使います。\n【覚え方】まぶしいランプを見て too bright と言う場面で覚えよう。\n【例文】The screen is too bright for me.' },
  { front: 'shone', lemma: 'shine', back: '光った、照らした', pronunciation: '[ショ]ン', memo: '【語源・雑学】shone は shine の過去形・過去分詞。主語が光を出すときによく使います。\n【覚え方】本だけを照らした光を思い出し、shone on と続けよう。\n【例文】The moon shone over the sea.' },
];

const questions = [
  {
    question: 'What did Pico usually do on the roof?',
    choices: ['He looked for his lamp.', 'He counted the stars.', 'He played with a ball.', 'He drew a map.'],
    correctAnswerIndex: 1,
    explanation: '第1段落の Every night と counted the stars が手がかりです。ピコは毎晩、屋根で星を数えていました。',
  },
  {
    question: 'Why did Pico cover the lamp?',
    choices: ['He wanted to fix it.', 'He wanted to keep it dry.', 'He needed to read a book.', 'He wanted to see the sky in the dark.'],
    correctAnswerIndex: 3,
    explanation: '第2段落でピコは明かりを覆い、目が暗さに慣れるのを待ちます。星を見つけるために、周りを暗くしたのです。',
  },
  {
    question: 'What changed at the end of the story?',
    choices: ['The lamp lit only the book.', 'A new star appeared in the sky.', 'Pico stopped reading at night.', 'Pico moved his library.'],
    correctAnswerIndex: 0,
    explanation: '最後の文の only on his book が決め手です。星は新しく生まれたのではなく、見えなかっただけでした。',
  },
];

export const sampleSource = `【解説担当】
名前: ひなた
役割: やさしく導く高校教師
性格: やさしくて、まなびを楽しませてくれる！

【段落】
Every night, a little dinosaur named Pico counted the stars from the roof of his library.
毎晩、ピコという小さな恐竜は、自分の図書館の屋根から星を数えていました。
[解説] ひなた（やさしく導く高校教師）: 主語は a little dinosaur、動詞は counted だよ。named Pico は恐竜の名前を後ろから説明しているね。
One night, his favorite star was missing.
ある晩、ピコのお気に入りの星が見当たりませんでした。
[解説] ひなた（やさしく導く高校教師）: Every night から One night に変わったね。いつもと違う出来事の始まりだよ。

【段落】
Pico turned up his lamp to look for it, but he saw even fewer stars.
ピコはその星を探そうとランプを明るくしましたが、見える星はさらに少なくなりました。
[解説] ひなた（やさしく導く高校教師）: turn up はここでは「明るくする」。even は比較級 fewer を強めて「さらに少ない」となるよ。
So he tried something different instead.
そこでピコは、代わりに別のことを試しました。
[解説] ひなた（やさしく導く高校教師）: something different のように、something を説明する形容詞は後ろに置くよ。何を思いついたのかな？
He covered the lamp with his hat and waited for his eyes to get used to the dark.
ピコは帽子でランプを覆い、目が暗さに慣れるのを待ちました。
[解説] ひなた（やさしく導く高校教師）: covered と waited の主語はどちらも He。wait for A to ... は「Aが…するのを待つ」という形だよ。

【段落】
One by one, the stars appeared again.
一つ、また一つと、星が再び見えてきました。
[解説] ひなた（やさしく導く高校教師）: One by one には、星が少しずつ見えてくる様子が表れているね。
His favorite star was still there, just above the moon.
お気に入りの星は、月のすぐ上にちゃんとありました。
[解説] ひなた（やさしく導く高校教師）: still は「まだ、引き続き」。星そのものが消えたわけではなかったんだね。
The lamp had been too bright.
ランプが明るすぎたのです。
[解説] ひなた（やさしく導く高校教師）: had been は過去完了形。星を見つけた時点よりも前のランプの状態を振り返っているよ。
After that, when Pico read on the roof, his lamp shone only on his book.
それからピコが屋根で本を読むときは、ランプの光が本にだけ当たるようにしました。
[解説] ひなた（やさしく導く高校教師）: when の部分は「いつ」の説明だよ。主節の主語は his lamp、動詞は shine の過去形 shone。これで本も星も楽しめるね。
----------
${JSON.stringify({ cards, questions }, null, 2)}
----------
明るい場所から暗い場所へ移ると、初めは何も見えなくても、しばらくすると周囲が見えてきます。これを「暗順応」と呼びます。近くの明るい光が目に入ると、暗い星の光を見分けにくくなります。ピコは本を照らす方向を工夫して、星を見る楽しみも残しました。実際に星を見るときは、安全な地上で、足元の明るさも確保しましょう。`;
