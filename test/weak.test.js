'use strict';
// 苦手な分野だけの復習: 選ぶ問題、期限前の扱い、1日の上限、結果の表示
const test = require('node:test'), assert = require('node:assert/strict');
const { Store, progress } = require('../src/ui/store');
const { weakest, pickWeak, counts, startHTML, resultHTML } = require('../src/ui/weak');

const LOW = 'リーチへの対応', OTHER = '序盤の手作り';
const ago = n => Date.now() - n * 864e5;
function open(problems = {}) {
  const d = {};
  globalThis.localStorage = { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = String(v) } };
  const s = new Store();
  for (const [id, p] of Object.entries(problems)) s.s.problems[id] = { at: ago(0), hist: [], rat: 0, log: '[]', p: 'm1', g: 0, cat: LOW, ...p };
  return s;
}
const many = (n, name, o) => Object.fromEntries(Array.from({ length: n }, (_, i) => [name + i, o]));

test('判断が10回以上ある分野から、いちばん出来の低いものを選ぶ', () => {
  assert.equal(weakest({ [OTHER]: [10, 20], [LOW]: [10, 9], 鳴いた後の手作り: [9, 0] }).k, LOW);
  assert.equal(weakest({ [LOW]: [9, 0] }), undefined);
  assert.equal(weakest({}), undefined);
});

test('弱い分野の問題だけを10問まで、重ならずに選び、期限の来たものを先に出す', () => {
  const s = open({ ...many(12, 'early', {}), ...many(3, 'late', { at: ago(3) }), ...many(5, 'other', { cat: OTHER, at: ago(3) }), gone: { gone: 1 } });
  const ids = pickWeak(s, LOW);
  assert.equal(ids.length, 10);
  assert.equal(new Set(ids).size, 10);
  assert.ok(ids.every(id => s.s.problems[id].cat == LOW && !s.s.problems[id].gone));
  assert.deepEqual(ids.slice(0, 3).sort(), ['late0', 'late1', 'late2']);
  let x = 0;
  assert.notDeepEqual(pickWeak(s, LOW, () => x++), pickWeak(s, LOW, () => x--));     // 期限前の問題は混ざる
});

test('問題が足りなければある分だけ出し、何問あるかを先に示す', () => {
  const s = open({ ...many(3, 'a', {}), b: { cat: OTHER } });
  assert.equal(pickWeak(s, LOW).length, 3);
  assert.match(startHTML(s, LOW), /id="start-weak">苦手だけ復習 3問/);
  assert.match(startHTML(open(many(12, 'a', {})), LOW), /苦手だけ復習 10問[\s\S]*全部で12問/);
  assert.doesNotMatch(startHTML(open(), LOW), /start-weak/);
});

test('期限前に解いても、次に出る日・履歴・金塊が変わらない', () => {
  const s = open({ a: { at: ago(5), hist: [{ at: ago(1), p: 'm1', g: 3 }] } });
  const before = JSON.stringify(s.s.problems.a), due = progress(s.s.problems.a).due, { gold } = s.stats();
  assert.equal(counts(s, 'a'), false);
  assert.equal(s.answer('a', 'm2', 0), 0);       // 画面は呼ばないが、呼んでも記録されない
  assert.equal(JSON.stringify(s.s.problems.a), before);
  assert.equal(progress(s.s.problems.a).due, due);
  assert.equal(s.stats().gold, gold);
});

test('期限の来た問題はふだんの復習として数え、1日10問を超えた分は練習にする', () => {
  const s = open(many(12, 'a', { at: ago(3) }));
  for (let i = 0; i < 10; i++) { assert.equal(counts(s, 'a' + i), true); assert.equal(s.answer('a' + i, 'm1', 3), 20) }
  assert.equal(counts(s, 'a0'), false);      // 解いたので、次は期限前
  assert.equal(counts(s, 'a10'), false);     // 今日の上限
});

test('結果には正解数を出し、採点できなかった問題は分ける', () => {
  assert.match(resultHTML({ cat: LOW, ok: 7, ng: 2, skip: 1 }), /9問中 7問正解[\s\S]*1問ありました/);
  assert.doesNotMatch(resultHTML({ cat: LOW, ok: 1, ng: 0, skip: 0 }), /採点できない/);
  assert.match(resultHTML({ cat: LOW, ok: 0, ng: 0, skip: 0 }), /採点した問題はありません/);
});
