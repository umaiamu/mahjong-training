'use strict';
// 電脳麻将のルール計算とCPU (MIT, Satoshi Kobayashi)
const Majiang = require('@kobalab/majiang-core');
const AI      = require('@kobalab/majiang-ai');

// ルール設定。length: 0 = 1局勝負, 1 = 東風戦
function makeRule(length) {
  return Majiang.rule({ '場数': length });
}

// 1局勝負は、流局でも途中流局でも必ずその局で終える(本家の「一局戦」は流局すると続行する)
class Game extends Majiang.Game {
  last() {
    if (this._rule['場数'] != 0) return super.last();
    this._model.lunban = -1;
    this.delay(() => this.jieju(), 0);
  }
}

module.exports = { Majiang, AI, Game, makeRule };
