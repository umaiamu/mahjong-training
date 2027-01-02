'use strict';
const { fuHTML } = require('./fu');
const { AI, Game, makeRule, Majiang } = require('../majiang');
const Human = require('../human');
const { replay } = require('../position');
const { analyze, grade, tileName } = require('../grade');
const rethink = require('./rethink');
const { defs, tile, tiles, meld, handTiles } = require('./tiles');
const { tableHTML, infoHTML, WHO, WIND, num } = require('./table');
const { drillHintHTML, handHTML, markHTML, verdictHTML, ukeireHTML, callHTML, missHTML, askHTML, esc } = require('./review');
const { waitHTML } = require('./wait');
const { cutWaitHTML } = require('./cut-wait');
const { Store, level, dayOf } = require('./store');
const weak = require('./weak');
const { art } = require('./art');
const coach = require('./coach');
const { kindOf, newDraft } = require('./ask');
const fold = require('./fold');
const terms = require('./terms');
const sound = require('./sound');

const $ = id => document.getElementById(id);
const nap = () => new Promise(r => setTimeout(r, 0));
const SAY = { zimo: 'ツモ', rong: 'ロン', lizhi: 'リーチ', gang: 'カン', peng: 'ポン', chi: 'チー' };

const store = new Store();
let sample = null;   // Claudeへの質問(claude.ai上でだけ使える)
let G = null;        // 対局中 { game, human, len, ends, req, reply, sel, lizhi, away }
let R = null;        // 振り返り { items, picks, cur, done, label } / 復習 { drill, id, q, player, sel, pick, a, r, weak:苦手だけの復習の途中経過 }

$('defs').innerHTML = defs();

/* ---------- 画面の切り替え ---------- */
const screen = () => document.body.dataset.screen;
function show(name) {
  document.body.dataset.pip = store.opt('pip', 0);
  for (const s of ['home', 'play', 'review']) $(s).hidden = s != name;
  document.body.dataset.screen = name;
  if (name == 'home') drawHome();
  scrollTo(0, 0);
}
function drawPurse() {
  const { gold } = store.stats(), lv = level(gold);
  document.body.dataset.lv = lv.i;
  $('purse').textContent = `${lv.name}　${num(gold)}g`;
}

/* ---------- ホーム ---------- */
const tapMode = () => store.opt('tap', matchMedia('(pointer:coarse)').matches ? 2 : 1);
const where = () => !store.kept && store.mode != 'db' ? 'この端末に記録を保存できません。ページを閉じると、今日の記録は消えます。' : WHERE[store.mode];
const WHERE = {
  db: '記録はあなたのアカウントに保存され、PCとスマホで共有されます。',
  loading: '記録を読み込んでいます。',
  error: '共有の保存先につながりません。この端末には保存していて、次に開いたときに送り直します。',
  local: '記録はこの端末のブラウザーだけに保存されます。',
};

function drawHome() {
  const s = store.stats(), lv = level(s.gold), due = store.due, more = store.waiting.length, next = store.next;
  drawPurse();
  $('art').innerHTML = art(s.gold, lv.i);
  $('lead').innerHTML = `<h1>麻雀1局<wbr>トレーニング</h1>
    <p class="big">${s.gold ? `${lv.name}　${num(s.gold)}g${s.streak > 1 ? `　${s.streak}日連続` : ''}` : '1局打つと、良い判断の分だけ金塊が貯まります。'}</p>
    ${lv.next ? `<div class="bar"><i style="width:${Math.max(1, (s.gold - lv.from) / (lv.next.at - lv.from) * 100)}%"></i></div><p>あと${num(lv.next.at - s.gold)}gで「${lv.next.name}」。${lv.next.what}。</p>` : '<p>最高の位です。</p>'}`;

  const se = +store.opt('se', 1), voice = +store.opt('voice', 1);
  const seg = (k, v, list) => `<span class="seg">${list.map(([n, t]) => `<button type="button" id="opt-${k}-${String(n).replace('.', '')}" data-opt="${k}" data-v="${n}" aria-pressed="${n == v}">${t}</button>`).join('')}</span>`;
  $('start').innerHTML = `<button id="start-1" class="main" type="button" data-start="0">1局打つ</button>
    <button id="start-4" type="button" data-start="1">東風戦</button>
    <button id="start-drill" type="button" ${due.length ? '' : 'disabled'}>復習 ${due.length}問</button>
    ${!due.length && more ? `<small>今日の復習は終わりました。残りの${more}問は明日出ます</small>` : !due.length && next ? `<small>次の復習は${+next[1].due.slice(5, 7)}月${+next[1].due.slice(8)}日です</small>` : ''}
    <div class="opts"><span>CPUの速さ ${seg('speed', store.opt('speed', 2), [[4, 'ゆっくり'], [2, 'ふつう'], [0.5, '速い']])}</span><span>牌の切り方 ${seg('tap', tapMode(), [[1, '1回押す'], [2, '2回押す']])}</span><span>打った直後に見直す ${seg('rethink', store.opt('rethink', 0), [[0, 'しない'], [1, 'する']])}</span><span>効果音 ${seg('se', se, [[0, 'なし'], [1, '小'], [2, '大']])}</span><span>かけ声 ${seg('voice', voice, [[0, 'なし'], [1, 'あり']])}</span><span>動画の小窓 ${seg('pip', store.opt('pip', 0), [[0, 'なし'], [1, '小'], [2, '大']])}</span></div>
    ${store.opt('mute', 0) && (se || voice) ? '<small>対局中に「音を消す」を押したので、いまは音が出ません。効果音かかけ声を選び直すと戻ります。</small>' : ''}
    ${voice && sound.hasVoice() === false ? '<small>この端末には日本語の読み上げの声がないので、かけ声は出ません。</small>' : ''}
    ${store.opt('pip', 0) ? '<small>対局中は画面の上に、動画の小窓を置くすきまを空けます。考えた時間は振り返りに出しますが、動画を見ながらの時間なので、長く考えた場面を選ぶのには使いません。</small>' : ''}`;

  const cats = weak.ranking(s.cats), low = weak.weakest(s.cats);
  $('record').innerHTML = `<section class="panel"><h2>分野ごとの出来</h2>${cats.length
    ? `<p>${low ? `いま一番伸びしろがあるのは「${esc(low.k)}」です。` : '10回以上判断した分野から、弱点を割り出します。'}</p>${low ? weak.startHTML(store, low.k) : ''}
      ${cats.map(c => `<div class="row${c.k == low?.k ? ' weak' : ''}"><div><span>${esc(c.k)}</span><b>${Math.round(c.v * 100)}点<small>（${c.n}回）</small></b></div><div class="bar"><i style="width:${c.v * 100}%"></i></div></div>`).join('')}<small>直近40局の打牌の採点から計算しています。</small>`
    : '<p>打牌をひとつずつ採点して、「序盤の手作り」「リーチへの対応」など、場面ごとの得意と苦手をここに出します。</p>'}</section>
    <section class="panel"><h2>最近の対局</h2>${s.games.length
    ? `<ul class="log">${s.games.slice(0, 8).map(g => { const d = new Date(g.at); return `<li><span>${d.getMonth() + 1}/${d.getDate()}　${esc(g.kyoku)}　${esc(g.result)}</span><b>＋${+g.gold}g</b></li>` }).join('')}</ul>`
    : '<p>まだ対局がありません。金塊は勝ち負けではなく、判断の良さで増えます。放銃した局でも、良い打牌の分はもらえます。</p>'}<small>${where()}</small></section>
    <section class="panel"><h2>麻雀の用語集</h2><p>スジ、壁、ヤミテンなど、振り返りに出てくる言葉の意味をまとめています。振り返りの文中で点線の下線がついた言葉は、押すとその場で意味が出ます。</p><div class="btns"><button type="button" id="open-glossary">用語集を開く</button></div></section>`;
  terms.mark($('record'));
}

/* ---------- 対局 ---------- */
function startGame(len) {
  // やめた対局の予約済みの処理があとから届いても、今の対局に混ざらないようにする
  const mine = f => (...a) => { if (G && G.human === human) f(...a) };
  const human = new Human(mine(ask));
  const game = new Game([human, new AI(), new AI(), new AI()], null, makeRule(len));
  G = { game, human, len, ends: [], req: null };
  const hear = m => {      // 牌を捨てる音と、新しいドラの音
    if (m?.dapai) sound.play('dapai', m.dapai.l == human._menfeng ? 1 : .6);
    if (m?.kaigang) sound.play('dora');
  };
  human.view = { kaiju() {}, redraw: mine(drawPlay), update: mine(m => { drawPlay(); hear(m) }), summary() {} };
  game.view = { kaiju() {}, redraw() {}, update() {}, summary() {}, say: mine((name, l) => { say(name, l); sound.say(name, (l + 4 - human._menfeng) % 4) }) };
  game.speed = +store.opt('speed', 2);
  for (const id of ['board', 'hand', 'acts', 'wait', 'info']) $(id).innerHTML = '';
  show('play');
  game.kaiju();
}
function quitGame() {
  if (G) { G.game.stop(); clearTimeout(G.game._timeout_id) }
  G = null; R = null; sound.hush(); closeSheet(); show('home');
}

function say(name, l) {
  const b = document.createElement('div');
  b.className = 'say s' + (l + 4 - G.human._menfeng) % 4; b.textContent = SAY[name];
  $('board').append(b); G.say = b;
}

function drawPlay() {
  if (screen() != 'play') return;
  const h = G.human, keep = G.say; G.say = null;
  $('info').innerHTML = infoHTML(h);
  $('board').innerHTML = tableHTML(h);
  if (keep) { $('board').append(keep); setTimeout(() => keep.remove(), 700) }   // 発声は次の描画のあとも少し残す
  drawHand(); drawWait();
}

function drawWait() {
  const { human, req, lizhi } = G;
  $('wait').innerHTML = req?.kind == 'zimo' ? cutWaitHTML(human, lizhi ? req.lizhi : req.dapai, lizhi) : waitHTML(human);
  terms.mark($('wait'));
}

function drawHand() {
  const { req, sel, lizhi } = G, { hand, zimo } = handTiles(G.human.shoupai);
  const can = req && req.kind == 'zimo' ? (lizhi ? req.lizhi : req.dapai) : [];
  const btn = (p, v, i) => `<button type="button" id="h${i}" data-p="${v}" ${can.includes(v) ? '' : 'disabled'} class="${sel === i ? 'sel' : ''}" aria-label="${tileName(p)}を切る">${tile(p)}</button>`;
  $('hand').className = [lizhi && 'pick', can.length && 'go'].filter(Boolean).join(' ');     // go: 自分の番
  $('hand').innerHTML = hand.map((p, i) => btn(p, p, i)).join('') + (zimo ? `<span class="gap"></span>${btn(zimo, zimo + '_', 13)}` : '');
}

function drawActs() {
  const { req, lizhi } = G, b = [];
  $('acts').className = req && req.kind != 'zimo' ? 'go' : '';
  if (!req) {
    const mute = !!store.opt('mute', 0), loud = store.opt('se', 1) || store.opt('voice', 1);
    $('acts').innerHTML = `<button type="button" class="quiet" data-act="quit">対局をやめる</button>${loud ? `<button type="button" class="quiet" data-act="mute" aria-pressed="${mute}">${mute ? '音を出す' : '音を消す'}</button>` : ''}`;
    return;
  }
  const call = (name, list, act) => list.forEach(m => b.push(`<button type="button" class="call" data-act="${act}" data-m="${m}">${name}<span>${tiles((m.match(/\d/g) || []).map(n => m[0] + n))}</span></button>`));
  if (req.hule) b.push(`<button type="button" class="main" data-act="hule">${req.kind == 'zimo' ? 'ツモ' : 'ロン'}</button>`);
  if (req.kind == 'zimo') {
    if (req.lizhi.length) b.push(`<button type="button" class="main" data-act="lizhi">${lizhi ? 'リーチをやめる' : 'リーチ'}</button>`);
    call('カン', req.gang, 'gang');
    if (req.pingju) b.push('<button type="button" data-act="pingju">九種九牌で流す</button>');
    if (lizhi) b.push('<b>リーチで切る牌を選んでください</b>');
    if (G.human.shoupai.lizhi) b.push('<button type="button" data-act="tsumogiri">そのまま切る</button>');
  } else {
    b.push('<div class="calls">');
    call('カン', req.gang, 'fulou'); call('ポン', req.peng, 'fulou'); call('チー', req.chi, 'fulou');
    b.push('</div><button type="button" data-act="pass">スルー</button>');
  }
  $('acts').innerHTML = b.join('');
}

// Human(自分の席)からの問い合わせ
function ask(req, reply) {
  if (req.kind == 'end')  return endHand(req, reply);
  if (req.kind == 'over') return endGame(req.paipu, reply);
  const started = Date.now();
  if (G.round !== G.human.log) { G.round = G.human.log; G.first = new Map() }
  Object.assign(G, { started, analysis: null, req, reply, sel: null, lizhi: false, away: document.hidden });
  drawPlay(); drawActs();
  if (store.opt('rethink', 0)) {
    const g = G;
    setTimeout(() => {
      if (G === g && g.req === req && g.analysis === null) g.analysis = rethink.prepare(true, req, g.human);
    }, 0);
  }
  sound.play(req.kind == 'zimo' ? 'turn' : 'ask');
}
function answer(r) {
  const { reply, away } = G;
  Object.assign(G, { req: null, sel: null, lizhi: false });
  drawActs(); drawHand();
  reply(r, { away, pip: !!store.opt('pip', 0) });     // 動画を見ながらの時間は、長く考えた場面を選ぶのに使わない
}

/* ---------- 1局の終わり ---------- */
const kyoku = m => `${WIND[m.zhuangfeng]}${m.jushu + 1}局`;

function resultHTML(h, req) {
  const m = h.model, me = h._menfeng, who = l => WHO[(l + 4 - me) % 4];
  const pts = f => `<div class="pts">${WHO.map((w, i) => { const d = f[(me + i) % 4]; return `<div>${w}<b class="${d < 0 ? 'minus' : ''}">${d > 0 ? '＋' : d < 0 ? '−' : '±'}${num(Math.abs(d))}</b></div>` }).join('')}</div>`;
  const show = str => { const sp = Majiang.Shoupai.fromString(str), { hand, zimo } = handTiles(sp); return `<div class="tiles">${tiles(hand)}${zimo ? `<span class="gap"></span>${tile(zimo)}` : ''}${sp._fulou.map(meld).join('')}</div>` };

  if (req.hule) {
    const u = req.hule;
    const rank = u.damanguan ? (u.damanguan > 1 ? u.damanguan + '倍役満' : '役満') : u.fanshu >= 13 ? '数え役満' : u.fanshu >= 11 ? '三倍満'
      : u.fanshu >= 8 ? '倍満' : u.fanshu >= 6 ? '跳満' : u.defen >= (u.l == 0 ? 12000 : 8000) ? '満貫' : '';
    const title = u.baojia == null ? `${who(u.l)}のツモ和了` : u.l == me ? `${who(u.baojia)}からロン` : u.baojia == me ? `${who(u.l)}に放銃` : `${who(u.l)}が${who(u.baojia)}からロン`;
    return `<h2 id="sheet-title">${title}</h2>${show(u.shoupai)}
      <p class="big">${u.damanguan ? '' : `${u.fu}符${u.fanshu}翻　`}${rank} ${num(u.defen)}点</p>
      ${fuHTML(u, m, h._rule)}
      <ul class="yaku">${u.hupai.map(y => `<li><span>${esc(y.name)}</span><b>${y.fanshu[0] == '*' ? '役満' : y.fanshu + '翻'}</b></li>`).join('')}</ul>
      <div class="tiles small"><small>ドラ表示　</small>${tiles(m.shan.baopai)}${u.fubaopai ? `<small>　裏ドラ表示　</small>${tiles(u.fubaopai)}` : ''}</div>${pts(u.fenpei)}`;
  }
  const u = req.pingju, flat = u.name == '荒牌平局';
  return `<h2 id="sheet-title">${flat ? '流局' : esc(u.name)}</h2>${WHO.map((w, i) => { const str = u.shoupai[(me + i) % 4]; return str ? `<div>${w}${flat ? '：テンパイ' : ''}${show(str)}</div>` : '' }).join('')}${pts(u.fenpei)}`;
}

// 記録に残す結果。ダブロンでは和了が2件になる
function resultText(ends, me) {
  const hs = ends.map(e => e.hule).filter(Boolean), won = hs.find(u => u.l == me), dealt = hs.filter(u => u.baojia == me);
  return won ? `${won.baojia == null ? 'ツモ' : 'ロン'} ${num(won.defen)}点` : dealt.length ? `放銃 ${num(dealt.reduce((a, u) => a + u.defen, 0))}点`
    : hs.length ? (hs[0].baojia == null ? 'ツモられた' : '他家の和了') : '流局';
}

async function endHand(req, reply) {
  const g = G, h = g.human, me = h._menfeng;
  g.req = null; drawActs();
  const go = () => { closeSheet(); R = null; show('play'); reply() };

  // ダブロンでは結果が2回届く。採点と加算は1回目だけにして、結果の欄を直す
  if (g.graded === h.log) {
    g.ends.push(req);
    store.editGame(g.saved, { result: resultText(g.ends, me) });
    openSheet(resultHTML(h, req) + '<div class="btns"><button type="button" class="main" id="to-next">次へ</button></div>');
    $('to-next').onclick = go;
    return;
  }
  g.graded = h.log; g.ends = [req];
  if (req.pingju) sound.play('pingju');

  const name = kyoku(h.model), log = h.log.slice(), seat = h.seat, decisions = h.decisions.slice();
  openSheet(resultHTML(h, req) + '<p id="scoring" aria-live="polite">打牌を採点しています</p><div class="btns" id="sheet-btns"></div>');

  const items = [];
  for (const [i, d] of decisions.entries()) {
    await nap();
    if (G != g) return;
    $('scoring').textContent = `打牌を採点しています（${i + 1}/${decisions.length}）`;
    const x = rethink.score(log, seat, d, g.first.get(i));
    if (x) items.push(x);
  }

  const scored = items.filter(x => x.r && x.r.g != null), gold = scored.reduce((a, x) => a + x.r.gold, 0), cats = {}, marks = [0, 0, 0, 0];
  for (const { r } of scored) { const c = cats[r.cat] = cats[r.cat] || [0, 0]; c[0]++; c[1] += r.g; marks[r.g]++ }
  const first = !store.stats().today;
  g.saved = store.addGame({ len: g.len, kyoku: name, result: resultText(g.ends, me), gold, marks, cats, calls: items.filter(x => x.call).map(x => `${x.call.p}:${x.call.mine || '-'}:${x.call.ai || '-'}`) });
  drawPurse();

  const picks = choose(items);
  for (const x of picks) if (x.r && x.r.g != null && (x.r.g < 2 || x.long)) x.pid = store.addProblem(problemOf(x));     // 損をした場面と、長く考えた場面

  $('scoring').innerHTML = scored.length
    ? `<b class="big">＋${gold}g</b>${first ? '　今日の1局目なので、さらに＋50g' : ''}<br>◎${marks[3]}　○${marks[2]}　△${marks[1]}　×${marks[0]}`
    : '採点できる打牌はありませんでした。';
  if (gold) sound.play('gold');
  $('sheet-btns').innerHTML = `${items.length ? `<button type="button" class="main" id="to-review">振り返る${picks.length ? `（${picks.length}場面）` : ''}</button>` : ''}<button type="button" id="to-next">${g.len ? '次へ' : '終わる'}</button>`;
  $('to-next').onclick = go;
  if (items.length) $('to-review').onclick = () => {
    closeSheet();
    R = { items, picks, cur: picks[0] || items[0], done: go, label: g.len ? '対局に戻る' : 'ホームへ', drafts: new Map() };
    show('review'); drawReview();
  };
}

const problemOf = x => ({ log: JSON.stringify(x.log), seat: x.seat, p: x.r.p, g: x.r.g, best: x.a.cands[0].p, cat: x.r.cat, long: !!x.long, ms: x.d.ms, kyoku: kyoku(x.player.model), reason: '', tags: [], coach: '' });

// 振り返る場面を3つまで選ぶ: 和了の見送り > 損の大きさ > 長考。動画を見ながらの時間は、長考の判定に使わない
function choose(items) {
  const t = items.filter(x => !x.d.pip).map(x => x.d.ms).filter(x => x > 0).sort((a, b) => a - b), med = t[t.length >> 1] || 0;
  for (const x of items) {
    x.long = !x.d.pip && x.d.ms >= Math.max(8000, med * 2.2);
    x.score = (x.miss ? 60 : x.r ? [40, 25, 5, 0][x.r.g] || 0 : 0) + (x.long ? 20 : 0);
  }
  return items.filter(x => x.score >= 20).sort((a, b) => b.score - a.score).slice(0, 3).sort((a, b) => a.d.at - b.d.at);
}

function endGame(paipu, reply) {
  reply();
  if (!G.len) return quitGame();
  openSheet(`<h2 id="sheet-title">${paipu.rank[0]}位</h2><div class="pts">${WHO.map((w, i) => `<div>${w}<b>${num(paipu.defen[i])}</b>${paipu.rank[i]}位</div>`).join('')}</div><div class="btns"><button type="button" class="main" id="to-next">ホームへ</button></div>`);
  $('to-next').onclick = quitGame;
}

function openSheet(html) { $('sheet-in').innerHTML = html; $('sheet').hidden = false; $('sheet-in').scrollTop = 0 }
function closeSheet() { $('sheet').hidden = true; $('sheet-in').innerHTML = '' }

/* ---------- 振り返り・復習 ---------- */
function startDrill() {
  const due = store.due; if (!due.length) return show('home');
  const [id, p] = due[0], q = structuredClone(p);
  R = { drill: true, id, q, player: replay(JSON.parse(q.log), q.seat), sel: null, left: due.length, drafts: new Map() };
  show('review'); drawReview();
}
// 苦手だけの復習。始めたときに選んだ問題を順に出し、終わりに正解数を見せる
function startWeak() {
  const low = weak.weakest(store.stats().cats); if (!low) return;
  nextWeak({ cat: low.k, rest: weak.pickWeak(store, low.k), ok: 0, ng: 0, skip: 0 });
}
function nextWeak(w) {
  let id;
  do id = w.rest.shift(); while (id && (!store.s.problems[id] || store.s.problems[id].gone));      // 途中で消えた問題は飛ばす
  if (id) {
    const q = structuredClone(store.s.problems[id]);
    R = { drill: true, weak: w, id, q, player: replay(JSON.parse(q.log), q.seat), sel: null, free: !weak.counts(store, id), drafts: new Map() };
  } else R = { drill: true, weak: w, over: true, drafts: new Map() };
  show('review'); drawReview();
  if (R.over) $('weak-result').focus();
}
const here = () => R.drill ? 'drill' : R.cur;
function draft(key = here()) {
  if (!R.drafts.has(key)) R.drafts.set(key, newDraft());
  return R.drafts.get(key);
}
// いま選んでいる聞き方。場面で選んでいなければ、最後に選んだもの。Claudeを使えないページでは、理由を書くだけ
const askKind = d => kindOf(sample ? d.kind || store.opt('ask') : 'reason');
const askPanel = (title, open, d = draft(), k = askKind(d)) => askHTML(d, k, k.key == 'reason' ? title : k.label, !!sample, open);

const secs = ms => `${(ms / 1000).toFixed(ms < 9500 ? 1 : 0)}秒`;

// スマホの幅。振り返りでは印と理由を卓の上に出し、長い枠は閉じておく
const phone = matchMedia('(max-width:700px)');
phone.addEventListener('change', () => { if (R && !R.drill && screen() == 'review') drawReview() });

function drawReview() {
  if (R.drill) return drawDrill();
  const { items, picks, cur } = R, i = picks.indexOf(cur), n = items.indexOf(cur), ahead = picks.find(x => items.indexOf(x) > n);
  const chip = (x, k) => `<button type="button" id="item-${k}" data-item="${k}" class="${picks.includes(x) ? 'flagged' : ''}" aria-current="${x == cur}" aria-label="${x.r ? `${tileName(x.r.p)}切り ${x.r.mark}` : x.miss ? '和了を見送った場面' : `${tileName(x.call.p)}を鳴くかの判断`}${x.d.ms ? `、${secs(x.d.ms)}` : ''}">${tile((x.r || x.miss || x.call).p)}<b>${x.r ? x.r.mark : x.miss ? '見送り' : '鳴き'}</b><i class="${x.long ? 'long' : ''}">${x.d.ms ? secs(x.d.ms) : ''}</i></button>`;
  const changed = cur.actual && cur.actual != cur.d.choice.dapai;
  const note = changed ? `最初の選択（採点）：${tileName(cur.r.p)}　実際に切った牌：${tileName(cur.actual)}${cur.actual.endsWith('*') ? '（リーチ）' : ''}` : '';
  const why = cur.miss ? '和了できる牌が出ていました。' : cur.r && cur.r.g != null && cur.r.g < 2 ? '損が大きかった打牌です。' : cur.long ? '長く考えた場面です。' : '';
  const time = cur.d.ms ? `考えた時間 ${secs(cur.d.ms)}${cur.d.pip ? '（動画を見ながら）' : ''}` : '';
  const small = phone.matches, open = small ? (R.open ||= {}) : undefined;
  const other = () => cur.miss ? missHTML(cur) : callHTML(cur);      // 採点しない場面の説明
  $('review').innerHTML = `<div><h2>${i >= 0 ? `注目の場面 ${i + 1}/${picks.length}` : `${n + 1}番目の判断`}</h2><p>${[note, why, time].filter(Boolean).join('　')}</p>${picks.length ? '' : '<p>大きな損も長い迷いもない局でした。下の「前」「次」で順に見直せます。</p>'}</div>
    <div class="strip">${items.map(chip).join('')}</div>
    ${small ? cur.r ? `<section class="panel first">${markHTML(cur.r, cur.lizhi)}</section>` : other() : ''}
    <div class="two"><div><div class="info">${infoHTML(cur.player)}</div>${tableHTML(cur.player)}${cur.r ? handHTML(cur.player, { mine: cur.d.choice.dapai.replace(/\*$/, ''), best: cur.a.riichi.length || cur.r.g == null ? null : cur.a.cands[0].p }) : handHTML(cur.player)}</div>
      <div>${cur.r ? verdictHTML(cur.player, cur.a, cur.r, cur.lizhi, small) + ukeireHTML(cur.player, cur.a, cur.r.p, cur.uk, open) + askPanel(changed ? '最初にこの牌を選んだ理由は？' : 'なぜ切りましたか', sample ? undefined : open) : small ? '' : other()}
      ${cur.r && cur.r.g != null ? `<div class="btns"><button type="button" id="keep">${cur.pid ? '復習から外す' : '復習に入れる'}</button>${cur.pid ? '<small>明日、問題としてもう一度出ます。</small>' : ''}</div>` : ''}</div></div>
    <div class="btns">${ahead ? '<button type="button" class="main" id="next-pick">次の注目場面へ</button>' : ''}<button type="button" ${ahead ? '' : 'class="main"'} id="review-done">${R.label}</button></div>
    <nav class="step" aria-label="判断を順に見る"><button type="button" id="step-prev" ${n > 0 ? '' : 'disabled'}>‹ 前</button><span>${n + 1} / ${items.length}</span><button type="button" id="step-next" ${n < items.length - 1 ? '' : 'disabled'}>次 ›</button></nav>`;
  terms.mark($('review'));
  const strip = $('review').querySelector('.strip'), at = strip.querySelector('[aria-current=true]');
  strip.scrollLeft += at.getBoundingClientRect().left + at.offsetWidth / 2 - innerWidth / 2;      // 一覧が1行のとき、いまの場面を真ん中へ
}

// 振り返りで1つ前・次の判断へ。画面の位置はそのままにして、同じところを見比べられるようにする
function step(d) {
  const n = R.items.indexOf(R.cur) + d;
  if (n < 0 || n >= R.items.length) return;
  R.cur = R.items[n]; hideTerm(); drawReview();
}

function drawDrill() {
  if (R.over) { $('review').innerHTML = weak.resultHTML(R.weak); return }
  const w = R.weak, free = R.free, at = w && w.ok + w.ng + w.skip + (R.r ? 0 : 1);
  const { q, player, sel, a, r } = R, when = new Date(q.at), last = q.hist.at(-1)?.p ?? q.p, old = [...(q.tags || []), q.reason].filter(Boolean).join('、');
  $('review').innerHTML = `<div><h2>${w ? `苦手だけ復習　${at} / ${at + w.rest.length}問` : `復習　残り${R.left}問`}</h2>${w ? `<p>分野：${esc(w.cat)}</p>` : ''}${free ? '<p>練習なので金塊は増えません。次に復習に出る日も変わりません。</p>' : ''}<p>${when.getMonth() + 1}月${when.getDate()}日の${esc(q.kyoku)}で${q.long ? `${secs(q.ms)}考えた` : q.flag ? '迷った' : '打った'}場面です。${q.hist.length ? `${q.hist.length + 1}回目の挑戦です。` : ''}${r ? '' : '切る牌を選んでください。'}</p></div>
    <div class="two"><div><div class="info">${infoHTML(player)}</div>${tableHTML(player)}${handHTML(player, r ? { mine: R.pick, best: a.riichi.length ? null : a.cands[0].p } : { can: player.get_dapai(player.shoupai), sel })}
      ${r ? '' : `<div class="btns"><button type="button" class="main" id="drill-go" ${sel == null ? 'disabled' : ''}>${sel == null ? '牌を選ぶと答えられます' : 'この牌を切る'}</button></div>`}</div>
    <div>${r
      ? `<p class="big">${r.g == null ? 'この牌は採点できません' : r.g >= 2 ? '正解' : free ? '不正解' : '明日もう一度出します'}${R.gold ? `　＋${R.gold}g` : ''}</p><p>${R.gold || r.g == null || free ? '' : '別の端末で解答済みか、消した問題なので、金塊は増えません。'}${last == r.p ? '前回と同じ牌です。' : `前回は${tileName(last)}を選びました。`}</p>${verdictHTML(player, a, r, null)}${ukeireHTML(player, a, r.p, R.uk)}${old ? `<section class="panel"><h3>前回の理由</h3><p>${esc(old)}</p></section>` : ''}${askPanel('今回の理由')}`
      : `<section class="panel">${drillHintHTML(player, R.hint)}<div class="btns"><button type="button" class="quiet" id="drill-drop">この問題を消す</button></div></section>`}</div></div>
    <div class="btns">${r && (w || store.due.length) ? `<button type="button" class="main" id="drill-next">${w && !w.rest.length ? '結果を見る' : '次の問題'}</button>` : ''}<button type="button" id="review-done">ホームへ</button></div>`;
  terms.mark($('review'));
}

async function askCoach() {
  const r0 = R, key = here(), d = draft(key), x = R.drill ? R : R.cur, kind = askKind(d), k = kind.key, text = d.text[k] || '';
  const visible = () => R == r0 && here() == key;
  if (kind.need && !text.trim()) { d.err = kind.need; drawReview(); return $('ask-text').focus() }
  const ctl = d.ctl = new AbortController();
  Object.assign(d, { kind: k, busy: true, err: '' }); d.out[k] = ''; drawReview();
  try {
    const res = await sample(coach.prompt(x.player, x.a, x.r, kind, text), {
      signal: ctl.signal, cache: false,
      onText: ({ text }) => { d.out[k] = text; if (visible()) { $('coach-out').className = 'ans'; $('coach-out').textContent = text } },
    });
    d.out[k] = res.text + (res.truncated ? '\n（途中で切れました）' : '');
    if (k == 'reason') keepReason(r0, key);
  } catch (e) {
    if (e.code == 'refused') d.out[k] = '';
    if (e.code != 'cancelled') d.err = coach.errText(e.code);
  }
  d.busy = false;
  if (visible()) drawReview();
}
// 書いた理由と添削を、復習問題にも残す。質問と答えは残さない。前に押した理由のボタン(tags)の記録には触らない
const written = d => ({ reason: d.text.reason || '', coach: d.out.reason || '' });
function keepReason(r = R, key = here()) {
  const d = r.drafts.get(key), id = r.drill ? r.id : key.pid;
  if (d && id) store.editProblem(id, written(d));
}
function toggleKeep() {
  const x = R.cur, d = draft();
  if (x.pid) { store.dropProblem(x.pid); x.pid = null }
  else x.pid = store.addProblem({ ...problemOf(x), ...written(d) });
  drawReview();
}

/* ---------- 操作 ---------- */
$('home').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.start) startGame(+b.dataset.start);
  else if (b.id == 'start-drill') startDrill();
  else if (b.id == 'start-weak') startWeak();
  else if (b.id == 'open-glossary') openGlossary();
  else if (b.dataset.opt) {
    const id = b.id, k = b.dataset.opt, v = +b.dataset.v;
    if (k == 'se' || k == 'voice') store.setOpt('mute', 0);
    store.setOpt(k, v); applySound();
    if (k == 'se' && v) sound.play('dapai');         // 選んだ大きさを、その場で聞けるように
    if (k == 'voice' && v) sound.speak('リーチ');
    $(id)?.focus();
  }
});
$('go-home').addEventListener('click', () => {
  if (screen() == 'play' && G) return confirmQuit();
  if (R && !R.drill) return R.done();
  R = null; show('home');
});
$('compact-quit').onclick = confirmQuit;
function confirmQuit() {
  if (!$('sheet').hidden) return;
  openSheet('<h2 id="sheet-title">対局をやめますか</h2><p>この局の採点と金塊は残りません。</p><div class="btns"><button type="button" class="main" id="quit-yes">やめる</button><button type="button" id="quit-no">続ける</button></div>');
  $('quit-yes').onclick = quitGame; $('quit-no').onclick = closeSheet; $('quit-no').focus();
}
$('acts').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || !G) return;
  const { act, m } = b.dataset;
  if (act == 'quit') return confirmQuit();
  if (act == 'mute') { store.setOpt('mute', store.opt('mute', 0) ? 0 : 1); applySound(); drawActs(); return $('acts').querySelector('[data-act=mute]')?.focus() }
  if (!G.req) return;
  if (act == 'lizhi')     { G.lizhi = !G.lizhi; G.sel = null; drawActs(); drawHand(); drawWait() }
  else if (act == 'hule')      answer({ hule: '-' });
  else if (act == 'gang')      answer({ gang: m });
  else if (act == 'fulou')     answer({ fulou: m });
  else if (act == 'pingju')    answer({ daopai: '-' });
  else if (act == 'tsumogiri') answer({ dapai: G.req.dapai[0] });
  else if (act == 'pass')      answer({});
});
$('hand').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled || !G?.req) return;
  const i = +b.id.slice(1);
  if (tapMode() == 2 && G.sel !== i) { G.sel = i; drawHand(); $(b.id).focus(); return }
  const choice = { dapai: b.dataset.p + (G.lizhi ? '*' : '') };
  const index = G.human.decisions.length;
  if (!store.opt('rethink', 0) || G.first.has(index)) return answer(choice);
  const ms = G.away ? 0 : Date.now() - G.started;
  const reason = rethink.hint(G.analysis || rethink.prepare(true, G.req, G.human), choice.dapai);
  if (!reason) return answer(choice);
  G.first.set(index, { choice, ms });
  $('play').inert = true;
  openSheet(`<h2 id="sheet-title">もう一度考えてみましょう</h2>
    <p>最初に選んだ牌で採点します。</p><p id="hint" hidden>${reason}</p>
    <div class="btns"><button class="main" id="retry">選び直す</button>
    <button id="keep-cut">このまま切る</button><button id="show-hint">理由を見る</button></div>`);
  $('show-hint').onclick = () => { $('hint').hidden = false };
  $('keep-cut').onclick = () => { $('play').inert = false; closeSheet(); answer(choice) };
  $('retry').onclick = () => {
    $('play').inert = false; closeSheet();
    G.sel = null; G.lizhi = false;
    G.req = { ...G.req, gang: [], pingju: false };
    drawActs(); drawHand(); drawWait();
    $(b.id)?.focus();
  };
  $('retry').focus();
});
$('review').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !R) return;
  if (b.dataset.item) { R.cur = R.items[+b.dataset.item]; return drawReview() }
  if (b.dataset.cmp || b.dataset.uk) {          // 受け入れの内訳: 比べる打牌、引いたらを見る牌
    const st = R.drill ? (R.uk ||= {}) : (R.cur.uk ||= {});
    if (b.dataset.cmp) Object.assign(st, { b: b.dataset.cmp, t: null });
    else st.t = st.t == b.dataset.uk ? null : b.dataset.uk;
    const id = b.dataset.cmp ? `[data-cmp="${b.dataset.cmp}"]` : `[data-uk="${b.dataset.uk}"]`;
    drawReview(); $('review').querySelector(id)?.focus({ preventScroll: true });
    return;
  }
  if (b.dataset.dp && R.drill && !R.r) { R.sel = +b.dataset.i; R.pick = b.dataset.dp; return drawReview() }
  switch (b.id) {
    case 'next-pick':   R.cur = R.picks.find(x => R.items.indexOf(x) > R.items.indexOf(R.cur)); drawReview(); scrollTo(0, 0); break;
    case 'step-prev':
    case 'step-next':   step(b.id == 'step-prev' ? -1 : 1); $(b.id)?.focus({ preventScroll: true }); break;
    case 'review-done': if (R.drill) { R = null; show('home') } else R.done(); break;
    case 'ask-coach':   askCoach(); break;
    case 'stop-coach':  draft().ctl?.abort(); break;
    case 'keep':        toggleKeep(); break;
    case 'drill-hint':
    case 'drill-more':
      R.hint = b.id === 'drill-hint' ? 1 : 2;
      drawReview();
      $(R.hint === 1 ? 'drill-more' : 'drill-second').focus();
      break;
    case 'drill-go':
      R.a = analyze(R.player); R.r = grade(R.a, R.pick);
      if (R.weak) { R.free = !weak.counts(store, R.id); R.weak[R.r.g == null ? 'skip' : R.r.g >= 2 ? 'ok' : 'ng']++ }
      R.gold = R.r.g == null || R.free ? 0 : store.answer(R.id, R.r.p, R.r.g); R.left = store.due.length;
      sound.play(R.r.g == null ? null : R.r.g >= 2 ? 'ok' : 'ng');
      drawPurse(); drawReview(); scrollTo(0, 0); break;
    case 'drill-next':  R.weak ? nextWeak(R.weak) : startDrill(); break;
    case 'drill-drop':  store.dropProblem(R.id); R.weak ? nextWeak(R.weak) : startDrill(); break;
  }
});
$('review').addEventListener('toggle', e => fold.keep(R?.open, e.target), true);
$('review').addEventListener('input',  e => { if (e.target.id == 'ask-text') draft().text[e.target.dataset.kind] = e.target.value });
$('review').addEventListener('change', e => {
  if (e.target.id == 'ask-text' && e.target.dataset.kind == 'reason') keepReason();
  if (e.target.id == 'ask-kind') {
    Object.assign(draft(), { kind: e.target.value, err: '' }); store.setOpt('ask', e.target.value);
    drawReview(); $('ask-kind').focus({ preventScroll: true });
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (G) G.away = true }           // 席を外した時間は「長考」に数えない
  else { if (screen() == 'home') drawHome(); store.refresh() }
});
let day = dayOf();
setInterval(() => { if (day != dayOf()) { day = dayOf(); if (screen() == 'home') drawHome() } }, 60000);
document.addEventListener('keydown', e => {
  if (e.key == 'Escape') {
    if (!$('term').hidden) return hideTerm();
    if ($('quit-no') || $('gloss-close')) closeSheet();
    return;
  }
  // 振り返りは、左右の矢印キーでも前後の判断へ
  if ((e.key == 'ArrowLeft' || e.key == 'ArrowRight') && screen() == 'review' && R && !R.drill && $('sheet').hidden && !e.target.closest('textarea,input')) {
    e.preventDefault(); step(e.key == 'ArrowLeft' ? -1 : 1);
  }
});

/* ---------- 用語 ---------- */
function showTerm(k) {
  if (!terms.TERMS[k]) return;
  $('term-in').innerHTML = terms.cardHTML(k);
  terms.mark($('term-in').querySelector('p'), new Set([k]));     // 説明の中の用語も、続けて引ける
  $('term').hidden = false;
}
function hideTerm() { $('term').hidden = true }
function openGlossary(k) {
  hideTerm();
  openSheet(`<h2 id="sheet-title">麻雀の用語集</h2><p>振り返りの文中で点線の下線がついた言葉は、押すとその場で意味が出ます。</p>${terms.listHTML()}<div class="btns"><button type="button" class="main" id="gloss-close">閉じる</button></div>`);
  const at = k && $(terms.idOf(k));
  if (at) { at.classList.add('hit'); at.scrollIntoView({ block: 'start' }) }
}
document.addEventListener('click', e => {
  const t = e.target.closest('.term');
  if (t) return showTerm(t.dataset.term);
  if (e.target.closest('#term-close')) return hideTerm();
  const all = e.target.closest('#term-all');
  if (all) return openGlossary(all.dataset.k);
  if (e.target.closest('#gloss-close')) return closeSheet();
  if (!$('term').hidden && !e.target.closest('#term')) hideTerm();      // ほかを押したら閉じる
});

/* ---------- 開始 ---------- */
const applySound = () => sound.set({ se: +store.opt('se', 1), voice: +store.opt('voice', 1), mute: +store.opt('mute', 0) });
applySound();
store.onchange = () => { applySound(); if (screen() == 'home') drawHome() };
show('home');
store.connect();
self.claude?.use?.('sample').then(s => { sample = s; if (R && screen() == 'review' && (!R.drill || R.r)) drawReview() }).catch(() => {});
