'use strict';
/*
 * 打牌の採点。
 *   計算で決まるもの: シャンテン数 / 受け入れ枚数 / 役の有無 / フリテン / 現物  → 印(◎○△×)の根拠にする
 *   目安・参考:       現物以外の危険度 / CPUの選択と評価値                    → 分けて持ち、画面でも分けて見せる
 *   計算だけでは良し悪しを言えない場面は、印をつけない(g = null)
 */
const { Majiang } = require('./majiang');

const key = p => p[0] + (+p[1] || 5);

// リーチ者 l に対する牌 p の安全度。rank 0 だけが確定で、1以上は見えている牌からの目安
function safety(player, p, l) {
  const sp = player._suanpai, s = p[0], n = +p[1] || 5, out = sp._dapai[l], live = sp._paishu[s];
  if (out[s + n]) return { rank: 0, name: '現物' };
  if (s == 'z') {
    return { rank: live[n] <= 1 ? 1 : live[n] == 2 ? 2 : 4, name: `字牌(残り${live[n]}枚)` };
  }
  // この牌で当たる両面は最大2つ。それぞれが スジ / 壁 / ワンチャンス / 残っている のどれか
  const side = (suji, a, b) => out[s + suji] ? 'suji' : !live[a] || !live[b] ? 'wall' : live[a] == 1 || live[b] == 1 ? 'one' : 'live';
  const sides = [];
  if (n >= 4) sides.push(side(n - 3, n - 2, n - 1));
  if (n <= 6) sides.push(side(n + 3, n + 1, n + 2));
  const alive = sides.filter(x => x == 'one' || x == 'live'), base = n == 1 || n == 9 ? 1 : n == 2 || n == 8 ? 2 : 3;
  if (!alive.length) return { rank: base, name: sides.every(x => x == 'suji') ? 'スジ' : sides.every(x => x == 'wall') ? 'ノーチャンス' : 'スジと壁' };
  if (alive.every(x => x == 'one')) return { rank: 3, name: 'ワンチャンス' };
  if (alive.length < sides.length)  return { rank: 4, name: sides.includes('suji') ? '片スジ' : '片側だけ壁' };
  return { rank: base == 3 && sides.length == 2 ? 5 : 4, name: '無スジ' };
}

// リーチ者ごとの危険度(CPUと同じ計算)。複数リーチは、一番危ない相手を優先し、同じなら合計で比べる
function dangerOf(suan, riichi, bing) {
  const tables = riichi.map(l => {
    const w = {}; let sum = 0;
    for (const s of ['m', 'p', 's', 'z']) for (let n = 1; n < suan._paishu[s].length; n++) sum += w[s + n] = suan.suan_weixian(s + n, l, bing[s][n]);
    const k = 100 / (sum || 1) * (l == 0 ? 1.5 : 1);
    return p => w[key(p)] * k;
  });
  return p => { const d = tables.map(f => f(p)); return Math.max(...d) + d.reduce((a, b) => a + b) / 1000 };
}

// 判断時点の局面を調べ、切れる牌すべての数字を出す
function analyze(player) {
  const sp = player.shoupai, suan = player._suanpai, me = player._menfeng, zf = player.model.zhuangfeng;
  const { xiangting, tingpai } = Majiang.Util;
  const uniq = a => [...new Set(a.map(p => p.slice(0, 2)))];
  const accept = h => uniq(tingpai(h) || []).map(p => ({ p, n: suan._paishu[p[0]][p[1]] }));

  // 鳴いた手は役がないと和了できない。役牌を鳴いていれば役は確定、そうでなければ和了判定で1枚ずつ確かめる
  const open = !sp.menqian;
  const fixed = open && sp._fulou.some(m => m[0] == 'z' && (m[1] >= 5 || m[1] == zf + 1 || m[1] == me + 1));
  const wins = (h, q) => Majiang.Game.allow_hule(player._rule, h.clone().zimo(q), null, zf, me, false, true);
  const memo = new Map();
  const readyWithYaku = h => {
    const k = h.toString();
    if (!memo.has(k)) memo.set(k, xiangting(h) == 0 && accept(h).some(t => t.n > 0 && wins(h, t.p)));
    return memo.get(k);
  };
  const leadsToYaku = (h, q) => { const g = h.clone().zimo(q); return uniq(g.get_dapai()).some(d => readyWithYaku(g.clone().dapai(d))) };

  const riichi = [0, 1, 2, 3].filter(l => l != me && suan._lizhi[l]);
  const danger = riichi.length && dangerOf(suan, riichi, sp._bingpai);
  const info = [], ai = player.select_dapai(info) || '';

  const cands = uniq(player.get_dapai(sp)).map(p => {
    const h = sp.clone().dapai(p), xt = xiangting(h), all = accept(h);
    let tiles = all;
    const c = { p, xt, all };
    if (xt == 0) c.furiten = all.some(t => suan._dapai[me][t.p] || t.p == key(p));
    if (open && !fixed && xt <= 1) {
      tiles = all.filter(t => xt ? t.n > 0 && leadsToYaku(h, t.p) : wins(h, t.p));
      c.noYaku = !tiles.length;                 // 形は進んでいても、役のある和了につながらない
      c.cut = all.filter(t => t.n > 0 && !tiles.includes(t));   // 形は進むが役がつかない牌
    }
    c.tiles = tiles.filter(t => t.n > 0);
    c.n = c.tiles.reduce((a, t) => a + t.n, 0);
    c.ev = info.find(i => i.p == p && !i.m)?.ev ?? null;
    if (riichi.length) {
      c.safe = riichi.map(l => ({ l, ...safety(player, p, l) }));
      c.rank = Math.max(...c.safe.map(s => s.rank));
      c.danger = danger(p);
    }
    return c;
  });

  const min = Math.min(...cands.map(c => c.xt)), live = cands.filter(c => c.n > 0);
  // yaku: closed=門前 / fixed=役牌で確定 / checked=役を1枚ずつ確認 / form=役が見えず形だけ
  const yaku = !open ? 'closed' : fixed ? 'fixed' : min <= 1 && live.some(c => c.xt <= 1) ? 'checked' : 'form';
  const best = live.length ? Math.min(...live.map(c => c.xt)) : min;
  const maxN = Math.max(0, ...live.filter(c => c.xt == best).map(c => c.n));
  if (!open && best < 3) {
    const paishu = suan.get_paishu();
    for (const c of cands) if (c.ev == null && c.xt == best) c.ev = player.eval_shoupai(sp.clone().dapai(c.p), paishu);
  }
  const step = c => c.n ? c.xt : 50 + c.xt;     // 受け入れのない候補は後ろへ
  cands.sort((a, b) => step(a) - step(b) || b.n - a.n || (b.ev || 0) - (a.ev || 0));

  return {
    cands, best, maxN, riichi, open, yaku,
    bySafety: riichi.length ? [...cands].sort((a, b) => a.danger - b.danger || step(a) - step(b) || b.n - a.n) : null,
    ai: { p: ai.slice(0, 2), lizhi: ai.slice(-1) == '*' },
    left: player.shan.paishu,
  };
}

// 牌 p が、自分から見えている場所と枚数。{ hand:自分の手, meld:鳴いた面子(全員), river:[自分,下家,対面,上家]の捨て牌, dora:ドラ表示 }
// 合計は「4 - 残り枚数」と一致する。鳴かれた捨て牌は、面子の側で数える
function seenOf(player, p) {
  const s = p[0], n = +p[1] || 5, me = player._menfeng, m = player.model;
  const same = q => q[0] == s && (+q[1] || 5) == n;
  const inMeld = f => f[0] == s ? (f.match(/\d/g) || []).filter(d => (+d || 5) == n).length : 0;
  const out = { hand: player.shoupai._bingpai[s][n], meld: 0, river: [0, 0, 0, 0], dora: player.shan.baopai.filter(same).length };
  for (let l = 0; l < 4; l++) {
    for (const f of m.shoupai[l]._fulou) out.meld += inMeld(f);
    for (const q of m.he[l]._pai) if (same(q) && !/[+=\-]$/.test(q)) out.river[(l + 4 - me) % 4]++;
  }
  out.total = out.hand + out.meld + out.dora + out.river.reduce((a, b) => a + b, 0);
  return out;
}

// d を切ったあとに q を引いたら、どう切るのが一番進むか(役は見ず、形だけ)
// { win:true } か { p:切る牌, xt, n:受け入れ枚数, tiles }
function afterDraw(player, d, q) {
  const { xiangting, tingpai } = Majiang.Util, suan = player._suanpai;
  const h = player.shoupai.clone().dapai(d).zimo(q);
  if (xiangting(h) < 0) return { win: true };
  const left = t => suan._paishu[t[0]][t[1]] - (key(t) == key(q) ? 1 : 0);
  let best = null;
  for (const p of [...new Set(h.get_dapai().map(x => x.slice(0, 2)))]) {
    const g = h.clone().dapai(p), xt = xiangting(g);
    const tiles = [...new Set((tingpai(g) || []).map(t => t.slice(0, 2)))].map(t => ({ p: t, n: left(t) })).filter(t => t.n > 0);
    const n = tiles.reduce((a, t) => a + t.n, 0);
    if (!best || xt < best.xt || xt == best.xt && n > best.n) best = { p, xt, n, tiles };
  }
  return best;
}

// 牌の並び順(萬子・筒子・索子・字牌、数字順)
const order = p => 'mpsz'.indexOf(p[0]) * 10 + (+p[1] || 5);

const MARK = { 3: '◎', 2: '○', 1: '△', 0: '×' };
const GOLD = { 3: 10, 2: 5, 1: 1, 0: 0 };
const XT = n => n < 0 ? '和了形' : n == 0 ? 'テンパイ' : n == 1 ? 'イーシャンテン' : n == 2 ? 'リャンシャンテン' : n + 'シャンテン';
const LATE = 12;          // 残りがこの枚数以下なら、流局時のテンパイ料だけを狙う選択もある

function category(a) {
  if (a.riichi.length) return 'リーチへの対応';
  if (a.open)          return '鳴いた後の手作り';
  return a.best <= 0 ? 'テンパイの形選び' : a.best == 1 ? 'イーシャンテンの形' : a.best == 2 ? 'リャンシャンテンの形' : '序盤の手作り';
}

// 手の進みだけを見た評価。{ g, why }。g = null は採点しない
function efficiency(a, c) {
  if (a.yaku == 'form') return { g: null, why: '役がまだ決まっていない鳴き手なので、採点していません。どの役で和了するかを先に確かめます。' };
  if (!a.maxN)          return { g: null, why: '和了につながる牌が残っていないので、採点していません。' };
  if (c.xt <= a.best && !c.n) {
    if (!c.noYaku)        return { g: null, why: 'テンパイですが、待ち牌が1枚も残っていません。テンパイ料だけの形なので、採点していません。' };
    if (a.left <= LATE)   return { g: null, why: '役がないので和了できませんが、残りが少なく、テンパイ料を狙う選択もあるので採点していません。' };
    return { g: 0, why: `形は${XT(c.xt)}ですが、役がつかないので和了できません。` };
  }
  if (c.xt > a.best) return { g: 0, why: `${XT(a.best)}から${XT(c.xt)}に戻ります。` };

  // テンパイでは、ロンできる待ちとフリテンの待ちを枚数だけで比べない
  const same = a.cands.filter(x => x.xt == a.best && x.n && !!x.furiten == !!c.furiten);
  const other = a.cands.filter(x => x.xt == a.best && x.n && !!x.furiten != !!c.furiten);
  const top = same.reduce((m, x) => x.n > m.n ? x : m), ratio = c.n / top.n;
  let g = ratio >= .95 ? 3 : ratio >= .8 ? 2 : ratio >= .5 ? 1 : 0;
  let why = ratio >= 1 ? `受け入れ${c.n}枚で${other.length ? '、同じ種類の待ちの中では' : ''}最大です。`
          : g == 3     ? `受け入れ${c.n}枚で、最大の${top.n}枚とほぼ同じです。`
          :              `受け入れは${c.n}枚。${tileName(top.p)}なら${top.n}枚でした。`;
  if (c.furiten) {
    why += 'フリテンなのでロンはできず、ツモだけの待ちです。';
    if (other.length) g = Math.min(g, 2);
  } else if (other.some(x => x.n > c.n)) {
    why += 'もっと広いフリテンの待ちもありましたが、こちらはロンできます。';
    g = Math.min(g, 2);
  }
  return { g, why };
}

// 実際に切った牌 choice('m5_*' など)に印をつける
function grade(a, choice) {
  const p = choice.slice(0, 2), c = a.cands.find(c => c.p == p), eff = efficiency(a, c);
  const aiSame = a.ai.p == p || key(a.ai.p || 'z0') == key(p) && p[1] != '0';
  let { g, why } = eff;

  if (a.riichi.length) {
    const min = a.bySafety[0].danger, name = c.safe.map(s => s.name).join('・');
    if (c.rank == 0)                        { g = 3; why = '現物なので、リーチした人には絶対に当たりません。' }
    else if (c.danger <= min)               { g = 3; why = `現物がない中で、一番安全そうな牌です(${name})。` }
    else if (c.danger <= min * 1.15)        { g = 3; why = `一番安全そうな牌と、ほぼ同じ安全さです(${name})。` }
    else if (aiSame)                        { g = 2; why = `一番安全な牌ではありませんが、手の価値も見るCPUが同じ牌を切ります(${name})。` }
    else if (c.rank == 1)                   { g = 2; why = `当たりにくい牌です(${name})。もっと安全な牌もありました。` }
    else if (c.xt == 0 && eff.g >= 2)       { g = 2; why = `テンパイを保って押した形です(${name})。押すかどうかは計算だけでは決められません。` }
    else if (c.rank <= 3)                   { g = 1; why = `${name}で、危険は残ります。もっと安全な牌がありました。` }
    else                                    { g = 0; why = `${name}で危険です。もっと安全な牌がありました。` }
  } else if (g != null && g < 2) {
    const evs = a.cands.filter(x => x.xt == a.best && x.ev != null).map(x => x.ev), maxEv = Math.max(0, ...evs);
    if (aiSame) { g = 2; why += 'ただし、打点や安全も見るCPUも同じ牌を選びます。' }
    else if (a.best < 3 && c.xt == a.best && maxEv > 0 && c.ev >= maxEv * .95) { g = 2; why += 'ただし、打点まで考えた評価では上位の牌です。' }
  }
  return { g, mark: g == null ? '－' : MARK[g], gold: g == null ? 0 : GOLD[g], why, aiSame, p, cat: category(a) };
}

const KAN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const HON = ['', '東', '南', '西', '北', '白', '發', '中'];
function tileName(p) {
  const s = p[0], n = +p[1];
  if (s == 'z') return HON[n];
  return (n ? KAN[n] : '赤五') + { m: '萬', p: '筒', s: '索' }[s];
}

module.exports = { analyze, grade, safety, seenOf, afterDraw, order, tileName, XT, key };
