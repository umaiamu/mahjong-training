'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Shoupai, Util } = require('@kobalab/majiang-core');
const Riichi = require('riichi');
const { breakdown, fuHTML } = require('../src/ui/fu');

function win(shoupai, ron = false, lizhi = 0) {
  const sp = Shoupai.fromString(shoupai);
  const tile = sp._zimo;
  if (ron) sp.dapai(tile);
  return { shoupai, l: 1, baojia: ron ? 3 : null,
    ...Util.hule(sp, ron ? tile + '=' : null, Util.hule_param({ lizhi })) };
}

test('同点・同翻・同符は先の分解。二萬の雀頭なら両面、五萬ならカンチャン', () => {
  const u = win('m2234445556m3,z7777');
  assert.equal(Util.hule_mianzi(Shoupai.fromString(u.shoupai)).length, 2);
  assert.equal(u.fu, 60);
  const rows = Object.fromEntries(breakdown(u, 0));
  assert.equal(rows['二萬の雀頭'], 0);
  assert.equal(rows['両面待ち'], 0);
  assert.equal(rows['自分でそろえた中のカン'], 32);
  assert.equal(rows['10符単位に切り上げ'], 6);
});

test('七対子・平和ツモは固定。採点と違う結果や役満は出さない', () => {
  const u = win('m1122p3344s5566z7z7');
  assert.deepEqual(breakdown(u, 0), [['七対子は切り上げず、一律', 25]]);
  const p = win('m123456p234s5567s8');
  assert.equal(p.fu, 20);
  assert.equal(Object.fromEntries(breakdown(p, 0))['平和のツモは加算なし'], 0);
  for (const change of [{fu:30},{fanshu:3},{defen:1000},{hupai:[]},{damanguan:1}])
    assert.equal(fuHTML({...p,...change}, {zhuangfeng:0,shan:{baopai:[]}}), '');
});

// tools/crosscheck.js と同様、riichi の分解のうち鳴いていない部分だけで待ちを見る。
test('辺張と雀頭と刻子を riichi の分解から照合する', () => {
  const r = new Riichi('12m456p345s55z777z+3m+12');
  r.calc();
  const sets = r.currentPattern;
  const rows = Object.fromEntries(breakdown(win('m12p456s345z55777m3', true), 0));
  assert.equal(rows['ペンチャン待ち'], sets.some(v => v[0]=='1m' && v[2]==r.agari) ? 2 : 0);
  assert.equal(rows['白の雀頭'], sets.includes('5z') ? 2 : 0);
  assert.equal(rows['自分でそろえた中の刻子'], sets.some(v => v.length==1 && v[0]=='7z') ? 8 : 0);
  assert.equal(rows['鳴かずにロン'], !r.isTsumo && r.isMenzen() ? 10 : 0);
  assert.equal(rows['10符単位に切り上げ'], 8);
});

test('鳴いた456索の真ん中でロンしても、手の中は34索の両面', () => {
  const r = new Riichi('456m234p6634s+5s+456s+12');
  const u = win('m456p234s6634s5,s4-56', true);
  assert.equal(r.calc().fu, u.fu);
  const closed = r.currentPattern.slice(0, -r.furo.length);
  assert.equal(closed.some(v => v[1] == r.agari), false);
  assert.equal(r.currentPattern.at(-1)[1], r.agari);
  const rows = breakdown(u, 0);
  assert.equal(rows.filter(([k,n]) => k.endsWith('順子') && !n).length, 4);
  assert.equal(Object.fromEntries(rows)['両面待ち'], 0);
  assert.deepEqual(rows.at(-1), ['鳴いてロンで20符なら30符に調整', 10]);
});

test('固定シードの和了形で切り上げを含む合計を照合', () => {
  let seed = 13, checked = 0;
  const pick = n => (seed = seed * 16807 % 2147483647) % n;
  for (let i = 0; i < 2500; i++) {
    const tiles = [];
    for (let j = 0; j < 5; j++) {
      const s = 'mpsz'[pick(4)], seq = j < 4 && s != 'z' && pick(2);
      const n = 1 + pick(seq || s == 'z' ? 7 : 9);
      for (let k = 0; k < (j == 4 ? 2 : 3); k++) tiles.push(s + (seq ? n+k : n));
    }
    if (tiles.some(t => tiles.filter(x => x == t).length > 4)) continue;
    tiles.push(...tiles.splice(pick(14), 1));
    const u = win(tiles.join(''), !!pick(2), 1);
    if (u.damanguan || u.fanshu >= 13) continue;
    assert.equal(breakdown(u, 0).reduce((sum, [,fu]) => sum + fu, 0), u.fu, u.shoupai);
    checked++;
  }
  assert.ok(checked > 1500);
});
