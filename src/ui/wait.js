'use strict';
// 対局中の「待ち」の表示。ロンできない理由(フリテン、役なし)は、電脳麻将の計算の結果だけから出す
const { Majiang } = require('../majiang');
const { tileName } = require('../grade');
const { tile } = require('./tiles');

// ふつうの捨て牌で出ても、役がつかない待ち牌。always: リーチや河底のように、それだけで役になるか
const noYakuOf = (player, sp, waits, always) =>
  waits.filter(p => !Majiang.Game.allow_hule(player._rule, sp, p + '=', player.model.zhuangfeng, player._menfeng, always, true));

/*
 * いまの待ちと、ロンできない理由。
 *   river:  自分で切った待ち牌
 *   missed: 待ち牌が出たのにロンしなかった(役がなくてできなかったときも)ためのフリテンか
 *   noYaku: ふつうの捨て牌で出ても、役がつかない待ち牌
 */
function ronState(player) {
  const sp = player.shoupai, m = player.model;
  const waits = sp._zimo ? [] : player.hulepai;
  // 自分が切った直後は _neng_rong がまだ更新されていないので、捨て牌は直接確かめる
  const river = waits.filter(p => player.he.find(p));
  const always = !!sp.lizhi || m.shan.paishu == 0;       // リーチと河底は、それだけで役になる
  const noYaku = noYakuOf(player, sp, waits, always);
  return { waits, river, missed: waits.length > 0 && !river.length && !player._neng_rong, lizhi: !!sp.lizhi, noYaku };
}

// 理由の文。スマホの1行に収まる長さにする
function reasonText({ waits, river, missed, lizhi, noYaku }) {
  const none = noYaku.length > 0 && noYaku.length == waits.length;
  if ((river.length || missed) && none) return 'フリテン・役なし：このままではロンできません';
  if (river.length == 1) return `フリテン：自分で${tileName(river[0])}を切ったので、${waits.length > 1 ? 'どの待ちも' : ''}ロンできません`;
  if (river.length) return 'フリテン：自分で待ち牌を切ったので、ロンできません';
  if (missed) return lizhi ? 'フリテン：リーチ後に待ち牌が出たので、もうロンできません' : 'フリテン：待ち牌が出たので、次に切るまでロンできません';
  if (none) return '役なし：このままでは役がないので、ロンできません';
  return noYaku.length ? '役なし：印のある牌では役がないので、ロンできません' : '';
}

// 待ち牌1つと、自分から見えていない残りの枚数
const waitTile = (player, p, noYaku) => `<span class="w">${tile(p)}${player._suanpai._paishu[p[0]][p[1]]}枚${noYaku ? '<em>役なし</em>' : ''}</span>`;

function waitHTML(player) {
  const s = ronState(player), { waits, noYaku } = s, why = reasonText(s), some = noYaku.length < waits.length;
  if (!waits.length) return '';
  return `<div>待ち ${waits.map(p => waitTile(player, p, some && noYaku.includes(p))).join('')}</div>${why ? `<p>${why}</p>` : ''}`;
}

module.exports = { ronState, reasonText, waitHTML, noYakuOf, waitTile };
