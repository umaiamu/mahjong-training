'use strict';
// 振り返りと復習の画面部品(HTMLを作るだけ。状態は main.js が持つ)
const { tileName, XT, seenOf, afterDraw, order } = require('../grade');
const { tile, tiles, handTiles } = require('./tiles');
const { WHO } = require('./table');
const { KINDS } = require('./ask');
const { panel } = require('./fold');

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// o: { can:切れる牌, sel:選択中の位置, mine:切った牌, best:受け入れ最大の牌 }
function handHTML(player, o = {}) {
  const { hand, zimo } = handTiles(player.shoupai), can = o.can || [];
  let { mine, best } = o;
  const one = (p, v, i) => {
    const c = [];
    if (o.sel === i) c.push('sel');
    if (mine && mine == v) { c.push('mine'); mine = null }
    if (best && best == p) { c.push('best'); best = null }
    return `<button type="button" data-dp="${v}" data-i="${i}" ${can.includes(v) ? '' : 'disabled'} class="${c.join(' ')}" aria-label="${tileName(p)}">${tile(p)}</button>`;
  };
  return `<div class="hand">${hand.map((p, i) => one(p, p, i)).join('')}${zimo ? `<span class="gap"></span>${one(zimo, zimo + '_', 13)}` : ''}</div>`;
}

// 印と理由
const markHTML = (r, lizhi) => `<div class="verdict"><span class="mk">${r.mark}</span><div><h3>${tileName(r.p)}切り${lizhi ? 'リーチ' : ''}</h3><p>${esc(r.why)}</p></div></div>`;

// apart: 印と理由を別の場所に出すとき(スマホの振り返り)は true
function verdictHTML(player, a, r, lizhi, apart) {
  const rz = a.riichi.length > 0, me = player._menfeng;
  const list = rz ? a.bySafety : a.cands;
  const mine = a.cands.find(c => c.p == r.p), top = list.slice(0, 5);
  if (!top.includes(mine)) top.push(mine);
  const safe = c => c.safe.map(s => (a.riichi.length > 1 ? WHO[(s.l + 4 - me) % 4] + 'に' : '') + s.name).join('、');
  const waits = c => c.tiles.length && c.tiles.length <= 5 ? c.tiles.map(t => `${tileName(t.p)}${t.n}枚`).join('　') : '';
  const tag = c => c.noYaku ? '役なし' : c.furiten ? 'フリテン' : c.xt == 0 && !c.n ? '待ち切れ' : '';
  const row = c => `<li class="${c == mine ? 'me' : ''}">${tile(c.p)}<div><div class="l"><b>${XT(c.xt)}・受け入れ${c.n}枚${tag(c) && `・${tag(c)}`}</b>${rz ? `<b>${safe(c)}</b>` : ''}</div>
    <div class="bar"><i style="width:${a.maxN && c.xt == a.best ? Math.min(100, c.n / a.maxN * 100) : 0}%"></i></div>${waits(c) && !rz ? `<small>${waits(c)}</small>` : ''}</div></li>`;
  const same = a.ai.p != r.p ? '' : lizhi == null ? (a.ai.lizhi ? '' : '（あなたと同じ）') : !!a.ai.lizhi == !!lizhi ? '（あなたと同じ）' : '（牌は同じで、リーチの判断が違います）';

  return `<section class="panel">
    ${apart ? '' : markHTML(r, lizhi)}
    <h3>${rz ? '安全な順に見た候補' : '受け入れが多い順'}</h3>
    <ul class="cands">${top.map(row).join('')}</ul>
    <small>シャンテン数、受け入れ枚数、現物は計算で決まる数字です。${rz ? '現物以外の安全度は、見えている牌から判断した目安です。' : ''}${{ checked: 'テンパイとイーシャンテンは、役がつく受け入れだけを数えています。', form: 'この鳴き手は役がまだ決まっていないため、形だけを見た数字です。' }[a.yaku] || ''}</small>
    <div class="cpu"><h3>参考：CPUの選択</h3><div>${tile(a.ai.p)}<span>${tileName(a.ai.p)}切り${a.ai.lizhi ? 'でリーチ' : ''}${same}</span></div><small>打点や危険度も見て選んだ牌です。正解とは限りません。</small></div></section>`;
}

// 受け入れの内訳。mine:切った牌、st:{ b:比べる牌, t:引いたらを見る牌 }(画面の状態)、open:枠の開け閉め(fold.js)
const SEAT = ['自分', '下家', '対面', '上家'];
function ukeireHTML(player, a, mine, st = {}, open) {
  const A = a.cands.find(c => c.p == mine);
  if (!A) return '';
  const others = a.cands.filter(c => c != A && c.all.length).slice(0, 8);
  const b = others.some(c => c.p == st.b) ? st.b : (others.find(c => c.xt == a.best) || others[0])?.p;
  const B = a.cands.find(c => c.p == b);
  if (!A.all.length && !B?.all.length) return '';

  // 数える牌(残りあり)と、受け入れの形だが残り0枚の牌
  const list = c => c ? [...c.tiles, ...c.all.filter(t => !t.n)] : [];
  const la = list(A), lb = list(B), ka = new Set(la.map(t => t.p)), kb = new Set(lb.map(t => t.p));
  const all = [...new Map([...la, ...lb].map(t => [t.p, t])).values()].sort((x, y) => order(x.p) - order(y.p));
  const chip = t => `<button type="button" class="uk${t.n ? '' : ' gone'}${st.t == t.p ? ' on' : ''}" data-uk="${t.p}" aria-pressed="${st.t == t.p}" aria-label="${tileName(t.p)} 残り${t.n}枚">${tile(t.p)}<b>${t.n}</b></button>`;
  const row = (title, ts) => ts.length ? `<div class="uk-row"><span>${title}</span><div>${ts.map(chip).join('')}</div></div>` : '';
  const sum = c => { const ts = list(c); return `${tileName(c.p)}切り：${XT(c.xt)}、${ts.length}種 残り${c.n}枚（${ts.length}種×4枚＝${ts.length * 4}枚のうち、${ts.length * 4 - c.n}枚は見えています）` };

  // 見えて減っている牌の内訳。場に見えている牌は1枚ずつ、自分の手で持っている分はまとめて
  const seen = all.map(t => ({ t, s: seenOf(player, t.p) }));
  const why = seen.filter(x => x.s.total > x.s.hand).map(({ t, s }) => {
    const at = [...s.river.map((k, i) => k && `${SEAT[i]}の捨て牌${k}`), s.meld && `鳴いた面子${s.meld}`, s.dora && `ドラ表示${s.dora}`, s.hand && `自分の手${s.hand}`].filter(Boolean);
    return `<li>${tile(t.p)}<span><b>${tileName(t.p)} 残り${t.n}枚</b>　${at.join('・')}</span></li>`;
  });
  const mineOnly = seen.filter(x => x.s.hand && x.s.total == x.s.hand).map(({ t, s }) => `${tileName(t.p)}${s.hand}枚`);

  // 押した牌を引いたら、どう進むか
  let draw = '';
  if (st.t && all.some(t => t.p == st.t)) {
    const from = ka.has(st.t) ? A : B, x = afterDraw(player, from.p, st.t);
    const h = player.shoupai.clone().dapai(from.p).zimo(st.t), { hand, zimo } = handTiles(h);
    draw = `<div class="uk-draw"><h4>${tileName(from.p)}を切って、${tileName(st.t)}を引いたら</h4><div class="tiles">${tiles(hand)}<span class="gap"></span>${tile(zimo || st.t)}</div>
      <p>${x.win ? '和了の形です。' : `${tileName(x.p)}を切ると${XT(x.xt)}で、次の受け入れは${x.tiles.length}種${x.n}枚です${x.tiles.length <= 8 ? `（${x.xt == 0 ? '待ち ' : ''}${x.tiles.map(t => `${tileName(t.p)}${t.n}枚`).join('・')}）` : ''}。`}</p>
      <small>役は見ず、形だけで一番進む切り方です。</small></div>`;
  }

  const both = all.filter(t => ka.has(t.p) && kb.has(t.p)), onlyA = all.filter(t => ka.has(t.p) && !kb.has(t.p)), onlyB = all.filter(t => !ka.has(t.p) && kb.has(t.p));
  return panel('uk', '受け入れの内訳', `
    <p>${sum(A)}</p>${B ? `<p>${sum(B)}</p>` : ''}
    ${B && A.xt != B.xt ? '<small>シャンテン数が違うので、受け入れの意味が違います。数の多さだけでは比べられません。</small>' : ''}
    ${others.length ? `<div class="uk-cmp"><span>${tileName(A.p)}切りと比べる打牌</span><div class="chips">${others.map(c => `<button type="button" data-cmp="${c.p}" aria-pressed="${c.p == b}" aria-label="${tileName(c.p)}切りと比べる">${tile(c.p)}</button>`).join('')}</div></div>` : ''}
    ${B ? row('どちらでも', both) + row(`${tileName(A.p)}切りだけ`, onlyA) + row(`${tileName(B.p)}切りだけ`, onlyB) : row(`${tileName(A.p)}切り`, onlyA)}
    ${A.cut?.length ? `<small>${tileName(A.p)}切りで形は進むが、役がつかないので数えていない牌：${A.cut.map(t => tileName(t.p)).join('・')}</small>` : ''}
    <small>数字は残り枚数（自分から見えていない枚数）。牌を押すと、引いたあとの形が出ます。</small>
    ${draw}
    ${why.length ? `<h4>場に見えて減っている牌</h4><ul class="uk-seen">${why.join('')}</ul>` : ''}
    ${mineOnly.length ? `<small>自分の手で持っている分も、残りから減ります：${mineOnly.join('・')}</small>` : ''}`, open, 'ukeire');
}

function callHTML(x) {
  const name = m => (m.match(/\d/g).length == 4 ? 'カン' : new Set(m.replace(/0/g, '5').match(/\d/g)).size == 1 ? 'ポン' : 'チー');
  const f = m => m ? `${name(m)} <span class="tiles">${tiles(m.match(/\d/g).map(n => m[0] + n))}</span>` : 'スルー';
  return `<section class="panel"><h3>${tileName(x.call.p)}を鳴くかどうか</h3>
    <div class="cpu plain"><div>あなた：${f(x.call.mine)}</div><div>CPU：${f(x.call.ai)}</div></div>
    <p>${(x.call.mine || '') == (x.call.ai || '') ? 'CPUと同じ判断です。' : 'CPUとは判断が分かれました。'}</p>
    <small>鳴くかどうかは打点や点数状況で答えが変わるため、採点していません。CPUの選択は参考です。</small></section>`;
}

function missHTML(x) {
  return `<section class="panel"><h3>${tileName(x.miss.p)}で${x.miss.how}できました</h3><p>和了できる場面で、和了せずに進めています。</p>
    <small>高い手への変化や順位のために見送る作戦もあるため、採点していません。気づかずに進めたときは、待ちの確認を見直すきっかけにしてください。</small></section>`;
}

// 理由や質問を書く欄。kind: 選んでいる聞き方(ask.js)、d: 書きかけと返事。Claudeを使えないページでは、理由を書くだけの欄になる
function askHTML(d, kind, title, canAsk, open) {
  const out = d.out[kind.key] || '';
  return panel('ask', title, `
    ${canAsk ? `<label class="ask-kind">何を聞くか<select id="ask-kind" ${d.busy ? 'disabled' : ''}>${KINDS.map(k => `<option value="${k.key}" ${k == kind ? 'selected' : ''}>${k.name}</option>`).join('')}</select></label>` : ''}
    <textarea id="ask-text" data-kind="${kind.key}" ${d.busy ? 'readonly' : ''} aria-label="${kind.label}" placeholder="${kind.example}">${esc(d.text[kind.key] || '')}</textarea>
    <div class="btns">${canAsk
      ? `<button type="button" class="main" id="ask-coach" ${d.busy ? 'disabled' : ''}>${d.busy ? '考えています' : kind.button}</button>${d.busy ? '<button type="button" id="stop-coach">止める</button>' : ''}`
      : '<small>Claudeの添削は、このページをclaude.aiで開いたときに使えます。</small>'}</div>
    ${d.err ? `<p class="err" role="alert">${esc(d.err)}</p>` : ''}
    <div id="coach-out" class="${out ? 'ans' : ''}" aria-live="polite">${esc(out)}</div>
    ${out ? '<small>Claudeの意見です。間違うこともあるので、上の計算結果と合わせて読んでください。</small>' : ''}`, open);
}

function drillHintHTML(player, level = 0) {
  if (!level) return '<button type="button" id="drill-hint">ヒント</button>';
  const m = player.model;
  const rivers = m.he.filter((river, i) => i !== player._menfeng &&
    (m.shoupai[i].lizhi || river._pai.some(p => p.includes('*'))));
  const hint = rivers.length
    ? 'リーチした相手の捨て牌に、手牌と同じ牌があるか見てみましょう。'
    : '手牌の中で、同じ種類の数字が続いているところを探してみましょう。';
  const first = `<p role="status">${hint}</p>`;
  if (level === 1) return first + '<button type="button" id="drill-more">次のヒント</button>';
  if (level !== 2) return first;
  return first + `<p id="drill-second" tabindex="-1">${secondHint(player.shoupai._bingpai, rivers)}</p>`;
}

function secondHint(counts, rivers) {
  if (rivers.length) {
    const match = rivers.some(river => river._pai.some(p => counts[p[0]][p[1] === '0' ? 5 : p[1]] > 0));
    return match
      ? '同じ牌があります。赤い牌も同じ数字として数え、どの相手にロンされないか確かめましょう。'
      : '同じ牌はありません。リーチのあとにほかの人が切って、ロンされなかった牌も探してみましょう。';
  }
  const adjacent = ['m', 'p', 's'].some(s => counts[s].some((n, i) => i > 0 && n && counts[s][i + 1]));
  return adjacent
    ? '続く数字の両端に、どんな数字が来れば３枚の組になるか考えてみましょう。'
    : '続く数字はありません。同じ牌が２枚あるところや、数字が１つ飛びのところを探してみましょう。';
}

module.exports = { drillHintHTML, handHTML, markHTML, verdictHTML, ukeireHTML, callHTML, missHTML, askHTML, esc };
