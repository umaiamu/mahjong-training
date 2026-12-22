/*
 * 公開ページに、文字だけの状態のページ(site/status.txt)を足す。GitHubに入れない見張り役でも、様子を読めるようにする。
 * 読むだけで、GitHubには何も書かない。誰でも読めるページなので、持ち主とbot以外が書いた文章は載せない(番号とURLだけ)。
 */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { tag, verdict } = require('./gate/decide');

const BOT = 'github-actions[bot]', BROKEN = '復旧: 試作版が壊れています', DAY = 864e5;
const jst = t => new Date(+new Date(t) + 9 * 36e5).toISOString().replace(/^\d+-(\d+)-(\d+)T(\d+:\d+).*/, '$1/$2 $3');
const line = s => String(s || '').replace(/\s+/g, ' ').trim();

/*
 * d: { owner, repo, label, now, pulls, open, issues, comments, runs, talks }    読めなかったものは null
 *   pulls: 最近のPR / open: 開いている課題とPR / issues: 最近の課題とPR / comments: 最近のコメント(新しい順) / talks: { PRの番号: コメント(古い順) }
 */
function report(d) {
  const url = p => `https://github.com/${d.repo}/${p}`, own = x => x.user.login == d.owner, bad = [];
  let unknown = 0;
  // 読めなかった項目は、問題なしにしない
  const item = (name, parts, f) => { if (parts.some(x => x == null)) { unknown++; return `${name}: 確かめられなかった` } const r = f(); if (r.bad) bad.push(name); return `${name}: ${r.text}` };
  const list = (xs, f) => xs.length ? xs.map(f).join(' / ') : 'なし';

  const prs = d.pulls?.filter(p => p.state == 'open' && own(p) && p.head.repo?.full_name == d.repo), talkOf = p => d.talks?.[p.number];
  // 持ち主の番になっているPR。botの最後の依頼に、まだ返事がないもの
  const ask = p => {
    if (p.draft) return /対決/.test(p.title) ? '「対決」の2つから、残すほうを選ぶ' : '';
    const talk = talkOf(p), i = talk.findLastIndex(c => c.user.login == BOT && /<!-- gate /.test(c.body));
    if (i < 0 || !talk[i].body.includes(p.head.sha) || talk.slice(i + 1).some(c => own(c) && /^(承認|保留)/.test(c.body.trim()))) return '';
    return line(talk[i].body.split('\n')[0]);
  };
  const read = [prs, ...(prs || []).map(talkOf)], ready = read.every(x => x != null);
  const mine = ready ? prs.filter(ask) : [], back = p => talkOf(p).filter(c => own(c) && tag(c.body) && verdict(tag(c.body).rest)?.ok === false && !verdict(tag(c.body).rest).bad).length;

  const rows = [
    item('1. 承認を待っているPR', read, () => ({ text: list(mine, p => `${p.number}番 ${url('pull/' + p.number)}`) })),
    item('2. 復旧の課題', [d.open], () => { const x = d.open.filter(i => i.title == BROKEN && i.user.login == BOT); return { bad: x.length, text: list(x, i => `開いている ${url('issues/' + i.number)}`) } }),
    item('3. 止まっているPR（2日以上動きなし、または差し戻し2回以上）', read, () => {
      const x = prs.filter(p => !mine.includes(p) && (d.now - new Date(p.updated_at) > 2 * DAY || back(p) > 1));
      return { bad: x.length, text: list(x, p => `${p.number}番 最後の動き ${jst(p.updated_at)}、差し戻し${back(p)}回 ${url('pull/' + p.number)}`) };
    }),
    item('4. AIが最後に動いた日時（3日以上なければ問題）', [d.issues, d.comments], () => {
      const last = who => Math.max(0, ...[...d.issues.filter(x => own(x) && tag(x.title)?.who == who), ...d.comments.filter(x => own(x) && tag(x.body)?.who == who)].map(x => +new Date(x.created_at)));
      const t = [['Duet', last('duet')], ['dots', last('dots')]];
      return { bad: t.some(([, at]) => d.now - at > 3 * DAY), text: t.map(([n, at]) => `${n} ${at ? jst(at) : '記録なし'}`).join(' / ') };
    }),
    item('5. 自動の処理の失敗（2回続いたら問題）', [d.runs], () => {
      const by = new Map();
      // PRのテストの失敗は数えない。直している途中では普通に起き、止まったPRは3でわかる
      for (const r of d.runs) if (r.event != 'pull_request' && ['success', 'failure', 'timed_out', 'startup_failure'].includes(r.conclusion)) by.set(r.name, [...by.get(r.name) || [], r]);
      const ng = r => r?.conclusion != 'success', twice = [...by].filter(([, r]) => r.length > 1 && ng(r[0]) && ng(r[1])), all = [...by.values()].flat(), once = all.filter(ng);
      return { bad: twice.length, text: `続いているもの ${list(twice, ([n, r]) => `${n} ${url('actions/runs/' + r[0].id)}`)}。最近の${all.length}回のうち失敗は${once.length}回${once.length ? `（${[...new Set(once.map(r => r.name))].join('、')}）` : ''}` };
    }),
    item('6. 知らないアカウントからの課題やPR', [d.open], () => { const x = d.open.filter(i => !own(i) && i.user.login != BOT); return { bad: x.length, text: list(x, i => `${i.number}番 ${url((i.pull_request ? 'pull/' : 'issues/') + i.number)}`) } }),
  ];
  const merged = d.pulls?.filter(p => own(p) && p.merged_at && d.now - new Date(p.merged_at) < 7 * DAY).sort((a, b) => a.merged_at < b.merged_at ? 1 : -1);
  // 「何が良くなるか」の次の行。その見出しがなければ、本文の最初の行
  const gain = p => { const b = (p.body || '').replace(/\r/g, ''); return line((/何が良くなるか[*\s:：]*\n\s*([^\n]+)/.exec(b) || /^(?:【[^】]*】)?\s*([^\n]+)/.exec(b))?.[1]).replace(/^[-*]\s+/, '').slice(0, 160) };
  return ['麻雀1局トレーニング 状態', `作成: ${jst(d.now)}（日本時間）`, `公開中の版: 試作版 ${d.label}`,
    `全体: ${bad.length ? '問題あり' : unknown ? '一部確かめられなかった' : '問題なし'}${bad.length && unknown ? '（確かめられなかった項目もある）' : ''}`, '',
    '持ち主の作業:', ...!ready ? ['- 確かめられなかった'] : mine.length ? mine.map(p => `- ${line(p.title)}: ${ask(p)} ${url('pull/' + p.number)}`) : ['- なし'], '',
    ...rows, '', '直近7日で試作版に入ったもの:', ...!merged ? ['- 確かめられなかった'] : merged.length ? merged.map(p => `- ${line(p.title)}${gain(p) && `: ${gain(p)}`} ${url('pull/' + p.number)}`) : ['- なし'], ''].join('\n');
}

async function collect(repo, api = process.env.GITHUB_API_URL || 'https://api.github.com', token = process.env.GITHUB_TOKEN) {
  // 状態のページが作れなくても、ツールの公開は止めない。読めなかったものは null にして、そう書く
  const get = async (p, pick = x => x) => {
    for (let left = 2; ; left--) try {
      const r = await fetch(`${api}/repos/${repo}${p}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'status', ...token && { authorization: `Bearer ${token}` } }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw Object.assign(new Error(`${p} ${r.status}`), { status: r.status });
      return pick(await r.json());
    } catch (e) {
      if (!left || e.status < 500) { console.log(`::warning::状態のページ: 読めなかった ${e.message}`); return null }
      await new Promise(ok => setTimeout(ok, 1000));
    }
  };
  const [pulls, open, issues, comments, runs] = await Promise.all([get('/pulls?state=all&sort=updated&direction=desc&per_page=100'), get('/issues?state=open&per_page=100'), get('/issues?state=all&sort=created&direction=desc&per_page=100'),
    get('/issues/comments?sort=created&direction=desc&per_page=100'), get('/actions/runs?per_page=100', x => x.workflow_runs)]);
  const talks = Object.fromEntries(await Promise.all((pulls || []).filter(p => p.state == 'open').map(async p => [p.number, await get(`/issues/${p.number}/comments?per_page=100`)])));
  return { owner: repo.split('/')[0], repo, now: Date.now(), pulls, open, issues, comments, runs, talks };
}

if (require.main == module) (async () => {
  const [at, sha] = execFileSync('git', ['log', '-1', '--format=%cI %h']).toString().trim().split(' '), label = `${jst(at).slice(0, 5)} ${sha}`;      // 画面の札と同じ形
  const text = report({ ...await collect(process.env.GITHUB_REPOSITORY || 'umaiamu/mahjong-training'), label }), out = path.join(__dirname, '../site');
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'status.txt'), text);
  console.log(text);
})();
module.exports = { report, collect };
