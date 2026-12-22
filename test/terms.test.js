'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { TERMS, ALIAS, split } = require('../src/ui/terms');
const { XT } = require('../src/grade');

const words = s => split(s).filter(p => typeof p != 'string').map(p => p.k);

test('長い言葉を先に拾う', () => {
  assert.deepEqual(words('片スジで、無スジよりは安全'), ['片スジ', '無スジ']);
  assert.deepEqual(split('イーシャンテンに戻る'), [{ w: 'イーシャンテン', k: 'シャンテン数' }, 'に戻る']);
  assert.deepEqual(words('ダマテンにする'), ['ヤミテン']);
});

test('同じ用語は最初の1回だけ', () => {
  const seen = new Set();
  assert.deepEqual(split('スジとスジ', seen).map(p => p.k || p), ['スジ', 'とスジ']);
  assert.deepEqual(split('スジ', seen), ['スジ']);       // 前の段落で拾った用語は拾わない
});

test('画面に出る安全度の名前と、シャンテンの呼び名は、どれも用語集にある', () => {
  for (const w of ['現物', 'スジ', 'ノーチャンス', 'スジと壁', 'ワンチャンス', '片スジ', '片側だけ壁', '無スジ', '字牌', 'フリテン', '役なし', '待ち切れ', '見送り', '受け入れ'])
    assert.ok(ALIAS[w], w);
  for (const n of [0, 1, 2, 3]) assert.equal(words(XT(n)).length, 1, XT(n));
});

test('説明が空の用語はない', () => {
  for (const [k, t] of Object.entries(TERMS)) assert.ok(t.text.length > 10, k);
});
