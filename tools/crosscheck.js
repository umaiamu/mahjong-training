/*
 * 役・符・点数を、作者の異なる2つのライブラリ(majiang-core と riichi)で突き合わせる。
 *   node tools/crosscheck.js [ランダム和了形の数]
 *
 * riichi 1.2.0 の符計算には、確認した限り2つの誤りがある。比較の物差しが狂うので、ここで直して使う。
 *   1. 辺張待ちの2符を数えない      (calcFu の v[0] === hasAgariFu は常に false)
 *   2. 鳴いた順子の真ん中と和了牌が同じだと、嵌張待ちの2符を誤って足す (副露も待ち判定に含めている)
 * 点数が同じで役の読み方だけ違うものは「同点・別解釈」として数える。
 * 認めるのは、riichi も手の分け方の1つとして、同じ役・符・点数を出しているときだけ。ほかは不一致として失敗にする。
 */
'use strict';
const Majiang = require('@kobalab/majiang-core');
const Riichi  = require('riichi');

const calcFu = Riichi.prototype.calcFu;
Riichi.prototype.calcFu = function () {
  calcFu.call(this);
  const y = this.tmpResult.yaku; if (y['七対子'] || y['平和']) return;
  let fu = 20 + (!this.isTsumo && this.isMenzen() ? 10 : 0) + (this.isTsumo ? 2 : 0), wait = false;
  const closed = this.currentPattern.slice(0, this.currentPattern.length - this.furo.length);
  const yao = p => /[19z]/.test(p);
  for (const v of this.currentPattern) {
    if (typeof v == 'string') { if (v[1] == 'z') for (const k of [this.bakaze, this.jikaze, 5, 6, 7]) if (+v[0] == k) fu += 2 }
    else if (v.length == 4) fu += yao(v[0]) ? 16 : 8;
    else if (v.length == 2) fu += yao(v[0]) ? 32 : 16;
    else if (v.length == 1) fu += yao(v[0]) ? 8 : 4;
    else if (v[0] == v[1])  fu += yao(v[0]) ? 4 : 2;
  }
  for (const v of closed) {
    if (typeof v == 'string') { if (v == this.agari) wait = true }
    else if (v.length == 3 && v[0] != v[1] && (v[1] == this.agari || v[2] == this.agari && v[0][0] == '1' || v[0] == this.agari && v[2][0] == '9')) wait = true;
  }
  if (wait) fu += 2;
  this.tmpResult.fu = Math.max(30, Math.ceil(fu / 10) * 10);
};

// 手の分け方ごとの計算結果を残す(riichi は一番高いものを1つだけ返す)
const calcTen = Riichi.prototype.calcTen;
Riichi.prototype.calcTen = function () {
  calcTen.call(this);
  const { yaku, yakuman, fu, ten } = this.tmpResult;
  (this.readings ||= []).push([Object.keys(yaku).sort().join(' '), yakuman ? '役満' : fu, ten].join());
};

const N = +process.argv[2] || 20000;
let seed = 20261217;
const rnd = () => {                                          // mulberry32
  let t = seed = (seed + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const ri = n => Math.floor(rnd() * n);

const YAKU = {
  '門前清自摸和':'門前清自摸和','立直':'立直','ダブル立直':'ダブル立直','一発':'一発','平和':'平和','断幺九':'断么九',
  '一盃口':'一盃口','三色同順':'三色同順','一気通貫':'一気通貫','混全帯幺九':'混全帯么九','七対子':'七対子','対々和':'対々和',
  '三暗刻':'三暗刻','三槓子':'三槓子','三色同刻':'三色同刻','混老頭':'混老頭','小三元':'小三元','混一色':'混一色',
  '純全帯幺九':'純全帯么九','二盃口':'二盃口','清一色':'清一色','翻牌 白':'役牌白','翻牌 發':'役牌発','翻牌 中':'役牌中',
  '国士無双':'国士無双','国士無双十三面':'国士無双十三面待ち','四暗刻':'四暗刻','四暗刻単騎':'四暗刻単騎待ち','大三元':'大三元',
  '小四喜':'小四喜','大四喜':'大四喜','字一色':'字一色','緑一色':'緑一色','清老頭':'清老頭','四槓子':'四槓子',
  '九蓮宝燈':'九蓮宝燈','純正九蓮宝燈':'純正九蓮宝燈','ドラ':'ドラ','赤ドラ':'赤ドラ'
};
const jp = name => {
  let m = name.match(/^場風 (.)/); if (m) return '場風' + m[1];
  m = name.match(/^自風 (.)/);     if (m) return '自風' + m[1];
  return YAKU[name] || '??' + name;
};

// ランダムな和了形(面子4つ+雀頭 / 七対子)。染め手・字牌・槓を厚めに出す
function makeHand() {
  const used = {}; const take = (s, n, k = 1) => { used[s+n] = (used[s+n]||0) + k; return used[s+n] <= 4 };
  const r = rnd();
  const suits = r < .25 ? [['m','p','s'][ri(3)], 'z'] : r < .35 ? [['m','p','s'][ri(3)]] : r < .42 ? ['z'] : ['m','p','s','m','p','s','z'];
  const term = rnd() < .2;                                   // 么九牌に寄せる
  const num = () => term ? (rnd() < .5 ? 1 : 9) : 1 + ri(9);
  if (rnd() < .06) {                                         // 七対子
    const p = []; let guard = 0;
    while (p.length < 7 && guard++ < 200) { const s = suits[ri(suits.length)], n = s == 'z' ? 1 + ri(7) : 1 + ri(9); if (!used[s+n]) { take(s, n, 2); p.push([s, n]) } }
    if (p.length < 7) return null;
    return { closed: p.flatMap(([s, n]) => [s+n, s+n]), open: [] };
  }
  const closed = [], open = [];
  const pk = rnd() < .5 ? .5 : .15;
  for (let i = 0; i < 4; i++) {
    const s = suits[ri(suits.length)];
    const isOpen = rnd() < (r < .5 ? .25 : .35);
    if (s == 'z' || rnd() < pk) {
      const n = s == 'z' ? 1 + ri(7) : num();
      const kan = rnd() < .18;
      if (!take(s, n, kan ? 4 : 3)) return null;
      if (kan) open.push({ t: isOpen ? 'minkan' : 'ankan', s, n });
      else if (isOpen) open.push({ t: 'pon', s, n });
      else closed.push(s+n, s+n, s+n);
    } else {
      const n = term ? (rnd() < .5 ? 1 : 7) : 1 + ri(7);
      if (!take(s, n) || !take(s, n+1) || !take(s, n+2)) return null;
      if (isOpen) open.push({ t: 'chi', s, n }); else closed.push(s+n, s+(n+1), s+(n+2));
    }
  }
  const s = suits[ri(suits.length)], n = s == 'z' ? 1 + ri(7) : num();
  if (!take(s, n, 2)) return null;
  closed.push(s+n, s+n);
  return { closed, open };
}

const toM = a => { let t = ''; for (const s of 'mpsz') { const q = a.filter(p => p[0] == s).map(p => p[1]).sort().join(''); if (q) t += s + q } return t };
const toR = a => { let t = ''; for (const s of 'mpsz') { const q = a.filter(p => p[0] == s).map(p => p[1]).sort().join(''); if (q) t += q + s } return t };

const stat = { ok: 0, noyaku: 0, alt: 0, ng: [], seen: {} };

function compare(h) {
  const tsumo = rnd() < .5, zf = ri(2), mf = ri(4);
  const i = ri(h.closed.length), win = h.closed[i];
  const rest = h.closed.filter((_, k) => k != i);
  const menzen = h.open.every(m => m.t == 'ankan');
  const lizhi = menzen && rnd() < .5 ? 1 : 0, yifa = lizhi && !h.open.length && rnd() < .3;
  const bao = 'mps'[ri(3)] + (1 + ri(9));
  const dora = Majiang.Shan.zhenbaopai(bao);

  const mz = h.open.map(m => {
    const d = '+=-'[ri(3)];
    return m.t == 'ankan' ? m.s + String(m.n).repeat(4) : m.t == 'minkan' ? m.s + String(m.n).repeat(4) + d
         : m.t == 'pon' ? m.s + String(m.n).repeat(3) + d : m.s + m.n + '-' + (m.n+1) + (m.n+2) });
  const rule = Majiang.rule();
  const sp = Majiang.Shoupai.fromString(toM(rest) + (tsumo ? win : '') + (mz.length ? ',' + mz.join(',') : ''));
  const a = Majiang.Util.hule(sp, tsumo ? null : win + '=', Majiang.Util.hule_param({
    rule, zhuangfeng: zf, menfeng: mf, lizhi, yifa, baopai: [bao] }));

  const ext = (lizhi ? 'r' : '') + (yifa ? 'i' : '') + (zf + 1) + (mf + 1);
  const furo = h.open.map(m => { const c = String(m.n);
    return (m.t == 'ankan' ? c.repeat(2) : m.t == 'minkan' ? c.repeat(4) : m.t == 'pon' ? c.repeat(3) : '' + m.n + (m.n+1) + (m.n+2)) + m.s }).join('');
  const str = toR(rest) + (tsumo ? win[1] + win[0] : '+' + win[1] + win[0]) + (furo ? '+' + furo : '') + '+d' + dora[1] + dora[0] + '+' + ext;
  const r = new Riichi(str); r.hairi = false; const b = r.calc();

  const ad = a && a.hupai && a.hupai.length ? a.defen : 0, bd = b.ten || 0;
  if (!ad && !bd) { stat.noyaku++; return }
  const an = (a && a.hupai || []).map(x => jp(x.name)).sort().join(' '), bn = Object.keys(b.yaku).sort().join(' ');
  for (const x of a && a.hupai || []) stat.seen[x.name] = (stat.seen[x.name] || 0) + 1;
  if (ad == bd && an == bn && (a.damanguan || a.fu == b.fu)) { stat.ok++; return }
  if (ad == bd && r.readings.includes([an, a.damanguan ? '役満' : a.fu, ad].join())) { stat.alt++; return }
  stat.ng.push({ str, core: `${an} / ${a && a.fu}符 ${ad}点`, riichi: `${bn} / ${b.fu}符 ${bd}点` });
}

let made = 0; while (made < N) { const h = makeHand(); if (!h) continue; made++; compare(h) }

console.log(`和了形 ${N}: 一致 ${stat.ok} / 両方とも役なし ${stat.noyaku} / 同点・別解釈 ${stat.alt} / 不一致 ${stat.ng.length}`);
console.log('出現した役:', Object.entries(stat.seen).sort((a,b) => b[1]-a[1]).map(([k, v]) => k + v).join(' '));
const g = {}; for (const x of stat.ng) { const k = x.core.replace(/\d+点/, '') + ' <> ' + x.riichi.replace(/\d+点/, ''); (g[k] = g[k] || []).push(x) }
for (const [k, v] of Object.entries(g).sort((a,b) => b[1].length - a[1].length).slice(0, 25)) console.log(v.length, k, '\n    ', v[0].str, v[0].core.match(/\d+点/)[0], v[0].riichi.match(/\d+点/)[0]);

process.exitCode = stat.ng.length ? 1 : 0;
