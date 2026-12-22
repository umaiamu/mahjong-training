'use strict';
// Claudeへの添削依頼。計算で出た数字は「事実」として渡し、数え直させない
const { tileName, XT } = require('../grade');

const WIND = '東南西北';
const names = a => a.map(tileName).join('、') || 'なし';

function prompt(player, a, r, reason, tags) {
  const m = player.model, me = player._menfeng, sp = player.shoupai;
  const { handTiles } = require('./tiles');
  const { hand, zimo } = handTiles(sp);
  const rel = l => ['自分', '下家', '対面', '上家'][(l + 4 - me) % 4];
  const river = l => m.he[l]._pai.map(p => tileName(p) + (p.includes('*') ? '(リーチ)' : '') + (/[+=\-]$/.test(p) ? '(鳴かれた)' : '')).join(' ') || 'なし';
  const row = c => `- ${tileName(c.p)}切り: ${XT(c.xt)} / 受け入れ${c.n}枚${c.noYaku ? ' / 役がつかない' : ''}${c.furiten ? ' / フリテン(ロンできない)' : ''}${c.safe ? ' / リーチへの安全度 ' + c.safe.map(s => `${rel(s.l)}に${s.name}`).join('、') : ''}`;
  return `あなたは麻雀の上達を手伝うコーチです。四人打ちの一局面について、打った人が書いた「切った理由」を添削してください。

守ること:
- 下の「計算結果」のシャンテン数、受け入れ枚数、現物は、プログラムで計算した事実です。数え直したり、違う数字を書いたりしないでください。
- 打点や押し引きなど、計算だけで決まらない話は「〜と考えられます」のように、意見だとわかる書き方にしてください。
- 結果(そのあと和了したか、放銃したか)は知らされていません。この時点で見えている情報だけで話してください。
- 日本語の「です・ます」で、全体を300字以内。見出し、箇条書き、記号による強調は使わず、短い段落で書いてください。

書くこと:
1つ目の段落で、理由のどこが合っていて、どこがずれているか。
2つ目の段落で、この局面で一番大事な考え方を1つ。
最後に、次に似た形が来たときの見方を1文。

局面: ${WIND[m.zhuangfeng]}${m.jushu + 1}局、自分は${WIND[me]}家、残り${player.shan.paishu}枚、ドラ表示牌 ${names(player.shan.baopai)}
持ち点: ${[0, 1, 2, 3].map(i => `${['自分', '下家', '対面', '上家'][i]} ${m.defen[m.player_id[(me + i) % 4]]}`).join('、')}
手牌: ${names(hand)}${zimo ? ` / ツモ ${tileName(zimo)}` : ''}${sp._fulou.length ? ` / 副露 ${sp._fulou.map(f => names((f.match(/\d/g) || []).map(n => f[0] + n))).join(' と ')}` : ''}
捨て牌:
${[0, 1, 2, 3].map(i => `- ${rel((me + i) % 4)}: ${river((me + i) % 4)}`).join('\n')}

計算結果(受け入れが多い順${{ checked: '。テンパイとイーシャンテンは、役がつく受け入れだけを数えた' , form: '。役を考えない、形だけの数字' }[a.yaku] || ''}):
${a.cands.slice(0, 6).map(row).join('\n')}${a.cands.findIndex(c => c.p == r.p) > 5 ? '\n' + row(a.cands.find(c => c.p == r.p)) : ''}

実際に切った牌: ${tileName(r.p)}
計算による評価: ${r.mark} ${r.why}
参考(CPUが選ぶ牌。正解とは限らない): ${tileName(a.ai.p)}${a.ai.lizhi ? 'でリーチ' : ''}

打った人が選んだ理由の種類: ${tags.join('、') || '(なし)'}
打った人が書いた理由: ${reason.trim() || '(書かれていない。この牌を切る理由として考えられることを1つ挙げてから説明する)'}`;
}

const ERR = {
  not_granted: 'Claudeの利用が許可されていないため、添削は使えません。ページを開き直すと、もう一度選べます。',
  rate_limited: '少し混み合っているか、Claudeの利用枠の上限に届いています。時間をおいて、もう一度押してください。',
  session_expired: 'claude.aiにもう一度ログインしてください。',
  sampling_disabled: 'このアカウントでは、ページからClaudeを使えません。',
  refused: 'この内容には答えられませんでした。理由の書き方を変えて、もう一度試してください。',
};
const errText = c => ERR[c] || '添削を受け取れませんでした。もう一度押してください。';

module.exports = { prompt, errText };
