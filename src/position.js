'use strict';
// 記録したメッセージ列から、判断時点の局面を作り直す。見えていない情報は最初から含まれない
const { AI, makeRule } = require('./majiang');

function replay(log, seat) {
  const player = new AI();
  player.action({ kaiju: { id: seat.id, rule: makeRule(seat.len), title: '', player: ['', '', '', ''], qijia: seat.qijia } });
  for (const msg of log) player.action(JSON.parse(JSON.stringify(msg)));
  return player;
}

module.exports = { replay };
