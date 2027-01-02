'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { replay } = require('../src/position');
const { grade, tileName } = require('../src/grade');
const { prepare, hint, score } = require('../src/ui/rethink');

const seat = { id: 0, qijia: 0, len: 0 };
const log = [{ qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0,
  defen: Array(4).fill(25000), baopai: 'z7', shoupai: ['m24p234567s567z22', '', '', ''] } },
  { zimo: { l: 0, p: 'm5' } }];
const { model, shoupai } = replay(log, seat);
const h = { log, seat, model, shoupai };
const req = { kind: 'zimo' };
const a = prepare(true, req, h);

test('×だけを止め、理由にも候補の牌名を出さない', () => {
  for (const c of a.cands) {
    const reason = hint(a, c.p);
    assert.equal(!!reason, grade(a, c.p).g === 0);
    for (const other of a.cands) assert.ok(!reason.includes(tileName(other.p)));
  }
});

test('実戦の選択と河を変えず、最初の選択と時間で採点する', () => {
  const first = { choice: { dapai: 'p2' }, ms: 1250 };
  const d = { kind: 'zimo', at: log.length, choice: { dapai: 'm2' }, ms: 15000 };
  const played = [...log, { dapai: { l: 0, p: 'm2' } }];
  const x = score(played, seat, d, first);
  assert.equal(x.r.g, 0);
  assert.deepEqual(x.r, grade(a, 'p2'));
  assert.equal(x.d.ms, 1250);
  assert.equal(x.actual, 'm2');
  assert.equal(d.choice.dapai, 'm2');
  assert.equal(replay(played, seat).model.he[0]._pai[0], 'm2');
  assert.ok(score(played, seat, d).r.gold > x.r.gold);
  assert.deepEqual(score(log, seat, { ...d, ...first }, first).r, x.r);
});

test('設定オフ、和了できる番、鳴き判断、自分や他家のリーチ後は見直さない', () => {
  assert.equal(prepare(false, req, h), null);
  assert.equal(prepare(true, { ...req, hule: true }, h), null);
  assert.equal(prepare(true, { kind: 'fulou' }, h), null);
  assert.equal(prepare(true, req, { ...h, shoupai: { lizhi: true } }), null);
  assert.equal(prepare(true, req, { ...h, model: { he: [{ _pai: [] }, { _pai: ['s1*+'] }] } }), null);
});

test('リーチ後に和了もカンもできないときは画面を経由せずツモ切り', () => {
  const Human = require('../src/human');
  const { makeRule } = require('../src/majiang');
  const human = new Human(() => assert.fail('自動打牌で判断を求めた'));
  human.action({ kaiju: { id: 0, rule: makeRule(0), title: '', player: ['', '', '', ''], qijia: 0 } }, () => {});
  human.action(log[0], () => {});
  human.shoupai._lizhi = true;
  let reply;
  human.action(log[1], r => { reply = r });
  assert.deepEqual(reply, { dapai: 'm5_' });
  assert.equal(human.decisions.length, 0);
});
