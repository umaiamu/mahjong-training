'use strict';
// 自分の番に出す「切ると何待ちになるか」。待ちと枚数は電脳麻将の計算の結果だけを使い、どれが良いかは書かない
const { Majiang } = require('../majiang');
const { tile } = require('./tiles');
const { noYakuOf, waitTile } = require('./wait');

const key = p => p[0] + (+p[1] || 5);

/*
 * 切るとテンパイになる牌ごとの待ち。手牌の並び順。
 *   dapai: いま切れる牌(電脳麻将の形式。ツモ切りの _ つきも同じ牌として1つにまとめる)
 *   lizhi: リーチをかけて切るか。かけると、それだけで役になる
 */
function cutWaits(player, dapai, lizhi = false) {
  const sp = player.shoupai, always = lizhi || !!sp.lizhi || player.shan.paishu == 0, out = new Map();
  for (const d of dapai) {
    const p = d.slice(0, 2), k = key(p);
    if (out.has(k)) { if (p[1] != '0') out.get(k).p = p; continue }     // 赤と赤でない5は、切ったあとの待ちが同じ
    const after = sp.clone().dapai(p);
    if (Majiang.Util.xiangting(after) != 0) continue;
    const waits = Majiang.Util.tingpai(after);
    if (!waits.length) continue;
    // 見逃しのフリテンは、切ると解ける。ただしリーチ中は解けない
    const furiten = waits.some(w => w == k || player.he.find(w)) || !!sp.lizhi && !player._neng_rong;
    out.set(k, { p, waits, furiten, noYaku: noYakuOf(player, after, waits, always) });
  }
  return [...out.values()];
}

// 3通り以上は画面に入りきらないことがあるので、何通りあるかも出す
function cutWaitHTML(player, dapai, lizhi) {
  const rows = cutWaits(player, dapai, lizhi).map(({ p, waits, furiten, noYaku }) => {
    const none = noYaku.length == waits.length;
    return `<div><span class="w">${tile(p)}を切ると待ち</span>${waits.map(w => waitTile(player, w, !none && noYaku.includes(w))).join('')}${furiten ? '<em>フリテン</em>' : ''}${none ? '<em>役なし</em>' : ''}</div>`;
  });
  return rows.length ? `<div class="cuts" role="group" aria-label="切る牌ごとの待ち" tabindex="0">${rows.length > 2 ? `<small>全${rows.length}通り</small>` : ''}${rows.join('')}</div>` : '';
}

module.exports = { cutWaits, cutWaitHTML };
