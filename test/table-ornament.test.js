'use strict';
// 四隅の飾りが、鳴いた牌や伏せ牌を隠さないこと(#24)。飾りの大きさと、牌の置き場所のすきまを style.css から読んで比べる
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');

const css = fs.readFileSync(path.join(__dirname, '../src/ui/style.css'), 'utf8');
const rule = sel => css.split('\n').find(l => l.startsWith(sel + '{'));

test('四隅の飾りは、牌の来ない隅に収まる', () => {
  const rack = rule('.rack'), orn = rule('.orn');
  const [left, right] = ['left', 'right'].map(k => +rack.match(new RegExp(`${k}:calc\\(var\\(--w\\)\\*([\\d.]+)\\)`))[1]);
  for (const k of ['width', 'height']) {
    const m = orn.match(new RegExp(`[;{]${k}:calc\\(var\\(--w\\)\\*([\\d.]+) - (\\d+)px\\)`));
    assert.ok(m, `飾りの ${k} が、牌の大きさ(--w)から決まっていない`);
    const [, n, px] = m;
    assert.ok(+n <= Math.min(left, right), `${k} が牌の置き場所にかかる`);
    for (const c of 'abcd') {                     // 縁からの位置と大きさを足しても、すきまを超えない
      const at = css.match(new RegExp(`\\.orn\\.${c}\\{(?:left|right):(\\d+)px;(?:top|bottom):(\\d+)px`));
      assert.ok(+at[1] <= +px && +at[2] <= +px, `飾り ${c} の位置`);
    }
  }
});

test('飾りは牌より手前に描かない', () => assert.doesNotMatch(rule('.orn'), /z-index:\s*[1-9]/));
