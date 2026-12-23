'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { Shoupai } = require('@kobalab/majiang-core');
const { drillHintHTML } = require('../src/ui/review');

function check(hand, rivers, expected) {
  const shoupai = Shoupai.fromString(hand);
  const player = { _menfeng: 0, shoupai, model: {
    he: rivers.map(_pai => ({ _pai })), shoupai: rivers.map(() => ({ lizhi: false })),
  } };
  const first = drillHintHTML(player, 1);
  assert.match(first, /次のヒント/);
  assert.doesNotMatch(first, expected);
  const second = drillHintHTML(player, 2);
  assert.match(second, expected);
  assert.doesNotMatch(second.replace("手牌の中", ""), /次のヒント|[mpsz]\d|[萬筒索東南西北白發中]/);
  assert.doesNotMatch(drillHintHTML(player), /次のヒント|drill-second/);
}

test('数字の連続には赤牌も含め、字牌や種類をまたぐ数字を含めない', () => {
  check('m139p159s137z12345', [['m1*'], [], [], []], /続く数字はありません/);
  check('m139p109s137z12345', [[], [], [], []], /続く数字はありません/);
  check('m139p409s137z12345', [[], [], [], []], /続く数字の両端/);
});

test('リーチした相手ごとに赤牌と通常牌を同じ数字として照合する', () => {
  check('m139p109s137z12345', [[], ['p5'], ['s2_*'], []], /同じ牌はありません/);
  check('m139p109s137z12345', [[], [], ['s2_*'], ['p5', 'm2*']], /同じ牌があります/);
  check('m139p159s137z12345', [[], ['p0_*'], [], []], /同じ牌があります/);
});
