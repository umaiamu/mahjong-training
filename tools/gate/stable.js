/*
 * 試作版のどのコミットを安定版にしてよいかを決める。GitHubとのやりとりは run.js、ここは判断だけ。
 *
 * 安定版は、遊べなくなったときに戻る控え。持ち主が何もしなくても、次の2つのときに新しくする。
 *   - しばらく不具合がない    試作版に入って STABLE_DAYS 日たち、そのあとに直した不具合も、残っている不具合もない
 *   - 大きな変更の直前        big() に当てはまるPRをマージする前。残っている不具合がなければ、日数は待たない
 * 不具合は、持ち主のアカウントで書かれた、題名が「不具合: 」で始まる課題(名札はあってもなくてもよい)で数える。
 */
'use strict';
const { STABLE_DAYS, BIG_LINES } = require('./config');
const { guards, norm } = require('./decide');

const time = s => +new Date(s);
const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)/gi, closes = body => [...(body || '').matchAll(CLOSES)].map(m => +m[1]);

// 安定版の控えを取っておきたい変更。遊べなくなったり、記録や採点がおかしくなったりしやすいもの
const RISKY = ['採点の計算', '記録の保存形式', '外部ライブラリ'];
const big = files => guards(files).some(g => RISKY.includes(g)) || files.filter(f => /^src\//.test(f.filename)).reduce((n, f) => n + f.additions + f.deletions, 0) >= BIG_LINES;

// 「不具合ではなかった」「重複」として閉じた課題は数えない
const isBug = (i, owner) => !i.pull_request && i.user.login == owner && /^(【[^】]*】)?\s*不具合:/.test(norm(i.title)) && !['not_planned', 'duplicate'].includes(i.state_reason);
// 不具合が直った時刻。直したPRがわかれば、課題が閉じるのを待たずに、そのPRが入った時刻にする
function fixedAt(bug, merged) {
  if (bug.state == 'open' && bug.state_reason == 'reopened') return Infinity;
  const by = merged.filter(p => closes(p.body).includes(bug.number)).map(p => time(p.merged_at));
  return by.length ? Math.max(...by) : bug.state == 'closed' ? time(bug.closed_at) : Infinity;
}

/*
 * d: { owner, now, merged, issues, past }
 *   merged: mainに入ったPR / issues: 開いている課題と、最近閉じた課題 / past: これまで安定版にしたコミットの番号
 * days: 試作版に入ってからの日数
 * 返り値: 安定版にしてよいコミットの番号。新しい順
 */
function candidates(d, days = STABLE_DAYS) {
  // 一度でも安定版にした版より前へは戻さない。持ち主が手で前の版に戻したときに、同じ版へ上げ直さないためでもある
  const floor = Math.max(0, ...d.merged.filter(p => d.past.some(s => p.merge_commit_sha.startsWith(s))).map(p => time(p.merged_at)));
  const clean = Math.max(0, ...d.issues.filter(i => isBug(i, d.owner)).map(i => fixedAt(i, d.merged)));
  return d.merged.filter(p => { const at = time(p.merged_at); return at > floor && at >= clean && d.now - at >= days * 864e5 })
    .sort((a, b) => time(b.merged_at) - time(a.merged_at)).map(p => p.merge_commit_sha);
}

module.exports = { big, candidates, closes };
