'use strict';
// 安定版への自動の昇格。昇格させてはいけない版が選ばれないことを、とくに確かめる
const test = require('node:test'), assert = require('node:assert'), http = require('node:http'), path = require('node:path');
const { execFile } = require('node:child_process');
const { big, candidates } = require('../tools/gate/stable');
const { STABLE_DAYS, BIG_LINES } = require('../tools/gate/config');

const now = Date.parse('2026-03-01T00:00:00Z'), ago = d => new Date(now - d * 864e5).toISOString(), sha = c => c.repeat(40);
const pr = (c, d, body = '') => ({ merge_commit_sha: sha(c), merged_at: ago(d), body });
const bug = (number, o) => ({ number, title: '不具合: 牌が隠れる', user: { login: 'me' }, state: 'open', state_reason: null, closed_at: null, ...o }), shut = (number, d, o) => bug(number, { state: 'closed', state_reason: 'completed', closed_at: ago(d), ...o });
const merged = [pr('d', 2), pr('c', 15), pr('b', 20), pr('a', 30)];
const pick = (o, days) => candidates({ owner: 'me', now, merged, issues: [], past: [], ...o }, days).map(s => s[0]).join('');

test('決めた日数がたった版だけを、新しい順に選ぶ', () => {
  assert.equal(pick(), 'cba');
  assert.equal(pick({ merged: [pr('a', STABLE_DAYS - 0.1)] }), '');
  assert.equal(pick({ merged: [pr('a', STABLE_DAYS)] }), 'a');
  assert.equal(pick({}, 0), 'dcba');
});
test('一度安定版にした版と、それより前の版は選ばない。手で前の版に戻しても、同じ版へ上げ直さない', () => {
  assert.equal(pick({ past: ['bbbbbbb'] }), 'c');
  assert.equal(pick({ past: ['ccccccc'] }), '');
  assert.equal(pick({ past: ['aaaaaaa', 'ccccccc'] }), '');        // c から a へ手で戻した
  assert.equal(pick({ past: ['aaaaaaa', 'ccccccc'] }, 0), 'd');
});
test('残っている不具合があれば選ばない。大きな変更の直前でも同じ', () => {
  assert.equal(pick({ issues: [bug(1)] }), '');
  assert.equal(pick({ issues: [bug(1)] }, 0), '');
  assert.equal(pick({ issues: [bug(1, { title: '【dots】不具合：点数が違う' })] }), '');
});
test('不具合が直る前の版は選ばない。直したPRの版からは選べる', () => {
  assert.equal(pick({ issues: [shut(1, 18)] }), 'c');
  assert.equal(pick({ issues: [shut(1, 5)] }), '');
  const fix = [pr('d', 2), pr('c', 15), pr('b', 20, '課題 Closes #1'), pr('a', 30)];
  assert.equal(pick({ merged: fix, issues: [shut(1, 19.9)] }), 'cb');       // 課題は、直したPRが入った少しあとに閉じる
  assert.equal(pick({ merged: fix, issues: [bug(1)] }), 'cb');              // まだ閉じる前
  assert.equal(pick({ merged: fix, issues: [bug(1, { state_reason: 'reopened' })] }), '');
});
test('不具合でなかったもの、要望、ほかの人の課題、PRでは止めない', () => {
  for (const i of [shut(1, 5, { state_reason: 'not_planned' }), bug(1, { title: '要望: 不具合: を減らす' }), bug(1, { title: '不具合が少ない' }), bug(1, { user: { login: 'x' } }), bug(1, { pull_request: {} })])
    assert.equal(pick({ issues: [i] }), 'cba', i.title);
});
test('大きな変更は、採点・保存形式・外部ライブラリと、src/ の行数で決める', () => {
  const f = (filename, additions = 5) => ({ filename, additions, deletions: 0, status: 'modified', patch: '+' });
  for (const n of ['src/grade.js', 'src/majiang.js', 'src/ui/store.js', 'package-lock.json']) assert.equal(big([f('src/ui/terms.js'), f(n)]), true, n);
  for (const n of ['src/ui/main.js', 'tools/status.js', 'AGENTS.md', 'test/engine.test.js']) assert.equal(big([f(n)]), false, n);
  assert.equal(big([f('src/ui/a.js', BIG_LINES - 1)]), false);
  assert.equal(big([f('src/ui/a.js', BIG_LINES - 1), f('src/ui/a.css', 1)]), true);
  assert.equal(big([f('docs/a.md', 900), f('test/a.test.js', 900)]), false);
});

/* GitHubの代わりを立てて、run.js を最初から最後まで動かす */
const HEAD = sha('d'), CHANGE = sha('e'), real = d => new Date(Date.now() - d * 864e5).toISOString();
async function gate(t, o) {
  const s = { landed: [{ ...pr('d', 0), merged_at: real(2) }, { ...pr('c', 0), merged_at: real(15) }], open: [], closed: [], history: ['安定版: 0123456 最初の一式'], published: [sha('c'), HEAD], promotions: [], files: [], pulls: [], main: 'success', ...o }, calls = [], asked = [];
  const server = http.createServer((q, r) => {
    let raw = ''; q.on('data', d => raw += d).on('end', () => {
      const url = new URL(q.url, 'http://x'), p = decodeURIComponent(url.pathname.replace('/repos/me/x', '')), is = k => url.searchParams.get(k);
      const send = (body, code = 200) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(code == 204 ? '' : JSON.stringify(body)) };
      if (q.method != 'GET') { calls.push([p, raw && JSON.parse(raw)]); return p.endsWith('/dispatches') ? send(null, 204) : send({}) }
      asked.push(p + url.search);
      if (s.fail?.(p)) return send({ message: '失敗' }, 422);
      if (p == '/commits/main') return send({ sha: HEAD });
      if (p == '/commits') return s.history ? send(s.history.map(message => ({ commit: { message } }))) : send({ message: 'ない' }, 404);
      if (p == '/actions/workflows/promote.yml/runs') return send({ workflow_runs: s.promotions });
      if (p == '/actions/workflows/main.yml/runs') return send(is('status') ? { total_count: +s.published.includes(is('head_sha')) } : { workflow_runs: [{ id: 1, status: 'completed', conclusion: s.main, created_at: new Date().toISOString() }] });
      if (p == '/actions/runs/1/jobs') return send({ jobs: [] });
      if (p == '/issues') return send(is('state') == 'open' ? s.open : s.closed);
      if (p == '/pulls') return send(is('state') == 'open' ? s.pulls : s.landed);
      if (p == '/pulls/7') return send({ title: '直す', draft: false, mergeable: true, changed_files: s.files.length, head: { ref: 'claude/x', sha: CHANGE, repo: { full_name: 'me/x' } }, base: { ref: 'main', repo: { full_name: 'me/x' } } });
      if (p == '/pulls/7/files') return send(s.files);
      if (p == '/issues/7/comments') return send([{ user: { login: 'me' }, body: '承認 eeeeeee', created_at: real(0) }]);
      if (p == `/commits/${CHANGE}/check-runs`) return send({ check_runs: [{ id: 1, status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }] });
      send([]);
    });
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); t.after(() => server.close());
  return new Promise(done => execFile(process.execPath, [path.join(__dirname, '../tools/gate/run.js')], { env: { ...process.env, GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_REPOSITORY: 'me/x', GITHUB_TOKEN: 't' } }, (e, out, err) => done({
    code: e ? 1 : 0, out, err, asked, order: calls.map(c => c[0].split('/').slice(-2).join('/')), up: calls.filter(c => c[0].includes('promote.yml')).map(c => c[1].inputs.sha[0]).join('') })));
}
const grade = [{ filename: 'src/grade.js', additions: 5, deletions: 1, status: 'modified', patch: '+' }], waiting = [{ number: 7, head: { repo: { full_name: 'me/x' } } }];

test('通し: しばらく不具合がなければ、「安定版に昇格」を動かす。公開のやり直しは昇格に任せる', async t => {
  const r = await gate(t);
  assert.equal(r.code, 0, r.err); assert.equal(r.up, 'c'); assert.deepEqual(r.order, ['promote.yml/dispatches']);
  assert.equal((await gate(t, { history: null })).up, 'c');                 // まだ一度も昇格していない
});
test('通し: 昇格させないとき', async t => {
  const none = async (o, why) => { const r = await gate(t, o); assert.equal(r.up, '', why); assert.equal(r.code, 0, why + r.err) };
  await Promise.all([
    none({ history: ['安定版: ccccccc'] }, 'もう安定版になっている'),
    none({ open: [bug(1)] }, '不具合が残っている'),
    none({ closed: [bug(1, { state: 'closed', closed_at: real(3) })] }, '不具合が最近直った'),
    none({ published: [HEAD] }, '公開に成功していない'),
    none({ main: 'failure' }, '試作版が壊れている'),
    none({ promotions: [{ status: 'in_progress', conclusion: null, created_at: real(0) }] }, '昇格の途中'),
    none({ promotions: [{ status: 'completed', conclusion: 'failure', created_at: real(0.1) }] }, '失敗したばかり'),
    none({ promotions: [{ status: 'completed', conclusion: 'success', created_at: real(0.9) }] }, '昇格は1日に1回まで'),
  ]);
  for (const conclusion of ['failure', 'success']) assert.equal((await gate(t, { promotions: [{ status: 'completed', conclusion, created_at: real(2) }] })).up, 'c');
});
test('通し: 大きな変更の直前に、いまの試作版を安定版にしてからマージする', async t => {
  const r = await gate(t, { pulls: waiting, files: grade });
  assert.equal(r.up, 'd'); assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.order.slice(-3), ['promote.yml/dispatches', '7/merge', 'main.yml/dispatches']);
  const again = o => gate(t, { pulls: waiting, files: grade, promotions: [{ status: 'completed', created_at: real(0.1), ...o }] });
  assert.equal((await again({ conclusion: 'success' })).up, 'd');          // 直前の控えは、同じ日に昇格があっても取る
  assert.equal((await again({ status: 'in_progress', conclusion: null })).up, '');
  const small = await gate(t, { pulls: waiting, files: [{ ...grade[0], filename: 'src/ui/main.js' }] });
  assert.equal(small.up, ''); assert.ok(small.order.includes('7/merge'));
});
test('通し: 控えを取れなくても、マージは止めない', async t => {
  const bad = await gate(t, { pulls: waiting, files: grade, open: [bug(1)] });
  assert.equal(bad.up, ''); assert.ok(bad.order.includes('7/merge'));
  const down = await gate(t, { pulls: waiting, files: grade, fail: p => p == '/commits' });
  assert.equal(down.up, ''); assert.ok(down.order.includes('7/merge')); assert.match(down.out, /^::error::安定版: /m);
});
