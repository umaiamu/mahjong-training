'use strict';
const test = require('node:test'), assert = require('node:assert');
const { AI, Game, makeRule } = require('../src/majiang');
const { replay } = require('../src/position');
const { tileName } = require('../src/grade');
const { cutWaits, cutWaitHTML } = require('../src/ui/cut-wait');
const { ronState } = require('../src/ui/wait');

// 東家(自分)の配牌と、そのあとの出来事から局面を作る
const pos = (hand, ...log) => replay([{ qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: 'z7', shoupai: [hand, '', '', ''] } }, ...log], { id: 0, qijia: 0, len: 0 });
const zimo = p => ({ zimo: { l: 0, p } });
const me = p => [zimo(p), { dapai: { l: 0, p: p + '_' } }];
const other = (l, p) => [{ zimo: { l, p: '' } }, { dapai: { l, p } }];
const cuts = (p, lizhi) => cutWaits(p, p.get_dapai(p.shoupai), lizhi);
const html = (p, lizhi) => cutWaitHTML(p, p.get_dapai(p.shoupai), lizhi);

const PINFU = 'm23p234567s567z22', KANCHAN = 'm24p234567s567z22';

test('切る牌ごとの待ちを、手牌の並び順で出す', () => {
  assert.deepEqual(cuts(pos('m2345p234567s567', zimo('m6'))).map(c => [c.p, c.waits]),
    [['m2', ['m3', 'm6']], ['m3', ['m2']], ['m5', ['m6']], ['m6', ['m2', 'm5']]]);
});

test('3通り以上あるときは、何通りあるかも出す', () => {
  assert.ok(html(pos('m2345p234567s567', zimo('m6'))).includes('全4通り'));
  assert.ok(!html(pos(KANCHAN, zimo('m5'))).includes('通り'));
});

test('切ってもテンパイにならないときは、何も出ない', () => {
  assert.equal(html(pos('m159p147s258z1234', zimo('z5'))), '');
});

test('役なし: 切ったあとの待ちごとに変わり、リーチをかけると消える', () => {
  const p = pos(KANCHAN, zimo('m5'));
  assert.deepEqual(cuts(p).map(c => [c.p, c.waits, c.noYaku]), [['m2', ['m3', 'm6'], []], ['m5', ['m3'], ['m3']]]);
  assert.equal(html(p).split('役なし').length, 2);
  assert.ok(!html(p, true).includes('役なし'));
});

test('役なし: 一部の待ちだけなら、その牌に印をつける', () => {
  const p = pos('m234p456z2255,s234-', zimo('z3')), [c] = cuts(p);
  assert.deepEqual([c.p, c.waits, c.noYaku], ['z3', ['z2', 'z5'], ['z2']]);
  assert.equal(html(p).split('<em>役なし</em>').length, 2);
});

test('フリテン: 前に切った牌でも、これから切る牌でも', () => {
  assert.equal(cuts(pos(PINFU, ...me('m1'), zimo('z3')))[0].furiten, true);
  const drawn = cuts(pos(PINFU, zimo('m1')));                       // 和了の形から一萬を切る
  assert.deepEqual(drawn.at(-1), { p: 'm1', waits: ['m1', 'm4'], furiten: true, noYaku: [] });
});

test('フリテン: 見逃しは次に切ると解けるが、リーチ中は解けない', () => {
  assert.equal(cuts(pos(PINFU, ...me('z3'), ...other(1, 'm4'), zimo('z4')))[0].furiten, false);
  assert.equal(cuts(pos(PINFU, zimo('z3'), { dapai: { l: 0, p: 'z3_*' } }, ...other(1, 'm4'), zimo('z4')))[0].furiten, true);
});

test('赤と赤でない5は1つにまとめ、赤しかなければ赤で出す', () => {
  assert.deepEqual(cuts(pos('m23p055678s567z22', zimo('p5'))).map(c => c.p), ['p5', 'p8']);
  assert.deepEqual(cuts(pos('m23p234567s567z22', zimo('m0'))).map(c => c.p), ['m2', 'm0']);
});

// 残り枚数を、自分から見えている牌(手牌、捨て牌、鳴いた牌、ドラ表示)から数え直す
function left(player, w) {
  const m = player.model, seen = [...m.shan.baopai];
  for (const s of 'mpsz') player.shoupai._bingpai[s].forEach((n, i) => { if (i) for (let k = 0; k < n; k++) seen.push(s + i) });
  for (const h of m.he) seen.push(...h._pai.filter(p => !/[+=\-]$/.test(p)));
  for (const sp of m.shoupai) for (const f of sp._fulou) seen.push(...f.match(/\d/g).map(n => f[0] + n));
  return 4 - seen.filter(p => p[0] + (+p[1] || 5) == w).length;
}

test('自動対局のどの場面でも、切る前に出した待ちと印が、切ったあとの「待ち」と一致する', () => {
  let same = 0, none = 0;
  class Watch extends AI {
    action(msg, cb) {
      if (this.before) this.check();          // 前の打牌がすべて反映されたあとに比べる
      if (msg.dapai && msg.dapai.l == this._menfeng) {
        const lizhi = msg.dapai.p.endsWith('*'), rows = cuts(this, lizhi), text = html(this, lizhi);
        const nums = [...text.matchAll(/aria-label="([^"]+)"><use[^>]*><\/svg><\/span>(\d)枚/g)].map(x => [x[1], +x[2]]);
        assert.deepEqual(nums, rows.flatMap(r => r.waits.map(w => [tileName(w), left(this, w)])));
        this.before = { rows, p: msg.dapai.p[0] + (+msg.dapai.p[1] || 5) };
      }
      super.action(msg, cb);
    }
    check() {
      const { rows, p } = this.before, s = ronState(this), r = rows.find(r => r.p[0] + (+r.p[1] || 5) == p);
      this.before = null;
      assert.equal(!!r, s.waits.length > 0, `${this.shoupai} ${p}`);
      if (!r) return none++;
      assert.deepEqual([r.waits, r.furiten, r.noYaku], [s.waits, s.river.length > 0 || s.missed, s.noYaku], `${this.shoupai} ${p}`);
      same++;
    }
  }
  for (let i = 0; i < 4; i++) new Game([0, 1, 2, 3].map(() => new Watch()), null, makeRule(0)).do_sync();
  assert.ok(same > 0 && none > 0, `${same} ${none}`);
});
