/*
 * 開いているPRをすべて見直し、通してよいものを1つマージする。GitHub Actions(gate.yml)から動く。
 * 何度動かしても同じ結果になるように、覚えておくことはGitHub側(コメントと状態)だけに置く。
 */
'use strict';
const { decide, tag } = require('./decide');
const { big, candidates, closes } = require('./stable');
const { STABLE_DAYS } = require('./config');

const API = process.env.GITHUB_API_URL || 'https://api.github.com', REPO = process.env.GITHUB_REPOSITORY, TOKEN = process.env.GITHUB_TOKEN;
const OWNER = REPO.split('/')[0], BOT = 'github-actions[bot]', CHECK = '全テスト', STATUS = '相互レビュー', BROKEN = '復旧: 試作版が壊れています', STALE = 3 * 36e5;

// 読むだけの操作と、何度書いても同じ「状態」の操作は、GitHub側の一時的な失敗なら2回までやり直す
async function api(method, url, body, left = method == 'GET' || url.startsWith('/statuses/') ? 2 : 0) {
  try { return await once(method, url, body) } catch (e) {
    if (!left || e.status < 500) throw e;
    await new Promise(ok => setTimeout(ok, left == 2 ? 500 : 2000));
    return api(method, url, body, left - 1);
  }
}
async function once(method, url, body) {
  const r = await fetch(`${API}/repos/${REPO}${url}`, { method, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'content-type': 'application/json' } });
  if (!r.ok) throw Object.assign(new Error(`${method} ${url} ${r.status} ${(await r.text()).slice(0, 300)}`), { status: r.status });
  return r.status == 204 ? null : r.json();
}
async function all(url, pick = x => x) {
  const out = [];
  for (let page = 1; ; page++) {
    const list = pick(await api('GET', `${url}${url.includes('?') ? '&' : '?'}per_page=100&page=${page}`));
    out.push(...list);
    if (list.length < 100) return out;
  }
}

const publish = () => api('POST', '/actions/workflows/main.yml/dispatches', { ref: 'main' });

// 試作版の状態と、最後に公開した時刻。更新が始まっていなければ始める(自動マージのあとは、GitHubが自動では動かさないため)
async function mainState() {
  const { sha } = await api('GET', '/commits/main');
  const { workflow_runs: runs } = await api('GET', `/actions/workflows/main.yml/runs?branch=main&head_sha=${sha}&per_page=20`);
  const again = async () => { await publish(); return { state: 'pending' } };
  if (!runs.length || runs[0].conclusion == 'cancelled') return again();
  if (runs[0].status != 'completed') return { state: 'pending' };
  if (runs[0].conclusion == 'success') return { state: 'success', at: runs[0].created_at };
  // テストは通っていて公開だけ失敗したなら、GitHub側の一時的な不調かもしれないので、2回まで自動でやり直す
  // 数えるのは最後の成功よりあとの失敗だけ。安定版への昇格でも同じコミットの実行が増えるため
  const ok = runs.findIndex(r => r.conclusion == 'success'), failed = ok < 0 ? runs.length : ok;
  const jobs = await all(`/actions/runs/${runs[0].id}/jobs`, x => x.jobs);
  return failed < 3 && jobs.some(j => j.name.endsWith(CHECK) && j.conclusion == 'success') ? again() : { state: 'failure' };
}

// 壊れたことを課題にして、次に動くAIが気づけるようにする
async function report(state, issues) {
  if (state == 'pending') return;
  const open = issues.find(i => !i.pull_request && i.title == BROKEN && i.user.login == BOT);
  if (state == 'failure' && !open) await api('POST', '/issues', { title: BROKEN, body: '試作版のテストか公開が失敗しています。直るまで、ほかの変更はマージされません。\n次に動くAIは、新しい実装より先にこれを直してください。PRの題名は「【名札】復旧: …」にします。\nテストは通っていて公開だけが失敗しているときは、持ち主が Settings の Pages を確かめ、Actions の「試作版」を「Run workflow」で新しく動かします(失敗した実行の Re-run では直りません)。' });
  if (state == 'success' && open) await api('PATCH', `/issues/${open.number}`, { state: 'closed' });
}

// マージしたPRの「Closes #4」の課題を閉じる。botがマージしたPRでは、GitHubが自動では閉じないため。開き直された課題には触らない
async function tidy(merged, issues) {
  const done = new Set(merged.flatMap(p => closes(p.body)));
  for (const i of issues) if (done.has(i.number) && !i.pull_request && i.title != BROKEN && i.state_reason != 'reopened') await api('PATCH', `/issues/${i.number}`, { state: 'closed', state_reason: 'completed' });
}

// 試作版の版を、安定版にする(選び方は stable.js)。持ち主も使う「安定版に昇格」を動かすだけで、stable ブランチには自分で書かない。動かしたら true
async function promote(merged, open, days) {
  const now = Date.now(), old = merged.filter(p => p.merge_commit_sha && now - new Date(p.merged_at) >= (days ?? STABLE_DAYS) * 864e5);
  if (!old.length) return false;
  const history = await all('/commits?sha=stable').catch(e => { if (e.status == 404) return []; throw e });         // まだ一度も昇格していなければ、ブランチがない
  const past = history.map(c => /^安定版: ([0-9a-f]{7,40})/.exec(c.commit.message)?.[1]).filter(Boolean);
  const pick = issues => candidates({ owner: OWNER, now, merged: merged.filter(p => p.merge_commit_sha), issues, past }, days);
  if (!pick(open).length) return false;
  const since = old.map(p => p.merged_at).sort()[0], closed = await all(`/issues?state=closed&since=${since}`);      // 候補より前に直った不具合は、候補に影響しない
  for (const sha of pick([...open, ...closed])) {
    if (!(await api('GET', `/actions/workflows/main.yml/runs?head_sha=${sha}&status=success&per_page=1`)).total_count) continue;       // テストと公開に成功した版だけ
    const last = (await api('GET', '/actions/workflows/promote.yml/runs?per_page=1')).workflow_runs[0];
    // 1日に1回まで。大きな変更の直前だけは、前の昇格が済んでいれば続けて行う(動いている途中と、失敗したばかりのときは行わない)
    if (last && now - new Date(last.created_at) < 864e5 && (days == null || last.conclusion != 'success')) return false;
    await api('POST', '/actions/workflows/promote.yml/dispatches', { ref: 'main', inputs: { sha } });
    console.log(`安定版にする: ${sha.slice(0, 7)}(${days == null ? 'しばらく不具合がない' : '大きな変更の直前'})`);
    return true;
  }
  return false;
}

// 公開してよい、個人のものではないアドレス
const ANON = /@users\.noreply\.github\.com$|^noreply@(github|anthropic|openai)\.com$|^codex@openai\.com$/i;

async function load(number) {
  const [p, talk, reviews, files, commits] = await Promise.all([api('GET', `/pulls/${number}`), all(`/issues/${number}/comments`), all(`/pulls/${number}/reviews`), all(`/pulls/${number}/files`), all(`/pulls/${number}/commits`)]);
  const sha = p.head.sha;
  const [checks, statuses] = await Promise.all([all(`/commits/${sha}/check-runs?check_name=${encodeURIComponent(CHECK)}`, x => x.check_runs), all(`/commits/${sha}/statuses`)]);
  const run = checks.filter(c => c.app?.slug == 'github-actions').sort((a, b) => a.id - b.id).at(-1);
  return {
    number, title: p.title, draft: p.draft, branch: p.head.ref, sha, base: p.base.ref, sameRepo: p.head.repo?.full_name == p.base.repo.full_name, mergeable: p.mergeable, files, count: p.changed_files,
    personal: commits.some(({ commit: c }) => ![c.author, c.committer].every(x => ANON.test(x?.email || ''))),
    tests: !run || run.status != 'completed' ? 'pending' : run.conclusion == 'success' ? 'success' : 'failure',
    status: statuses.find(s => s.context == STATUS),                      // 新しい順に届く
    comments: [...talk.map(c => ({ login: c.user.login, body: c.body, at: c.created_at })), ...reviews.filter(r => r.body).map(r => ({ login: r.user.login, body: r.body, at: r.submitted_at }))].sort((a, b) => a.at < b.at ? -1 : 1),
  };
}

async function mark(pr, state, why) {
  const description = why.slice(0, 140);
  if (pr.status?.state != state || pr.status.description != description) await api('POST', `/statuses/${pr.sha}`, { context: STATUS, state, description });
}
async function tell(pr, text) {        // 直前に書いたことは繰り返さない。書いたら true
  const body = `${text}\n<!-- gate ${pr.sha} -->`;
  if (pr.comments.filter(c => c.login == BOT).at(-1)?.body == body) return false;
  await api('POST', `/issues/${pr.number}/comments`, { body });
  return true;
}

// 理由を、ログインしなくても実行の画面で読めるように出す
const fail = (e, at = '') => { console.error(at, e); console.log(`::error::${at}${String(e.message).replace(/\s+/g, ' ')}`); process.exitCode = 1 };

async function main() {
  const { state, at } = await mainState();
  const issues = await all('/issues?state=open'), day = new Date(Date.now() - 864e5).toISOString();
  await report(state, issues);
  const landed = (await api('GET', '/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=100')).filter(p => p.merged_at), today = landed.filter(p => p.merged_at > day);
  const merged = today.filter(p => tag(p.title)).length;       // 上限は、AIどうしで進む速さを抑えるもの。名札のないPRは持ち主が承認しているので数えない
  await tidy(today, issues).catch(fail);         // 閉じられなくても、マージの見直しは続ける

  let done = false, asked = false;
  const review = async number => {
    const pr = await load(number), r = decide(pr, { owner: OWNER, bot: BOT, main: done ? 'pending' : state, merged });
    console.log(`#${number} ${r.state}: ${r.why}`);
    if (r.state == 'skip') return;
    await mark(pr, r.state == 'merge' ? 'success' : 'pending', r.why);
    if (r.state == 'human') asked = await tell(pr, `あなたの確認待ちです。${r.why}\n\n進めてよければ「承認」、止めておくなら「保留」とだけ書いてください。`) || asked;
    if (r.state != 'merge') return;
    if (pr.files.some(f => /^\.github\/workflows\//.test(f.filename) || /^\.github\/workflows\//.test(f.previous_filename || ''))) {
      asked = await tell(pr, '条件はそろいました。自動化の設定ファイルを含む変更は、GitHubの決まりで自動ではマージできません。この画面のMergeボタンを押してください。') || asked;
      return;
    }
    if (state == 'success' && big(pr.files)) await promote(landed, issues, 0).catch(e => fail(e, '安定版: '));       // 控えを取れなくても、マージは止めない
    try {
      await api('PUT', `/pulls/${number}/merge`, { sha: pr.sha, merge_method: 'squash' });
    } catch (e) {
      if (![405, 409, 422].includes(e.status)) throw e;
      console.log(`#${number} マージできなかった。次の見直しでもう一度試す: ${e.message}`);
      return;
    }
    done = true;           // ここから先が失敗しても、続けて次をマージしない。公開は次の見直しの mainState が始める
    await publish();
  };

  // よそからのPRは、中身を読む前に除く。1つのPRの失敗で、ほかのPRを止めない
  const open = (await all('/pulls?state=open&base=main')).filter(p => p.head.repo?.full_name == REPO).sort((a, b) => a.number - b.number);
  for (const { number } of open) await review(number).catch(e => fail(e, `#${number} `));

  // 昇格のあとは公開もやり直すので、状態のページも新しくなる
  if (state == 'success' && !done && await promote(landed, issues).catch(e => fail(e, '安定版: '))) return;

  // 状態のページは公開のときに作る。GitHubの定時の処理は何時間も遅れるので、持ち主に頼みごとをしたときと、古くなったときは、ここから作り直す
  if (state == 'success' && !done && (asked || Date.now() - new Date(at) > STALE)) await publish();
}
main().catch(e => fail(e));
