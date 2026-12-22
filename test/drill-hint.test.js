'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { drillHintHTML } = require('../src/ui/review');

function player() {
  return { _menfeng: 1, model: {
    he: Array.from({ length: 4 }, () => ({ _pai: [] })),
    shoupai: Array.from({ length: 4 }, () => ({ lizhi: false })),
  } };
}

test('復習の初期表示にはヒントのボタンだけを出す', () => {
  assert.equal(drillHintHTML(player()), '<button type="button" id="drill-hint">ヒント</button>');
});

test('相手のリーチの有無で見るところを一つだけ示し、牌名を出さない', () => {
  const p = player();
  p.model.he[1]._pai.push('p3*');
  assert.equal(drillHintHTML(p, true),
    '<p role="status">手牌の中で、同じ種類の数字が続いているところを探してみましょう。</p>');
  p.model.he[2]._pai.push('m5_*');
  const hint = '<p role="status">リーチした相手の捨て牌に、手牌と同じ牌があるか見てみましょう。</p>';
  assert.equal(drillHintHTML(p, true), hint);
  p.model.he[2]._pai = [];
  p.model.shoupai[3].lizhi = true;
  assert.equal(drillHintHTML(p, true), hint);
});
