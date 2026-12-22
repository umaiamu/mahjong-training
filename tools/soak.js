/*
 * 大量対局で不具合を探す。人間の席はランダム(合法手のみ)か、CPUの選択をなぞる。
 *   node tools/soak.js [局数] [random|ai] [採点もするか 0/1]
 */
'use strict';
const { Majiang, AI, Game, makeRule } = require('../src/majiang');
const Human = require('../src/human');
const { judge } = require('../src/judge');
const { grade } = require('../src/grade');

const N = +process.argv[2] || 200, mode = process.argv[3] || 'random', doGrade = process.argv[4] != '0';
const pick = a => a[Math.floor(Math.random() * a.length)];
const st = { games: 0, hule: 0, pingju: {}, dec: 0, lizhi: 0, fulou: 0, gang: 0, ms: [], g: {}, yaku: {}, miss: 0, call: 0, cat: {}, logMax: 0, bad: [] };

function check(cond, msg) { if (!cond) { st.bad.push(msg); if (st.bad.length < 10) console.error('NG', msg) } }

function run(len) {
  let human;
  const ask = (req, reply) => {
    if (req.kind == 'end') {
      if (req.hule) st.hule++; else st.pingju[req.pingju.name] = (st.pingju[req.pingju.name] || 0) + 1;
      const f = (req.hule || req.pingju).fenpei, sum = f.reduce((a, b) => a + b);
      check(req.hule ? sum % 1000 == 0 && sum >= 0 : Math.abs(sum) <= 0, '点棒の合計 ' + JSON.stringify(f));
      if (doGrade) review(human);
      return reply();
    }
    if (req.kind == 'over') return reply();
    if (req.kind == 'zimo') {
      if (mode == 'ai') { let r; const cb = human._callback; if (human._model.lunban == human._menfeng && human.shoupai._zimo.length == 2) { human._callback = x => r = x; AI.prototype.action_zimo.call(human, { l: human._menfeng }); human._callback = cb } else r = { dapai: human.select_dapai() }; if (r.dapai && /\*$/.test(r.dapai)) st.lizhi++; return reply(r) }
      if (req.hule && Math.random() < .9) return reply({ hule: '-' });
      if (req.gang.length && Math.random() < .5) { st.gang++; return reply({ gang: pick(req.gang) }) }
      if (req.pingju && Math.random() < .3) return reply({ daopai: '-' });
      if (req.lizhi.length && Math.random() < .7) { st.lizhi++; return reply({ dapai: pick(req.lizhi) + '*' }) }
      // 半分はCPUの打牌をなぞって、テンパイやリーチまで進む局も作る
      return reply({ dapai: Math.random() < .7 ? human.select_dapai().replace(/\*$/, '') : pick(req.dapai) });
    }
    if (req.hule && Math.random() < .9) return reply({ hule: '-' });
    const ms = [...req.gang, ...req.peng, ...req.chi];
    if (mode == 'random' ? ms.length && Math.random() < .3 : false) { st.fulou++; return reply({ fulou: pick(ms) }) }
    if (mode == 'ai') { const m = human.select_fulou({ p: req.p }); if (m) { st.fulou++; return reply({ fulou: m }) } }
    reply({});
  };
  human = new Human(ask);
  const players = [human, new AI(), new AI(), new AI()];
  const game = new Game(players, p => { st.games++; check(p.defen.reduce((a, b) => a + b) == 100000, '終局の持ち点合計 ' + p.defen); check(len || p.log.length == 1, '1局勝負なのに' + p.log.length + '局'); }, makeRule(len));
  game.do_sync();
}

function review(human) {
  if (human.reviewed === human.log) return;       // ダブロンの2回目
  human.reviewed = human.log;
  st.logMax = Math.max(st.logMax, JSON.stringify(human.log).length);
  for (const d of human.decisions) {
    const t = process.hrtime.bigint(), x = judge(human.log, human.seat, d);
    if (!x) continue;
    if (x.miss) { st.miss++; continue }
    if (x.call) { st.call++; continue }
    const { a, r } = x;
    st.ms.push(Number(process.hrtime.bigint() - t) / 1e6); st.dec++;
    st.g[r.mark] = (st.g[r.mark] || 0) + 1; st.yaku[a.yaku] = (st.yaku[a.yaku] || 0) + 1;
    if (r.g != null) { (st.cat[r.cat] = st.cat[r.cat] || { n: 0, s: 0 }).n++; st.cat[r.cat].s += r.g }
    check(a.cands.find(c => c.p == a.ai.p), 'CPUの打牌が候補にない ' + a.ai.p);
    check(r.why && !/undefined|NaN|null/.test(r.why), '説明がおかしい ' + r.why);
    for (const c of a.cands) check(c.n >= 0 && c.n <= 136, '受け入れ枚数 ' + c.n);
    if (a.bySafety) check(grade(a, a.bySafety[0].p).g == 3, '一番安全な牌が◎でない');
    else if (a.maxN && a.yaku != 'form') check(grade(a, a.cands[0].p).g >= 2, '受け入れ最大の牌が○以上でない');
  }
}

const t = Date.now();
for (let i = 0; i < N; i++) run(i % 4 == 3 ? 1 : 0);
st.ms.sort((a, b) => a - b);
console.log({ mode, 対局: st.games, 和了: st.hule, 流局: st.pingju, リーチ: st.lizhi, 副露: st.fulou, カン: st.gang, 採点した打牌: st.dec, 印: st.g, 役の扱い: st.yaku, 和了の見送り: st.miss, 鳴きの判断: st.call,
  分野: Object.fromEntries(Object.entries(st.cat).map(([k, v]) => [k, v.n + '件 平均' + (v.s / v.n).toFixed(2)])),
  採点ms: st.ms.length && { 中央: st.ms[st.ms.length >> 1].toFixed(1), p95: st.ms[Math.floor(st.ms.length * .95)].toFixed(1), 最大: st.ms.at(-1).toFixed(1) },
  記録の最大文字数: st.logMax, 異常: st.bad.length, 秒: ((Date.now() - t) / 1000).toFixed(1) });
process.exitCode = st.bad.length ? 1 : 0;
