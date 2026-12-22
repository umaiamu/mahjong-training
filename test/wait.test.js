'use strict';
const test = require('node:test'), assert = require('node:assert');
const { AI, Game, makeRule } = require('../src/majiang');
const { replay } = require('../src/position');
const { ronState, reasonText, waitHTML } = require('../src/ui/wait');
const { split } = require('../src/ui/terms');

const seat = { id: 0, qijia: 0, len: 0 };
// 東家(自分)の配牌と、そのあとの出来事から局面を作る
const pos = (hand, ...log) => replay([{ qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: 'z7', shoupai: [hand, '', '', ''] } }, ...log], seat);
const me = (p, d = p + '_') => [{ zimo: { l: 0, p } }, { dapai: { l: 0, p: d } }];
const other = (l, p) => [{ zimo: { l, p: '' } }, { dapai: { l, p } }];
const why = player => reasonText(ronState(player));

const PINFU = 'm23p234567s567z22';         // 待ちは一萬と四萬。どちらでも平和がつく

test('役があり、フリテンでもなければ、理由は出ない', () => {
  const s = ronState(pos(PINFU, ...me('z3')));
  assert.deepEqual(s, { waits: ['m1', 'm4'], river: [], missed: false, lizhi: false, noYaku: [] });
  assert.equal(reasonText(s), '');
  assert.ok(!waitHTML(pos(PINFU, ...me('z3'))).includes('<p>'));
});

test('テンパイしていないとき、自分のツモ番では何も出ない', () => {
  assert.equal(waitHTML(pos('m159p147s258z1234', ...me('z5'))), '');
  assert.equal(waitHTML(pos(PINFU, { zimo: { l: 0, p: 'z3' } })), '');
});

test('フリテン: 自分で切った牌が待ちなら、どの待ちもロンできない', () => {
  const p = pos(PINFU, ...me('m1'));
  assert.equal(p.allow_hule(p.shoupai, 'm4='), false);
  assert.equal(why(p), 'フリテン：自分で一萬を切ったので、どの待ちもロンできません');
  assert.equal(why(pos(PINFU, ...me('m1'), ...other(1, 'z3'), ...me('m4'))), 'フリテン：自分で待ち牌を切ったので、ロンできません');
});

test('フリテン: 切った直後の描画でも、もう出ている', () => {
  const p = pos(PINFU), seen = [];
  p._view = { update: () => seen.push(why(p)) };
  for (const m of me('m1')) p.action(m);
  assert.match(seen.at(-1), /^フリテン：自分で一萬/);
});

test('フリテン: 待ち牌が出たあとは、次に自分が切るまで', () => {
  const log = [...me('z3'), ...other(1, 'm4')], p = pos(PINFU, ...log);
  assert.equal(p.allow_hule(p.shoupai, 'm1='), false);
  assert.equal(why(p), 'フリテン：待ち牌が出たので、次に切るまでロンできません');
  const q = pos(PINFU, ...log, ...me('z4'));
  assert.equal(q.allow_hule(q.shoupai, 'm1='), true);
  assert.equal(why(q), '');
});

test('フリテン: リーチ中に待ち牌が出たあとは、切っても戻らない', () => {
  const p = pos(PINFU, ...me('z3', 'z3_*'), ...other(1, 'm4'), ...me('z4'));
  assert.equal(p.allow_hule(p.shoupai, 'm1='), false);
  assert.equal(why(p), 'フリテン：リーチ後に待ち牌が出たので、もうロンできません');
});

const NOYAKU = 'm24p234567s567z22';        // カンチャンなので平和がつかない

test('役なし: リーチをかければ理由は消える', () => {
  const p = pos(NOYAKU, ...me('z3'));
  assert.equal(p.allow_hule(p.shoupai, 'm3='), false);
  assert.equal(why(p), '役なし：このままでは役がないので、ロンできません');
  assert.equal(why(pos(NOYAKU, ...me('z3', 'z3_*'))), '');
});

test('役なし: 山が残っていなければ、河底で役がつく', () => {
  const p = pos(NOYAKU, ...me('z3'));
  p.shan.paishu = 0;
  assert.equal(p.allow_hule(p.shoupai, 'm3='), true);
  assert.equal(why(p), '');
});

test('役なし: 一部の待ちだけ役がつかないときは、その牌に印をつける', () => {
  // 白と南のシャンポン待ち。南家ではないので、南では役がつかない
  const p = pos('m234p456z2255,s234-', ...me('z3')), s = ronState(p);
  assert.deepEqual([s.waits, s.noYaku], [['z2', 'z5'], ['z2']]);
  assert.equal(p.allow_hule(p.shoupai, 'z2='), false);
  assert.equal(p.allow_hule(p.shoupai, 'z5='), true);
  assert.equal(reasonText(s), '役なし：印のある牌では役がないので、ロンできません');
  assert.equal(waitHTML(p).split('<em>役なし</em>').length, 2);
});

test('フリテンと役なしが重なったら、両方を出す', () => {
  const p = pos(NOYAKU, ...me('m3'));
  assert.equal(why(p), 'フリテン・役なし：このままではロンできません');
  assert.deepEqual(split(why(p)).filter(x => x.k).map(x => x.k), ['フリテン', '役なし']);
});

test('自動対局のどの場面でも、理由の有無が和了判定と一致する', () => {
  const count = { ok: 0, river: 0, missed: 0, noYaku: 0 };
  class Watch extends AI {
    action(msg, cb) {
      if (this._model.shoupai?.[this._menfeng] && !msg.qipai) this.check();      // 前の出来事がすべて反映されたあとに比べる
      super.action(msg, cb);
    }
    check() {
      const s = ronState(this);
      for (const p of s.waits) {
        const blocked = s.river.length > 0 || s.missed || s.noYaku.includes(p);
        assert.equal(this.allow_hule(this.shoupai, p + '='), !blocked, `${this.shoupai} ${p}`);
        assert.equal(!!reasonText(s), s.river.length > 0 || s.missed || s.noYaku.length > 0);
        count[s.river.length ? 'river' : s.missed ? 'missed' : blocked ? 'noYaku' : 'ok']++;
      }
    }
  }
  for (let i = 0; i < 4; i++) new Game([0, 1, 2, 3].map(() => new Watch()), null, makeRule(0)).do_sync();
  assert.ok(count.ok > 0, JSON.stringify(count));
});
