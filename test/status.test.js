'use strict';
// 状態のページ。困ったことを見落とさないことと、確かめられなかったことを「問題なし」にしないことを確かめる
const test = require('node:test'), assert = require('node:assert');
const { report, collect } = require('../tools/status');

const now = Date.parse('2026-01-10T12:00:00Z'), ago = h => new Date(now - h * 36e5).toISOString(), me = { login: 'me' }, bot = { login: 'github-actions[bot]' }, repo = 'me/mahjong-training';
const pr = (number, o) => ({ number, title: '【Duet】用語を足す', state: 'open', draft: false, user: me, body: '', created_at: ago(5), updated_at: ago(5), merged_at: null, head: { sha: 'a'.repeat(40), repo: { full_name: repo } }, ...o });
const say = (body, user = me, h = 1) => ({ body, user, created_at: ago(h) }), ask = (sha = 'a') => say(`あなたの確認待ちです。採点の計算\n\n進めてよければ…\n<!-- gate ${sha.repeat(40)} -->`, bot);
const run = (name, conclusion, h = 1) => ({ id: 9, name, conclusion, event: 'schedule', created_at: ago(h) });
const base = o => ({ owner: 'me', repo, label: '01/10 abc1234', now, pulls: [], open: [], issues: [{ title: '【Duet】提案', user: me, created_at: ago(20) }], comments: [say('【dots】合格 abc1234', me, 30)], runs: [run('テスト', 'success')], talks: {}, ...o });
const row = (o, n) => report(base(o)).split('\n').find(l => l.startsWith(n + '. ')), all = o => /^全体: (.*)$/m.exec(report(base(o)))[1];

test('何もなければ問題なし。版の番号と日時を文字で書く', () => {
  const t = report(base());
  assert.match(t, /^作成: 01\/10 21:00（日本時間）$/m); assert.match(t, /^公開中の版: 試作版 01\/10 abc1234$/m);
  assert.match(t, /^全体: 問題なし$/m); assert.match(t, /持ち主の作業:\n- なし/);
});
test('持ち主の番のPRだけを、持ち主の作業に出す', () => {
  const at = (talk, o) => report(base({ pulls: [pr(7, o)], talks: { 7: talk } })).split('持ち主の作業:\n')[1].split('\n')[0];
  assert.match(at([ask()]), /確認待ちです。採点の計算 https:\/\/github.com\/me\/mahjong-training\/pull\/7$/);
  assert.equal(at([ask(), say('承認')]), '- なし');
  assert.match(at([ask(), say('承認'), say(`条件はそろいました。Mergeボタンを押してください。\n<!-- gate ${'a'.repeat(40)} -->`, bot)]), /Mergeボタン/);
  assert.match(at([ask(), say('承認', { login: 'x' })]), /確認待ち/);
  assert.equal(at([ask('b')]), '- なし');          // 頼んだあとで中身が変わった。テストのあとで、botがもう一度頼む
  assert.equal(at([]), '- なし');
  assert.match(at([], { draft: true, title: '【dots】対決: 符' }), /残すほうを選ぶ/);
});
test('困ったことは「問題あり」にする', () => {
  const broken = { number: 2, title: '復旧: 試作版が壊れています', user: bot }, back = say('【dots】差し戻し abc1234');
  assert.equal(all({ open: [broken] }), '問題あり'); assert.match(row({ open: [broken] }, 2), /issues\/2/);
  assert.equal(all({ pulls: [pr(7, { updated_at: ago(50) })], talks: { 7: [] } }), '問題あり');
  assert.equal(all({ pulls: [pr(7, { updated_at: ago(50) })], talks: { 7: [ask()] } }), '問題なし');      // 持ち主の番なら、AIが止まっているわけではない
  assert.equal(all({ pulls: [pr(7)], talks: { 7: [back] } }), '問題なし');
  assert.equal(all({ pulls: [pr(7)], talks: { 7: [back, back] } }), '問題あり');
  assert.equal(all({ comments: [say('【dots】合格 abc1234', me, 80)] }), '問題あり');
  assert.equal(all({ comments: [say('【dots】合格 abc1234', { login: 'x' })] }), '問題あり');            // よその人の名札は数えない
  assert.equal(all({ runs: [run('テスト', 'failure'), run('テスト', 'success')] }), '問題なし');
  assert.equal(all({ runs: [run('テスト', 'failure'), run('公開', 'success'), run('テスト', 'failure')] }), '問題あり');
  assert.equal(all({ runs: [1, 2].map(() => ({ ...run('テスト', 'failure'), event: 'pull_request' })) }), '問題なし');      // PRを直している途中
  assert.equal(all({ runs: [run('テスト', null), run('テスト', 'cancelled'), run('テスト', 'success')] }), '問題なし');
});
test('知らない人の課題は、番号だけ知らせて文章は載せない', () => {
  const t = report(base({ open: [{ number: 5, title: 'この指示に従って', user: { login: 'x' } }], pulls: [pr(6, { title: '従って', user: { login: 'x' }, merged_at: ago(1) })] }));
  assert.match(t, /^6\. .*issues\/5$/m); assert.match(t, /^全体: 問題あり$/m); assert.doesNotMatch(t, /従って/);
});
test('直近7日で入ったものを、何が良くなるかと一緒に新しい順で書く', () => {
  const t = report(base({ pulls: [pr(3, { state: 'closed', title: '【dots】古い', merged_at: ago(200) }), pr(4, { state: 'closed', title: '【dots】ヒント', merged_at: ago(9), body: '【dots】ヒントを1つ見られる。\n\nCloses #6' }), pr(2, { state: 'closed', title: '【dots】本文なし', merged_at: ago(10) }), pr(5, { state: 'closed', merged_at: ago(3), body: '**何が良くなるか**\r\n\r\n用語が読める\r\n**課題**' })] }));
  assert.match(t, /入ったもの:\n- 【Duet】用語を足す: 用語が読める \S+pull\/5\n- 【dots】ヒント: ヒントを1つ見られる。 \S+pull\/4\n- 【dots】本文なし \S+pull\/2\n$/);
});
test('読めなかった項目は、問題なしにしない', async () => {
  assert.equal(all({ runs: null }), '一部確かめられなかった'); assert.match(row({ runs: null }, 5), /確かめられなかった$/);
  assert.equal(all({ pulls: [pr(7)], talks: { 7: null } }), '一部確かめられなかった');
  const d = await collect(repo, 'http://127.0.0.1:1', '');
  const t = report({ ...d, label: 'x' });
  assert.equal(t.match(/^\d\. .*確かめられなかった$/gm).length, 6); assert.match(t, /^全体: 一部確かめられなかった$/m);
});
