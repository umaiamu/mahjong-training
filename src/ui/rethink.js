'use strict';
const { replay } = require('../position');
const { analyze, grade } = require('../grade');
const { judge } = require('../judge');

function prepare(enabled, req, h) {
  if (!enabled || req.kind != 'zimo' || req.hule || h.shoupai.lizhi ||
      h.model.he.some(river => river._pai.some(p => p.includes('*')))) return null;
  const a = analyze(replay(h.log, h.seat));
  return a.riichi.length || a.cands.length < 2 ? null : a;
}

// 採点の理由には候補の牌名が入ることがあるので、ここでは使わない。
function hint(a, p) {
  if (!a || grade(a, p).g !== 0) return '';
  const c = a.cands.find(x => x.p == p.slice(0, 2));
  if (c.xt > a.best) return '和了までに必要な手順が増えます。';
  if (c.noYaku && !c.n) return 'このままでは役がつきません。';
  return '手が進む牌の残り枚数が、ほかの切り方の半分より少なくなります。';
}

// 実戦の記録はそのまま残し、採点用の判断だけを差し替える。
function score(log, seat, d, first) {
  if (!first) return judge(log, seat, d);
  const x = judge(log, seat, { ...d, ...first });
  x.actual = d.choice.dapai;
  return x;
}

module.exports = { prepare, hint, score };
