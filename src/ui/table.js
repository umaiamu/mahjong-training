'use strict';
// 卓の描画。対局中の席でも、再現した局面でも同じものを使う
const { tile, tiles, meld, handTiles } = require('./tiles');

const WIND = '東南西北', WHO = ['自分', '下家', '対面', '上家'];
const num = n => n.toLocaleString('ja-JP');

function river(he) {
  const rows = [[], [], []];
  he._pai.forEach((p, i) => {
    const cls = [p.includes('*') && 'side', p.includes('_') && 'giri', /[+=\-]$/.test(p) && 'taken', i == he._pai.length - 1 && 'last'].filter(Boolean).join(' ');
    rows[Math.min(2, Math.floor(i / 6))].push(tile(p, cls));
  });
  return rows.map(r => `<div>${r.join('')}</div>`).join('');
}

function seat(player, i, open) {
  const m = player.model, l = (player._menfeng + i) % 4, sp = m.shoupai[l], id = m.player_id[l];
  const lz = sp.lizhi || m.he[l]._pai.some(p => p.includes('*'));
  const { hand, zimo } = handTiles(sp);
  const back = i == 0 ? '' : `<span class="backs">${tiles(open ? hand : hand.map(() => '_'))}${zimo ? `<i></i>${tile(open ? zimo : '_')}` : ''}</span>`;
  return `<div class="seat s${i}${m.lunban == l ? ' turn-now' : ''}" data-l="${l}">
    <div class="plate"><b>${WIND[l]}</b><span>${num(m.defen[id])}</span>${lz ? '<em>リーチ</em>' : ''}</div>
    <div class="river">${river(m.he[l])}</div>
    <div class="rack">${back}<span class="melds">${sp._fulou.map(meld).join('')}</span></div></div>`;
}

function tableHTML(player, { open = false } = {}) {
  const m = player.model;
  return `<div class="table"><i class="orn a"></i><i class="orn b"></i><i class="orn c"></i><i class="orn d"></i>
    <div class="center"><b>${WIND[m.zhuangfeng]}${m.jushu + 1}局</b><span>残り${m.shan.paishu}</span></div>
    ${[0, 1, 2, 3].map(i => seat(player, i, open)).join('')}</div>`;
}

function infoHTML(player) {
  const m = player.model;
  return `<span class="dora"><small>ドラ表示</small>${tiles(m.shan.baopai)}</span><span>${m.changbang}本場</span><span>供託 ${m.lizhibang}</span>`;
}

module.exports = { tableHTML, infoHTML, WHO, WIND, num };
