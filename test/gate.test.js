'use strict';
// 自動マージの条件。通してはいけないものが通らないことを、とくに確かめる
const test = require('node:test'), assert = require('node:assert'), http = require('node:http'), path = require('node:path');
const { execFile } = require('node:child_process');
const { decide, guards, tag, verdict } = require('../tools/gate/decide');
const config = require('../tools/gate/config');

const SHA = 'abc1234def5678900000000000000000000000aa';
const OLD = '9999999def5678900000000000000000000000bb', BOT = 'github-actions[bot]';
const say = (body, login = 'me') => ({ login, body }), ask = sha => say(`あなたの確認待ちです。\n<!-- gate ${sha} -->`, BOT);
const file = (filename, o) => ({ filename, status: 'modified', additions: 5, deletions: 1, patch: '+x', ...o });
const pr = o => ({ title: '【Duet】用語を足す', branch: 'claude/terms', sha: SHA, sameRepo: true, base: 'main', mergeable: true, tests: 'success', comments: [say('【dots】合格 abc1234')], files: [file('src/ui/terms.js')], ...o });
const go = (o, ctx) => decide(pr(o), { owner: 'me', bot: BOT, main: 'success', merged: 0, ...ctx }).state;

test('名札は書き出しだけを見る。全角や大文字の違いは許す', () => {
  assert.equal(tag('【Duet】合格').who, 'duet');
  assert.equal(tag('【ＤＯＴＳ】 差し戻し').who, 'dots');
  assert.equal(tag('さっき【Duet】が合格と言った'), null);
  assert.deepEqual(verdict('合格 ABC1234\n理由'), { ok: true, sha: 'abc1234' });
  assert.equal(verdict('不合格 abc1234').ok, false);
  assert.equal(verdict('たぶん合格 abc1234'), null);
  assert.equal(verdict('合格 abc1234 は取り消します').bad, true);
});
test('相手の合格とテスト合格がそろえば通す。どちら向きでも同じ', () => {
  assert.equal(go(), 'merge');
  assert.equal(go({ title: '【dots】符の内訳', branch: 'codex/fu', comments: [say('【Duet】合格 abc1234')] }), 'merge');
});
test('自分の合格、名札のない合格、ほかの人の合格では通さない', () => {
  assert.equal(go({ comments: [say('【Duet】合格 abc1234')] }), 'wait');
  assert.equal(go({ comments: [say('合格 abc1234')] }), 'wait');
  assert.equal(go({ comments: [say('【dots】合格 abc1234', 'stranger')] }), 'wait');
  assert.equal(go({ comments: [] }), 'wait');
});
test('番号がない合格、前のコミットへの合格では通さない', () => {
  assert.equal(go({ comments: [say('【dots】合格')] }), 'wait');
  assert.equal(go({ comments: [say('【dots】合格 9999999')] }), 'wait');
});
test('最後の判定に従う。3回差し戻されたら人に聞く', () => {
  const back = say('【dots】差し戻し 役の説明が違う');
  assert.equal(go({ comments: [say('【dots】合格 abc1234'), back] }), 'wait');
  assert.equal(go({ comments: [back, back, say('【dots】合格 abc1234')] }), 'merge');
  assert.equal(go({ comments: [back, back, back] }), 'human');
  assert.equal(go({ comments: [back, back, back, say('【dots】合格 abc1234')] }), 'human');
  assert.equal(go({ comments: [say('【dots】合格 abc1234'), say('【dots】合格 abc1234 は取り消します')] }), 'wait');
});
test('名札がない題名、ブランチと食い違う名札は人に聞く', () => {
  assert.equal(go({ title: '用語を足す' }), 'human');
  assert.equal(go({ title: '【dots】用語を足す', comments: [say('【Duet】合格 abc1234')] }), 'human');
});
test('テスト、下書き、衝突、よそからのPR', () => {
  assert.equal(go({ tests: 'failure' }), 'wait');
  assert.equal(go({ tests: 'pending' }), 'wait');
  assert.equal(go({ draft: true }), 'wait');
  assert.equal(go({ mergeable: false }), 'wait');
  assert.equal(go({ sameRepo: false }), 'skip');
  assert.equal(go({ base: 'stable' }), 'skip');
});
test('個人のメールアドレスが入ったコミットは、テストの途中でもすぐ持ち主に知らせる', () => {
  assert.equal(go({ personal: true }), 'human');
  assert.equal(go({ personal: true, tests: 'pending' }), 'human');
  assert.equal(go({ personal: true, comments: [say('承認 abc1234')] }), 'merge');
});
test('試作版が壊れている間は復旧だけ。1日の上限も守る', () => {
  assert.equal(go({}, { main: 'failure' }), 'wait');
  assert.equal(go({ title: '【Duet】復旧: 用語' }, { main: 'failure' }), 'merge');
  assert.equal(go({ title: '【Duet】復旧手順の説明を足す' }, { main: 'failure' }), 'wait');
  assert.equal(go({}, { main: 'pending' }), 'wait');
  assert.equal(go({}, { merged: config.PER_DAY }), 'wait');
});
test('決めた場所の変更は、相手が合格でも人に聞く', () => {
  for (const f of ['src/grade.js', 'src/judge.js', 'src/ui/store.js', 'AGENTS.md', 'docs/routines.md', 'src/CLAUDE.md', '.claude/settings.json', 'package.json', 'tools/crosscheck.js', '.github/workflows/test.yml', '.gitignore', 'SRC/Grade.js', 'src/ui/tile.svg', 'docs/a.png', 'src/ui/voice.mp3'])
    assert.equal(go({ files: [file('src/ui/terms.js'), file(f)] }), 'human', f);
  assert.equal(go({ files: [file('src/new.js', { status: 'renamed', previous_filename: 'src/grade.js' })] }), 'human');
  assert.equal(go({ files: [file('src/ui/a.js', { additions: 2000 })] }), 'human');
  assert.equal(go({ files: [file('src/ui/a.js', { patch: undefined })] }), 'human');
  assert.equal(go({ files: [file('src/ui/a.png', { status: 'removed', patch: undefined, additions: 0, deletions: 0 })] }), 'human');
  assert.equal(go({ count: 5 }), 'human');
});
test('新しいテストのファイルを足すのは自由。今あるテストは、足すだけでも人に聞く', () => {
  assert.deepEqual(guards([file('test/new.test.js', { status: 'added', deletions: 0 })]), []);
  assert.equal(guards([file('test/engine.test.js', { deletions: 0, patch: '+  return;' })]).length, 1);
  assert.equal(guards([file('test/engine.test.js', { status: 'removed', additions: 0 })]).length, 1);
  assert.equal(guards([file('docs/engine.test.js', { status: 'renamed', previous_filename: 'test/engine.test.js' })]).length, 2);
  assert.equal(guards([file('docs/engine.md', { status: 'renamed', previous_filename: 'test/engine.test.js' })]).length, 1);
});
test('「承認」は、botが最後に確認を頼んだコミットにだけ効く。「保留」は止める', () => {
  const files = [file('src/grade.js')], now = ask(SHA), old = ask(OLD), ok = say('承認');
  assert.equal(go({ files, comments: [now, ok] }), 'merge');
  assert.equal(go({ files, comments: [now, say('承認します。')] }), 'merge');
  assert.equal(go({ files, comments: [old, ok] }), 'human');
  assert.equal(go({ files, comments: [now, old, ok] }), 'human');        // A→B→Bを承認→Aへ戻す
  assert.equal(go({ files, comments: [ok] }), 'human');                  // 頼まれる前。黙って待たせず、聞き返す
  assert.equal(go({ files, comments: [ok, now, ok] }), 'merge');
  assert.equal(go({ files, comments: [say('承認 abc1234')] }), 'merge');
  assert.equal(go({ files, comments: [now, say('承認 9999999')] }), 'human');
  assert.equal(go({ files, comments: [say(now.body), ok] }), 'human');   // 確認の依頼は、bot本人のものだけ数える
  for (const c of [say('承認', 'stranger'), say('【Duet】承認'), say('承認はまだしません')]) assert.equal(go({ files, comments: [now, c] }), 'wait', c.body);
  assert.equal(go({ files, tests: 'failure', comments: [now, ok] }), 'wait');
  assert.equal(go({ comments: [say('【dots】合格 abc1234'), say('保留')] }), 'human');
  assert.equal(go({ comments: [say('保留'), now, ok] }), 'merge');
});
test('片方を別アカウントに分けると、その名札は本物のアカウントからしか通らない', t => {
  config.LOGINS.dots = ['dots-bot']; t.after(() => { config.LOGINS.dots = [] });
  assert.equal(go(), 'wait');
  assert.equal(go({ comments: [say('【dots】合格 abc1234', 'dots-bot')] }), 'merge');
});

/* GitHubの代わりを立てて、run.js を最初から最後まで動かす */
const head = { repo: { full_name: 'me/mahjong-training' } };
function fakeGitHub(state) {
  const calls = [];
  const server = http.createServer((q, r) => {
    let raw = ''; q.on('data', d => raw += d).on('end', () => {
      const url = new URL(q.url, 'http://x'), body = raw && JSON.parse(raw); let p = decodeURIComponent(url.pathname.replace('/repos/me/mahjong-training', ''));
      const send = (o, code = 200) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(code == 204 ? '' : JSON.stringify(o)) };
      if (q.method != 'GET') {
        calls.push([q.method, p, body]);
        if (p.endsWith('/comments')) state.comments.push({ user: { login: 'github-actions[bot]' }, body: body.body, created_at: '2026-01-03T00:00:00Z' });
        if (p.startsWith('/statuses/')) state.statuses.unshift({ ...body, created_at: '2026-01-01T12:00:00Z' });
        if (state.fail?.(q.method, p)) return send({ message: '失敗' }, 422);
        return p.endsWith('/dispatches') ? send(null, 204) : send({});
      }
      if (p == '/commits/main') return send({ sha: 'm1' });
      if (p == '/actions/workflows/main.yml/runs') return send({ workflow_runs: state.runs });
      if (p == '/actions/runs/1/jobs') return send({ jobs: state.jobs || [] });
      if (p == '/issues') return send(state.issues || []);
      if (p == '/pulls') return send(url.searchParams.get('state') == 'open' ? state.open || [{ number: 7, head }] : state.closed || []);
      if (state.busy?.[p]) { state.busy[p]--; return send({ message: '混雑' }, 502) }
      if (state.fail?.('GET', p)) return send({ message: '失敗' }, 500);
      const n = /^\/(?:pulls|issues)\/(\d+)/.exec(p); if (n) p = p.replace(n[1], '7');
      if (p == '/pulls/7') return send({ title: state.title, draft: false, mergeable: true, changed_files: state.files.length, head: { ref: 'claude/x', sha: SHA, repo: { full_name: 'me/mahjong-training' } }, base: { ref: 'main', repo: { full_name: 'me/mahjong-training' } } });
      if (p == '/pulls/7/files') return send(state.files);
      if (p == '/pulls/7/reviews') return send([]);
      if (p == '/pulls/7/commits') return send([{ commit: { author: { email: state.email || '1+me@users.noreply.github.com' }, committer: { email: 'noreply@github.com' } } }]);
      if (p == '/issues/7/comments') return send(state.comments);
      if (p == `/commits/${SHA}/check-runs`) return send({ check_runs: [{ id: 1, status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }] });
      if (p == `/commits/${SHA}/statuses`) return send(state.statuses);
      send({ message: 'ない ' + p }, 404);
    });
  });
  const run = () => new Promise(done => execFile(process.execPath, [path.join(__dirname, '../tools/gate/run.js')], { env: { ...process.env, GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_REPOSITORY: 'me/mahjong-training', GITHUB_TOKEN: 't' } }, (e, out, err) => done({ code: e ? 1 : 0, out, err, calls: calls.splice(0) })));
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ run, close: () => server.close() })));
}
const base = () => ({ title: '【Duet】用語を足す', runs: [{ id: 1, status: 'completed', conclusion: 'success', created_at: new Date().toISOString() }], files: [file('src/ui/terms.js')], statuses: [], comments: [{ user: { login: 'me' }, body: '【dots】合格 abc1234', created_at: '2026-01-02T00:00:00Z' }] });
const did = (r, method, end) => r.calls.filter(c => c[0] == method && c[1].endsWith(end));

test('通し: 合格したPRをマージし、試作版の更新を始める', async t => {
  const g = await fakeGitHub(base()); t.after(g.close);
  const r = await g.run();
  assert.equal(r.code, 0, r.err);
  assert.equal(did(r, 'POST', SHA)[0][2].state, 'success');
  assert.equal(did(r, 'PUT', '/merge')[0][2].sha, SHA);
  assert.equal(did(r, 'POST', '/dispatches').length, 1);
});
test('通し: 採点の変更は一度だけ聞き、「承認」で通る', async t => {
  const s = { ...base(), files: [file('src/grade.js')] }, g = await fakeGitHub(s); t.after(g.close);
  const a = await g.run();
  assert.equal(did(a, 'PUT', '/merge').length, 0);
  assert.match(did(a, 'POST', '/comments')[0][2].body, /採点の計算/);
  assert.equal((await g.run()).calls.length, 0);
  s.comments.push({ user: { login: 'me' }, body: '承認', created_at: '2026-01-04T00:00:00Z' });
  assert.equal(did(await g.run(), 'PUT', '/merge').length, 1);
});
test('通し: 自動化の設定を含む変更は、承認があってもボタンを頼む', async t => {
  const s = { ...base(), files: [file('.github/workflows/test.yml')] }, g = await fakeGitHub(s); t.after(g.close);
  s.comments.push({ user: { login: 'me' }, body: '承認 abc1234', created_at: '2026-01-04T00:00:00Z' });
  const r = await g.run();
  assert.equal(did(r, 'PUT', '/merge').length, 0);
  assert.match(did(r, 'POST', '/comments')[0][2].body, /Mergeボタン/);
});
test('通し: 試作版が壊れたら課題を立て、マージしない。更新が動いていなければ始める', async t => {
  const s = { ...base(), runs: [{ id: 1, status: 'completed', conclusion: 'failure' }] }, g = await fakeGitHub(s); t.after(g.close);
  const a = await g.run();
  assert.equal(did(a, 'POST', '/issues').length, 1);
  assert.equal(did(a, 'PUT', '/merge').length, 0);
  s.runs = [];
  const b = await g.run();
  assert.equal(did(b, 'POST', '/dispatches').length, 1);
  assert.equal(did(b, 'PUT', '/merge').length, 0);
});
test('通し: 公開だけの失敗は2回までやり直し、続くなら知らせる', async t => {
  const s = { ...base(), runs: [{ id: 1, status: 'completed', conclusion: 'failure' }], jobs: [{ name: 'テスト / 全テスト', conclusion: 'success' }, { name: '公開', conclusion: 'failure' }] }, g = await fakeGitHub(s); t.after(g.close);
  const a = await g.run();
  assert.equal(did(a, 'POST', '/dispatches').length, 1);
  assert.equal(did(a, 'POST', '/issues').length, 0);
  const bad = s.runs[0];
  s.runs = [bad, { id: 2, status: 'completed', conclusion: 'success' }, bad, bad];      // 前に成功していれば、数え直す
  assert.equal(did(await g.run(), 'POST', '/dispatches').length, 1);
  s.runs = [bad, bad, bad];
  const c = await g.run();
  assert.equal(did(c, 'POST', '/dispatches').length, 0);
  assert.equal(did(c, 'POST', '/issues').length, 1);
});
test('通し: マージのあと公開を始められなくても、続けて次をマージしない', async t => {
  const g = await fakeGitHub({ ...base(), open: [{ number: 7, head }, { number: 8, head }], fail: (m, p) => p.endsWith('/dispatches') }); t.after(g.close);
  assert.equal(did(await g.run(), 'PUT', '/merge').length, 1);
});
test('通し: よそからのPRは読まない。1つのPRが読めなくても、ほかは進む', async t => {
  const g = await fakeGitHub({ ...base(), open: [{ number: 5, head: { repo: { full_name: 'x/mahjong-training' } } }, { number: 6, head }, { number: 7, head }], fail: (m, p) => m == 'GET' && /^\/pulls\/[56]/.test(p) }); t.after(g.close);
  const r = await g.run();
  assert.equal(did(r, 'PUT', '/pulls/7/merge').length, 1);
  assert.match(r.err, /#6/); assert.doesNotMatch(r.err + r.out, /#5/);
});
test('通し: マージしたPRの「Closes」の課題を閉じる。開き直した課題、書いていない課題、古いPRの課題は残す', async t => {
  const now = new Date().toISOString(), issue = (number, o) => ({ number, title: '提案', user: { login: 'me' }, state_reason: null, ...o });
  const g = await fakeGitHub({ ...base(), open: [], issues: [issue(4), issue(5), issue(6, { state_reason: 'reopened' }), issue(8), issue(9, { pull_request: {} })],
    closed: [{ merged_at: now, body: '【Duet】\n**課題** Closes #4\nfixes #6、closes #9' }, { merged_at: null, body: 'Closes #5' }, { merged_at: '2026-01-01T00:00:00Z', body: 'Closes #8' }, { merged_at: now, body: null }] }); t.after(g.close);
  assert.deepEqual((await g.run()).calls.map(c => [c[0], c[1], c[2].state]), [['PATCH', '/issues/4', 'closed']]);
});
test('通し: 個人のメールアドレスが入ったPRは止めて知らせる。アドレスそのものは書かない', async t => {
  const g = await fakeGitHub({ ...base(), email: 'someone@example.com' }); t.after(g.close);
  const r = await g.run();
  assert.equal(did(r, 'PUT', '/merge').length, 0);
  assert.match(did(r, 'POST', '/comments')[0][2].body, /個人のメールアドレス/);
  assert.doesNotMatch(JSON.stringify(r), /someone@/);
});
test('通し: GitHubの一時的な失敗はやり直す。続くときは理由を画面に出す', async t => {
  const s = { ...base(), busy: { '/pulls/7/files': 2 } }, g = await fakeGitHub(s); t.after(g.close);
  assert.equal(did(await g.run(), 'PUT', '/merge').length, 1);
  s.busy = { '/pulls/7/files': 9 };
  const r = await g.run();
  assert.equal(r.code, 1); assert.match(r.out, /^::error::#7 GET \/pulls\/7\/files.* 502/m);
});
test('通し: 1日の上限に数えるのは、名札のついたPRだけ', async t => {
  const now = new Date().toISOString(), s = { ...base(), closed: ['【Duet】a', '【dots】b', '直す', '直す', '直す'].map(title => ({ title, merged_at: now })) }, g = await fakeGitHub(s); t.after(g.close);
  assert.equal(did(await g.run(), 'PUT', '/merge').length, 1);
  s.closed.push({ title: '【dots】c', merged_at: now });
  const r = await g.run();
  assert.equal(did(r, 'PUT', '/merge').length, 0); assert.match(did(r, 'POST', SHA)[0][2].description, /上限/);
});
test('通し: 状態のページは、古くなったときと、持ち主に頼みごとをしたときに作り直す', async t => {
  const s = { ...base(), open: [] }, g = await fakeGitHub(s), made = async () => did(await g.run(), 'POST', '/dispatches').length; t.after(g.close);
  assert.equal(await made(), 0);
  s.runs[0].created_at = new Date(Date.now() - 4 * 36e5).toISOString();
  assert.equal(await made(), 1);
  s.open = null;                                          // 古くても、マージしたなら公開は1回だけ
  assert.equal(await made(), 1);
  s.runs[0].created_at = new Date().toISOString(); s.files = [file('src/grade.js')];
  assert.equal(await made(), 1);
  assert.equal(await made(), 0);                          // 同じ頼みごとは繰り返さないので、作り直しも繰り返さない
  s.runs[0].status = 'in_progress'; s.runs[0].created_at = '2026-01-01T00:00:00Z';
  assert.equal(await made(), 0);
});
