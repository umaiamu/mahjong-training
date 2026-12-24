'use strict';
// 苦手な分野だけの復習。問題の選び方と、始めるボタン・結果の表示。保存形式と、ふだんの復習の間隔は変えない
const { progress, dayOf } = require('./store');
const { esc } = require('./review');

const MAX = 10, ENOUGH = 10;      // 1回に出す問題の上限 / 弱点とみなすのに要る判断の回数

// 分野ごとの出来を、低い順に。cats は store.stats() の { 分野: [回数, 評価の合計] }
const ranking = cats => Object.entries(cats).map(([k, [n, sum]]) => ({ k, n, v: sum / n / 3 })).sort((a, b) => a.v - b.v);
const weakest = cats => ranking(cats).find(c => c.n >= ENOUGH);

const inCat = (store, cat) => Object.entries(store.s.problems).filter(([, p]) => !p.gone && p.cat == cat);

// 出す問題のid。期限の来たものを先に、残りは毎回同じ問題に偏らないように混ぜる
function pickWeak(store, cat, random = Math.random) {
  const today = dayOf(), all = inCat(store, cat).map(([id, p]) => ({ id, due: progress(p).due, x: random() }));
  const ready = all.filter(p => p.due <= today).sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
  const early = all.filter(p => p.due > today).sort((a, b) => a.x - b.x);
  return [...ready, ...early].slice(0, MAX).map(p => p.id);
}

// ふだんの復習として記録する問題か。期限前のものと、1日の上限を超えた分は、記録しない練習にする
const counts = (store, id) => store.due.length > 0 && store.waiting.some(([i]) => i == id);

function startHTML(store, cat) {
  const n = inCat(store, cat).length;
  if (!n) return `<small>「${esc(cat)}」の復習問題は、まだありません。対局で損をした場面や長く考えた場面が、問題になります。</small>`;
  return `<div class="btns"><button type="button" id="start-weak">苦手だけ復習 ${Math.min(n, MAX)}問</button></div>
    <small>「${esc(cat)}」の問題は全部で${n}問あります。期限前の問題も練習として出します。</small>`;
}

// w: { cat, ok:正解, ng:不正解, skip:採点できなかった }
function resultHTML(w) {
  const n = w.ok + w.ng;
  return `<section class="panel"><h2 id="weak-result" tabindex="-1">苦手だけ復習の結果</h2>
    <p>分野：${esc(w.cat)}</p><p class="big">${n ? `${n}問中 ${w.ok}問正解` : '採点した問題はありません'}</p>
    ${w.skip ? `<p>ほかに、採点できない牌を選んだ問題が${w.skip}問ありました。</p>` : ''}
    <small>「分野ごとの出来」は対局の打牌から計算するので、この結果では変わりません。</small></section>
    <div class="btns"><button type="button" class="main" id="review-done">ホームへ</button></div>`;
}

module.exports = { MAX, ranking, weakest, pickWeak, counts, startHTML, resultHTML };
