/*
 * シャンテン数と受け入れの検証。
 * 審判は、このファイルにある総当たり(面子・塔子・対子への分け方をすべて試す。遅いが単純)。
 * majiang-core と、作者の違う syanten の両方を審判と比べる(syanten は染め手で極端に遅いため、普通の手だけ)。
 *   node tools/crosscheck-ukeire.js [手の数]
 */
'use strict';
const { Majiang } = require('../src/majiang');
const syanten = require('syanten');
const N = +process.argv[2] || 3000;

// 1つの色について、作れる (面子数, 塔子・対子数, 雀頭があるか) の組をすべて列挙する
const memo = new Map();
function ways(c, honor) {
  const i = c.findIndex(n => n);
  if (i < 0) return [[0, 0, 0]];
  const key = (honor ? 'z' : '') + c.join('');
  if (memo.has(key)) return memo.get(key);
  const out = new Map();
  const use = (idx, m, d, j) => {
    const b = c.slice(); for (const k of idx) if (k > 8 || --b[k] < 0) return;
    for (const [x, y, z] of ways(b, honor)) if (z + j < 2) { const v = [Math.min(4, x + m), Math.min(4, y + d), z + j]; out.set(v.join(), v) }
  };
  use([i], 0, 0, 0);                                    // 孤立牌として捨て置く
  use([i, i, i], 1, 0, 0);
  use([i, i], 0, 1, 0); use([i, i], 0, 0, 1);           // 対子 / 雀頭
  if (!honor) { use([i, i + 1, i + 2], 1, 0, 0); use([i, i + 1], 0, 1, 0); use([i, i + 2], 0, 1, 0) }
  const r = [...out.values()]; memo.set(key, r); return r;
}
function exact(arr) {
  let st = new Set(['0,0,0']);
  arr.forEach((c, i) => {
    const nx = new Set();
    for (const s of st) { const [m, d, j] = s.split(',').map(Number); for (const [a, b, k] of ways(c, i == 3)) if (j + k < 2) nx.add(`${Math.min(4, m + a)},${Math.min(4, d + b)},${j + k}`) }
    st = nx;
  });
  let best = 99;
  for (const s of st) { const [m, d, j] = s.split(',').map(Number); best = Math.min(best, 8 - 2 * m - Math.min(d, 4 - m) - j) }
  const all = arr.flat(), pairs = all.filter(c => c >= 2).length, kinds = all.filter(c => c).length;
  best = Math.min(best, 6 - pairs + Math.max(0, 7 - kinds));                                          // 七対子
  const yao = [arr[0][0], arr[0][8], arr[1][0], arr[1][8], arr[2][0], arr[2][8], ...arr[3]];
  return Math.min(best, 13 - yao.filter(c => c).length - (yao.some(c => c >= 2) ? 1 : 0));              // 国士無双
}

const ng = { core: [], syanten: [] }, dist = {};
const name = (i, j) => 'mpsz'[i] + (j + 1);
for (let k = 0; k < N; k++) {
  const suits = ['mpsz', 'mpsz', 'mz', 'mp', 'm'][k % 5], wall = [];
  for (const s of suits) for (let n = 1; n <= (s == 'z' ? 7 : 9); n++) for (let i = 0; i < 4; i++) wall.push(s + n);
  const h = []; for (let i = 0; i < 13; i++) h.push(wall.splice(Math.floor(Math.random() * wall.length), 1)[0]);
  const arr = [Array(9).fill(0), Array(9).fill(0), Array(9).fill(0), Array(7).fill(0)];
  for (const p of h) arr['mpsz'.indexOf(p[0])][p[1] - 1]++;

  const accept = f => { const base = f(arr), b = []; arr.forEach((r, i) => r.forEach((c, j) => { if (c < 4) { r[j]++; if (f(arr) < base) b.push(name(i, j)); r[j]-- } })); return base + ' ' + b.join(' ') };
  const sp = new Majiang.Shoupai(h);
  const t = accept(exact), a = Majiang.Util.xiangting(sp) + ' ' + Majiang.Util.tingpai(sp).join(' '), s = suits == 'mpsz' ? accept(syanten) : t;
  dist[t.split(' ')[0]] = (dist[t.split(' ')[0]] || 0) + 1;
  if (a != t) ng.core.push([h.sort().join(''), '審判', t, 'core', a]);
  if (s != t) ng.syanten.push([h.sort().join(''), '審判', t, 'syanten', s]);
}
console.log(`手牌 ${N}（シャンテン数の分布 ${JSON.stringify(dist)}）`);
console.log(`majiang-core の不一致 ${ng.core.length} / syanten の不一致 ${ng.syanten.length}`);
for (const x of [...ng.core.slice(0, 5), ...ng.syanten.slice(0, 3)]) console.log(' ', x.join(' | '));
process.exitCode = ng.core.length ? 1 : 0;
