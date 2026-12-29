'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
require('../src/majiang');
const { replay } = require('../src/position');
const { analyze, grade } = require('../src/grade');
const { markHTML, verdictHTML, ukeireHTML, askHTML } = require('../src/ui/review');
const { kindOf, newDraft } = require('../src/ui/ask');
const { keep } = require('../src/ui/fold');

const scene = (shoupai, zimo, p) => {
  const player = replay([{ qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai: 'z7', shoupai: [shoupai, '', '', ''] } }, { zimo: { l: 0, p: zimo } }], { id: 0, qijia: 0, len: 0 });
  const a = analyze(player);
  return { player, a, r: grade(a, p) };
};
const one = scene('m24p234567s567z22', 'm5', 'm2'), two = scene('m13p234567s567z22', 'p9', 'p9');
const uk = (x, open, st) => ukeireHTML(x.player, x.a, x.r.p, st, open);
const isOpen = s => /^<details [^>]*\bopen>/.test(s);
// 枠と見出しを外した中身
const inner = s => s.replace(/^<section[^>]*><h3>.*?<\/h3>|^<details[^>]*><summary>.*?<\/summary><div class="fold-in">/s, '').replace(/<\/section>$|<\/div><\/details>$/, '');

test('閉じていても開いていても、内訳の中身はふつうの枠と同じ', () => {
  for (const x of [one, two]) for (const st of [{}, { t: x.a.cands.find(c => c.p == x.r.p).tiles[0].p }]) {
    const plain = uk(x, undefined, st);
    assert.ok(plain.startsWith('<section') && plain.includes('data-uk='));
    for (const open of [{}, { uk: true }]) assert.equal(inner(uk(x, open, st)), inner(plain));
  }
});

test('最初は閉じていて、開くと次の場面でも開いたまま。もう一度閉じれば閉じたまま', () => {
  const open = {};
  assert.ok(!isOpen(uk(one, open)));
  keep(open, { dataset: { fold: 'uk' }, open: true });
  assert.ok(isOpen(uk(one, open)) && isOpen(uk(two, open)));
  assert.ok(!isOpen(askHTML(newDraft(), kindOf('reason'), '題', false, open)), 'ほかの枠は開かない');
  keep(open, { dataset: { fold: 'uk' }, open: false });
  assert.ok(!isOpen(uk(two, open)));
});

test('控えがないとき(PC、復習)や、ほかの details では何もしない', () => {
  assert.doesNotThrow(() => keep(undefined, { dataset: { fold: 'uk' }, open: true }));
  const open = {};
  keep(open, { dataset: {}, open: true });
  assert.deepEqual(open, {});
});

test('印と理由は、別に出すときも1回だけで、文は同じ', () => {
  const { player, a, r } = one, mark = markHTML(r, null);
  assert.ok(mark.includes(r.mark) && mark.includes(r.why));
  assert.ok(verdictHTML(player, a, r, null).includes(mark));
  assert.ok(!verdictHTML(player, a, r, null, true).includes('class="verdict"'));
});
