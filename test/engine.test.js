'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Majiang, AI, Game, makeRule } = require('../src/majiang');
const { replay } = require('../src/position');
const { analyze, grade, safety, tileName } = require('../src/grade');
const { judge } = require('../src/judge');

const seat = { id: 0, qijia: 0, len: 0 };
// 東家(自分)の手牌と、他家の捨て牌から局面を作る
function pos(hand, zimo, rivers = {}, baopai = 'z1') {
  const log = [{ qipai: { zhuangfeng: 0, jushu: 0, changbang: 0, lizhibang: 0, defen: [25000, 25000, 25000, 25000], baopai, shoupai: [hand, '', '', ''] } }];
  for (const [l, ps] of Object.entries(rivers)) for (const p of ps) log.push({ zimo: { l: +l, p: +l ? '' : p.slice(0, 2) } }, { dapai: { l: +l, p: +l ? p : p + '_' } });
  if (zimo) log.push({ zimo: { l: 0, p: zimo } });
  return Object.assign(replay(log, seat), { log });
}
const cand = (a, p) => a.cands.find(c => c.p == p);
const hule = (hand, rong, o = {}) => Majiang.Util.hule(Majiang.Shoupai.fromString(hand), rong, Majiang.Util.hule_param(o));

test('点数: 代表的な手', () => {
  assert.equal(hule('m123p456s789m45z44', 'm6=', { menfeng: 1, lizhi: 1 }).defen, 2000);   // 立直平和
  assert.equal(hule('m123p456s789m45z11', 'm6=', { menfeng: 1, lizhi: 1 }).defen, 1300);   // 雀頭が場風なので平和なし・40符
  assert.equal(hule('m19p19s19z12345667', null, { menfeng: 1 }).hupai[0].name, '国士無双');
  assert.equal(hule('m19p19s19z1234567', 'z7=', { menfeng: 0 }).defen, 96000);             // 十三面はダブル役満(親)
  assert.equal(hule('m22p22s22z11223344', null, { menfeng: 1 })?.hupai?.[0]?.name, '門前清自摸和');
});

test('受け入れ: 両面+両面のイーシャンテン', () => {
  const a = analyze(pos('m23456p234s5678z1', 'z3'));
  assert.equal(a.best, 1);
  const z = a.cands.find(c => c.p == 'z3');
  assert.equal(z.xt, 1);
  // 自分で持っている枚数とドラ表示牌を除いて数える
  const seen = { m: [0,0,1,1,1,1,1], s: [0,0,0,0,0,1,1,1,1] };
  for (const t of z.tiles) assert.ok(t.n <= 4 - (seen[t.p[0]]?.[+t.p[1]] || 0), t.p + t.n);
});

test('受け入れ: テンパイ時の待ち枚数', () => {
  const a = analyze(pos('m23p234567s567z22', 'z4'));
  const c = a.cands.find(c => c.p == 'z4');
  assert.equal(c.xt, 0);
  assert.deepEqual(c.tiles, [{ p: 'm1', n: 4 }, { p: 'm4', n: 4 }]);
  assert.equal(grade(a, 'z4_').mark, '◎');
  assert.equal(grade(a, 'p2').mark, '×');
});

test('安全度: 現物・スジ・無スジ・リーチ後に通った牌', () => {
  const pl = pos('m1456p147s258z1234', 'z5', { 1: ['p4', 'm9*'], 2: ['s5'] });
  assert.equal(safety(pl, 'p4', 1).name, '現物');
  assert.equal(safety(pl, 's5', 1).name, '現物', 'リーチ後に他家が通した牌');
  assert.equal(safety(pl, 'p1', 1).name, 'スジ');
  assert.equal(safety(pl, 'p7', 1).name, 'スジ');
  assert.equal(safety(pl, 'm1', 1).name, '無スジ');
  assert.equal(safety(pl, 'm6', 1).name, '片スジ');
  assert.equal(safety(pl, 'm5', 1).name, '無スジ');
  assert.equal(safety(pl, 's8', 1).name, 'スジ');
});

test('採点: リーチに対して現物は◎、無スジの真ん中は×', () => {
  const a = analyze(pos('m159p147s258z1234', 'm5', { 1: ['p4', 'm9*'] }));
  assert.deepEqual(a.riichi, [1]);
  assert.equal(grade(a, 'p4').mark, '◎');
  assert.equal(grade(a, 'm5').mark, '×');
});

test('採点: 鳴いた手は役が残る形で数える', () => {
  // 東をポンしていれば、どの形でも役がある
  const a = analyze(pos('m234p23s2267,z111-', 'z3'));
  assert.equal(a.yaku, 'fixed');
  assert.equal(grade(a, 'z3_').mark, '◎');
  // 三色同順だけが役のテンパイ
  const b = analyze(pos('p67s123z55,m123-,p123-', 'z5', { 1: ['z5'] }));
  assert.equal(b.yaku, 'checked');
  assert.deepEqual([cand(b, 'z5').xt, cand(b, 'z5').n], [0, 8]);
  assert.equal(grade(b, 'z5_').mark, '◎');
  // 三色の片方だけで和了できる待ち(五筒なら役なし、八筒なら三色)
  const c = analyze(pos('p67s678z33,m678-,s234-', 'z4'));
  assert.deepEqual(cand(c, 'z4').tiles.map(t => t.p), ['p8']);
});

test('採点: 役がつかない形を良い形として褒めない', () => {
  // どう切っても役がないテンパイは採点しない
  const a = analyze(pos('m45s678z22,m123-,p456-', 'z4'));
  assert.equal(a.yaku, 'form');
  assert.equal(grade(a, 'z4_').g, null);
  // 役のある道が残っているときに、役なしテンパイを選んだら×
  const b = analyze(pos('m55p12367,m234-,s345-', 'p4'));
  assert.equal(b.yaku, 'checked');
  assert.deepEqual(cand(b, 'p1').tiles.map(t => t.p), ['p5', 'p8']);      // 断幺九
  assert.deepEqual([cand(b, 'p4').xt, cand(b, 'p4').n], [0, 0]);          // 一筒が残って役なし
  assert.equal(grade(b, 'p1').mark, '◎');
  assert.equal(grade(b, 'p4_').mark, '×');
});

test('採点: フリテンの待ちとロンできる待ちを、枚数だけで比べない', () => {
  const a = analyze(pos('m23456p123s789z22', 'm8', { 0: ['m1'] }));
  assert.equal(cand(a, 'm8').furiten, true);
  assert.equal(cand(a, 'm2').furiten, false);
  assert.equal(grade(a, 'm8_').mark, '○');
  assert.match(grade(a, 'm8_').why, /フリテン/);
  assert.equal(grade(a, 'm2').mark, '○');
});

test('採点: 待ちが1枚も残っていないテンパイは採点しない', () => {
  const a = analyze(pos('m13p234567s567z22', 'z4', { 1: ['m2', 'm2'], 2: ['m2', 'm2'] }));
  assert.equal(cand(a, 'z4').n, 0);
  assert.equal(grade(a, 'z4_').g, null);
  assert.equal(a.best, 1);
});

test('採点: 2人リーチでは、1人に現物の牌を、両方に危ない牌と同じ評価にしない', () => {
  const a = analyze(pos('m1199p2468s2468z1', 'z2', { 1: ['m1', 'p5*'], 2: ['s5*'] }));
  assert.deepEqual(a.riichi, [1, 2]);
  assert.ok(cand(a, 'm1').danger < cand(a, 'm9').danger);
});

test('採点: 「安全な順」の先頭は必ず◎', () => {
  const a = analyze(pos('m1234p5678s666z23', 'p9', { 1: ['p4*'] }));
  assert.equal(grade(a, a.bySafety[0].p).mark, '◎');
  const all = pos('m1234p5678s666z23', 'p9', { 1: ['p4*'] }), w = all._suanpai.suan_weixian_all(all.shoupai._bingpai);
  for (const c of a.cands) assert.ok(Math.abs(c.danger / 1.001 - w(c.p)) < 1e-9);
  const g = a.bySafety.map(c => grade(a, c.p).g);
  assert.equal(g[0], 3);
});

test('安全度: 壁とスジを混同しない', () => {
  const wall = pos('m4p147s258z123456', 'z7', { 1: ['m2', 'm2', 'p9*'], 2: ['m2', 'm2'] });
  assert.equal(safety(wall, 'm4', 1).name, '片側だけ壁');
  assert.equal(safety(wall, 'm1', 1).name, 'ノーチャンス');
  const one = pos('m14p147s258z12345', 'z7', { 1: ['m2', 'p9*'], 2: ['m2', 'm2'] });
  assert.equal(safety(one, 'm1', 1).name, 'ワンチャンス');
});

test('和了の見送り: 採点せず、和了できたことを知らせる', () => {
  const tsumo = pos('m23p234567s567z22', 'm4'), d = { at: tsumo.log.length, kind: 'zimo', hule: true, choice: { dapai: 'p2' } };
  const x = judge(tsumo.log, seat, d);
  assert.deepEqual([x.miss, x.r], [{ how: 'ツモ', p: 'm4' }, undefined]);
  assert.equal(judge(tsumo.log, seat, { ...d, choice: { hule: '-' } }), null);
  const ron = pos('m23p234567s567z22', null, { 3: ['m4'] });
  assert.deepEqual(judge(ron.log, seat, { at: ron.log.length, kind: 'fulou', p: 'm4-', hule: true, choice: {} }).miss, { how: 'ロン', p: 'm4' });
});

test('自分の席: 和了できたかどうかを判断の記録に残す', () => {
  const Human = require('../src/human');
  let seen = 0;
  const human = new Human((req, reply) => { if (req.hule && req.kind != 'end') seen++; reply(req.kind == 'zimo' ? { dapai: human.select_dapai().replace('*', '') } : {}) });
  let marked = 0;
  for (let i = 0; i < 40 && !seen; i++) { const g = new Game([human, new AI(), new AI(), new AI()], null, makeRule(0)); g.do_sync(); marked = human.decisions.filter(d => d.hule).length }
  assert.equal(marked > 0, seen > 0);
});

test('局面の再現: 手牌・捨て牌・残り枚数が一致する', () => {
  const Human = require('../src/human');
  let human, checked = 0;
  human = new Human((req, reply) => {
    if (req.kind == 'zimo') {
      const r = replay(human.log, human.seat);
      assert.equal(r.shoupai.toString(), human.shoupai.toString());
      assert.equal(r.shan.paishu, human.shan.paishu);
      assert.deepEqual(r.model.he.map(h => h._pai), human.model.he.map(h => h._pai));
      assert.deepEqual(r._suanpai._paishu, human._suanpai._paishu);
      checked++;
      return reply({ dapai: human.select_dapai() });
    }
    reply({});
  });
  for (let i = 0; i < 5; i++) new Game([human, new AI(), new AI(), new AI()], null, makeRule(0)).do_sync();
  assert.ok(checked > 20);
});

test('他家の手牌は記録に含まれない', () => {
  const Human = require('../src/human');
  const human = new Human((req, reply) => {
    for (const m of human.log) {
      if (m.qipai) m.qipai.shoupai.forEach((s, l) => l != human._menfeng && assert.equal(s, ''));
      const z = m.zimo || m.gangzimo; if (z && z.l != human._menfeng) assert.equal(z.p, '');
    }
    reply(req.kind == 'zimo' ? { dapai: req.dapai[0] } : {});
  });
  new Game([human, new AI(), new AI(), new AI()], null, makeRule(0)).do_sync();
});

test('牌の名前', () => {
  assert.equal(tileName('m0'), '赤五萬'); assert.equal(tileName('z6'), '發'); assert.equal(tileName('s9'), '九索');
});

test('受け入れの内訳: 見えている牌の場所と、引いたあとの形', () => {
  const { seenOf, afterDraw } = require('../src/grade');
  const p = pos('m23456p234s5678z1', 'z3', { 1: ['m7', 'm7'], 2: ['s9'] }, 'm4');
  assert.deepEqual(seenOf(p, 'm7'), { hand: 0, meld: 0, river: [0, 2, 0, 0], dora: 0, total: 2 });
  assert.equal(seenOf(p, 'm4').total, 2);                       // 自分の手1・ドラ表示1
  assert.equal(seenOf(p, 'm4').total, 4 - p._suanpai._paishu.m[4]);
  const a = analyze(p), z = a.cands.find(c => c.p == 'z3');
  assert.ok(z.all.some(t => t.p == 'm7') && z.tiles.find(t => t.p == 'm7').n == 2);
  const x = afterDraw(p, 'z3', 'm7');                           // 七萬を引いたら、東を切ってテンパイ(五索・八索待ち)
  assert.equal(x.p, 'z1'); assert.equal(x.xt, 0);
  assert.deepEqual(x.tiles.map(t => t.p), ['s5', 's8']);
  assert.deepEqual(afterDraw(pos('m23p234567s567z22', 'z4'), 'z4', 'm1'), { win: true });
});
