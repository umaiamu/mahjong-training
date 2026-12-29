'use strict';
/*
 * スマホの振り返りで使う、見出しを押すと開く枠。最初は閉じていて、一度開けば、同じ振り返りの間は次の場面でも開いたまま。
 * 開け閉めは details に任せるので、キーボードと読み上げでもそのまま使える。
 *   open  開いているかの控え { 枠の名前: true/false }。渡さなければ(PC、復習)、いつも開いたふつうの枠になる
 */
function panel(name, title, body, open, cls = '') {
  const c = `panel${cls && ' ' + cls}`;
  return open
    ? `<details class="${c} fold" data-fold="${name}" ${open[name] ? 'open' : ''}><summary><h3>${title}</h3></summary><div class="fold-in">${body}</div></details>`
    : `<section class="${c}"><h3>${title}</h3>${body}</section>`;
}

// 開け閉めを控える。toggle は上へ伝わらないので、受け取る側は capture で聞く
function keep(open, el) { if (open && el.dataset?.fold) open[el.dataset.fold] = el.open }

module.exports = { panel, keep };
