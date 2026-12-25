/*
 * PRを自動でマージしてよいかを決める。GitHubとのやりとりは run.js、ここは判断だけ。
 *
 * 両AIはリポジトリの持ち主と同じアカウントで動くので、誰の発言かは書き出しの名札で見分ける。
 *   【Duet】合格 1a2b3c4     相手の変更を通す(確かめたコミットの番号をつける)
 *   【dots】差し戻し 理由…    直してもらう
 *   承認 / 保留              名札なしは、持ち主本人の指示。承認は、botが最後に確認を頼んだコミットにだけ効く
 *                            (「承認 1a2b3c4」のように番号をつければ、頼まれる前でも効く)
 */
'use strict';
const { LOGINS, BRANCH, PER_DAY, MAX_LINES, MAX_BACK } = require('./config');

const NAME = { duet: 'Duet', dots: 'dots' };
const norm = s => (s || '').normalize('NFKC').trim();

function tag(text) {
  const m = /^【\s*(duet|dots)\s*】\s*/i.exec(norm(text));
  return m ? { who: m[1].toLowerCase(), rest: norm(text).slice(m[0].length) } : null;
}
// 合格は、1行目が決めた形のときだけ。「合格 1a2b3c4 は取り消します」のような行は bad にして、前の合格も無効にする
function verdict(text) {
  const line = text.split('\n')[0].trim(), m = /^合格[\s:]*([0-9a-f]{7,40})$/i.exec(line);
  if (m) return { ok: true, sha: m[1].toLowerCase() };
  if (/^(差し戻し|不合格)/.test(line)) return { ok: false };
  return line.startsWith('合格') ? { ok: false, bad: true } : null;
}
const ORDER = /^(承認|保留)(?:します|です)?[\s:]*([0-9a-f]{7,40})?[。.!]*$/i, ASKED = /<!-- gate ([0-9a-f]{40}) -->/;

// 持ち主の最後の指示。approved: いまの中身への承認 / stale: 別の中身への承認 / hold: 保留
function order(comments, { owner, bot }, sha) {
  let asked = '', last = null;
  for (const c of comments) {
    if (c.login == bot) asked = ASKED.exec(c.body)?.[1] || asked;
    const m = c.login == owner && !tag(c.body) && ORDER.exec(norm(c.body));
    if (m) last = { hold: m[1] == '保留', sha: (m[2] || asked).toLowerCase() };
  }
  return !last ? '' : last.hold ? 'hold' : last.sha && sha.startsWith(last.sha) ? 'approved' : 'stale';
}

// 人が見る変更。ここに当てはまらない場所も、知らない場所として人が見る
const GUARD = [
  ['採点の計算', /^src\/(grade|judge|position|majiang)\.js$/],
  ['記録の保存形式', /^src\/(human|ui\/store)\.js$/],
  ['AI向けの共通ルール', /(^|\/)(agents|claude)(\.[^/]*)?\.md$|(^|\/)\.(claude|codex|agents)\/|^docs\/routines\.md$/],
  ['外部ライブラリ', /(^|\/)(package(-lock)?\.json|\.npmrc)$/],
  ['テストと自動マージの仕組み', /^(\.github|tools)\//],
];
const FREE = /^src\/.+\.(js|css|html)$|^docs\/.+\.md$|^readme\.md$/, NEW_TEST = /^test\/[^/]+\.test\.js$/;

function guards(files, count = files.length) {
  const out = new Set();
  let lines = 0;
  for (const f of files) {
    lines += f.additions + f.deletions;
    for (const name of [f.filename, f.previous_filename].filter(Boolean).map(n => n.toLowerCase())) {
      const g = GUARD.find(([, re]) => re.test(name));
      if (g) out.add(g[0]);
      else if (/^test\//.test(name)) { if (f.status != 'added' || !NEW_TEST.test(name)) out.add('今あるテストの変更') }     // 新しいテストのファイルを足すのだけは自由
      else if (!FREE.test(name)) out.add(`自由に変えてよいと決めていないファイル(${name})`);
    }
    if (!f.patch && f.status != 'renamed') out.add(`中身を確かめられないファイル(${f.filename})`);
  }
  if (files.length != count) out.add('変更したファイルを全部は確かめられない');
  if (lines > MAX_LINES) out.add(`大きな変更(${lines}行)`);
  return [...out];
}

/*
 * pr:  { title, draft, branch, sha, sameRepo, base, mergeable, tests, comments: [{ login, body }](古い順), files, count: 変更したファイルの数, personal: 個人のメールアドレスらしいものがコミットにあるか }
 * ctx: { owner, bot, main, merged }    main: 試作版の状態 / merged: 直近24時間にマージした、名札つきのPRの数
 * 返り値 { state, why }           merge: 通す / wait: まだ / human: 持ち主に聞く / skip: 対象外
 */
function decide(pr, ctx) {
  const wait = why => ({ state: 'wait', why }), human = why => ({ state: 'human', why });
  if (!pr.sameRepo || pr.base != 'main') return { state: 'skip', why: 'ほかのリポジトリからのPR、またはmain以外へのPR' };
  if (pr.draft) return wait('下書き');

  const said = order(pr.comments, ctx, pr.sha), approved = said == 'approved';
  if (said == 'hold') return human('保留中です');
  if (pr.personal && !approved) return human('コミットの作者に、個人のメールアドレスらしいものが入っています。作った側が匿名のアドレスで作り直すまで、止めておくのがおすすめです');

  if (pr.tests == 'failure') return wait('テストが失敗している');
  if (pr.tests != 'success') return wait('テスト待ち');
  if (pr.mergeable === false) return wait('mainとぶつかっている。作った側が直す');

  if (!approved) {
    const author = tag(pr.title)?.who;
    if (!author) return human('題名に名札【Duet】【dots】がありません');
    const branch = Object.keys(BRANCH).find(k => pr.branch.startsWith(BRANCH[k]));
    if (branch && branch != author) return human(`題名の名札は${NAME[author]}ですが、ブランチは${NAME[branch]}のものです`);

    const reviewer = author == 'duet' ? 'dots' : 'duet', from = LOGINS[reviewer].length ? LOGINS[reviewer] : [ctx.owner];
    const all = pr.comments.filter(c => from.includes(c.login)).map(c => tag(c.body)).filter(t => t?.who == reviewer).map(t => verdict(t.rest)).filter(Boolean), v = all.at(-1);
    if (all.filter(x => !x.ok && !x.bad).length >= MAX_BACK) return human(`${MAX_BACK}回差し戻されました。どちらの言い分を採るか決めてください`);
    if (said == 'stale') return human(`「承認」は、いまの中身(${pr.sha.slice(0, 7)})へのものではありません`);
    if (!v) return wait(`${NAME[reviewer]}の確認待ち`);
    if (v.bad) return wait('合格の書き方が違う。1行目を「合格 コミットの番号」だけにする');
    if (!v.ok) return wait(`差し戻し。${NAME[author]}が直す`);
    if (!pr.sha.startsWith(v.sha)) return wait(`${NAME[reviewer]}の合格が、いまのコミット(${pr.sha.slice(0, 7)})のものではない`);

    const g = guards(pr.files, pr.count);
    if (g.length) return human('あなたが見ると決めた変更です: ' + g.join('、'));
  }

  if (ctx.main == 'failure' && !/^(【[^】]*】)?\s*復旧:/.test(norm(pr.title))) return wait('試作版が壊れているので、復旧が先');
  if (ctx.main == 'pending') return wait('試作版の更新中');
  if (!approved && ctx.merged >= PER_DAY) return wait(`24時間の上限(${PER_DAY}件)に達した`);
  return { state: 'merge', why: approved ? '持ち主の承認' : '相手の合格とテスト合格' };
}

module.exports = { decide, guards, norm, tag, verdict };
