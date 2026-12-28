'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
require('../src/majiang');
const { replay } = require('../src/position');
const { analyze, grade, tileName } = require('../src/grade');
const { prompt } = require('../src/ui/coach');
const { askHTML } = require('../src/ui/review');
const { KINDS, kindOf, newDraft } = require('../src/ui/ask');

const reason = kindOf('reason'), question = kindOf('question');
const player = replay([{ qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: 'z7', shoupai: ['m24p234567s567z22', '', '', ''] } }, { zimo: { l: 0, p: 'm5' } }], { id: 0, qijia: 0, len: 0 });
const a = analyze(player), r = grade(a, 'm2');
const ask = (kind, text) => prompt(player, a, r, kind, text);
const facts = s => { const m = /局面: [\s\S]*参考\(CPU.*/.exec(s); assert.ok(m); return m[0] };

test('聞き方ごとに頼む文が変わり、渡す局面と計算結果は同じ', () => {
  const A = ask(reason, 'あいうえお'), B = ask(question, 'あいうえお');
  assert.equal(facts(A), facts(B));
  assert.ok(A.includes('添削してください') && A.includes('打った人が書いた理由: あいうえお'));
  assert.ok(B.includes('質問に答えてください') && B.includes('打った人の質問: あいうえお'));
});

test('質問は「切った理由」として渡さず、計算していない数字を作らないよう頼む', () => {
  const s = ask(question, 'ここでリーチが来ていたら？');
  assert.ok(!s.includes('理由:') && !s.includes('添削') && !s.includes('切った理由'));
  assert.ok(s.includes('数字を作らないでください') && s.includes('正解と言い切らず'));
});

test('受け入れの牌の名前と枚数を、計算の結果から渡す', () => {
  const c = a.cands.find(c => c.p == 'm2');
  assert.deepEqual(c.tiles.map(t => t.p), ['m3', 'm6']);
  assert.ok(ask(question, 'x').includes(`受け入れ${c.n}枚（${c.tiles.map(t => `${tileName(t.p)}${t.n}枚`).join('、')}）`));
});

test('理由は空でも頼めて、質問は空のときの案内がある', () => {
  assert.ok(!reason.need && question.need);
  assert.ok(ask(reason, '  ').includes('(書かれていない。'));
});

test('知らない聞き方が保存されていたら、理由に戻る', () => {
  assert.equal(kindOf(undefined), KINDS[0]);
  assert.equal(kindOf('なくなった聞き方'), reason);
});

test('理由と質問の書きかけと返事は、別々に出る', () => {
  const d = newDraft();
  Object.assign(d.text, { reason: '理由の文', question: '質問の<b>' }); d.out.reason = '添削の文';
  const A = askHTML(d, reason, '題', true), B = askHTML(d, question, '題', true);
  assert.ok(A.includes('>理由の文</textarea>') && A.includes('添削の文') && !A.includes('質問の'));
  assert.ok(B.includes('>質問の&lt;b&gt;</textarea>') && !B.includes('添削の文') && !B.includes('理由の文'));
  assert.ok(B.includes('value="question" selected') && B.includes(question.example));
});

test('Claudeを使えないページでは聞き方を選ばせず、理由の欄だけを出す', () => {
  const s = askHTML(newDraft(), reason, '題', false);
  assert.ok(!s.includes('<select') && !s.includes('ask-coach') && s.includes('aria-label="切った理由"'));
});
