'use strict';
// 1つの判断を、その時点の局面に戻して評価する。画面と自動対局(tools/soak.js)で同じものを使う
const { replay } = require('./position');
const { analyze, grade } = require('./grade');

// 返り値は { r: 打牌の採点 } / { miss: 見送った和了 } / { call: 鳴くかの判断 } のどれかを持つ。対象外は null
function judge(log, seat, d) {
  const before = log.slice(0, d.at), player = replay(before, seat), x = { d, player, log: before, seat };
  if (d.hule) return d.choice.hule ? null : { ...x, miss: { how: d.kind == 'zimo' ? 'ツモ' : 'ロン', p: (d.p || player.shoupai._zimo).slice(0, 2) } };
  if (d.kind == 'zimo') {
    if (!d.choice.dapai || player.shoupai.lizhi) return null;
    const a = analyze(player);
    return a.cands.length < 2 ? null : { ...x, a, r: grade(a, d.choice.dapai), lizhi: d.choice.dapai.slice(-1) == '*' };
  }
  const last = before.at(-1).dapai;
  return last ? { ...x, call: { p: last.p.slice(0, 2), mine: d.choice.fulou || null, ai: player.select_fulou(last) || null } } : null;
}

module.exports = { judge };
