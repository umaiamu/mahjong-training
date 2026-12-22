'use strict';
/*
 * 人間の席。CPUと同じ土台を継承し、判断だけを ask() に渡す。
 * 自分に見えている情報(メッセージ列)をそのまま記録するので、あとで任意の判断時点を再現できる。
 */
const { Majiang, AI } = require('./majiang');

const DIR = ['', '+', '=', '-'];

class Human extends AI {

  // ask(req, reply): req = { kind, ... 選べる行動 }。reply には電脳麻将の応答形式を渡す
  constructor(ask) {
    super();
    this._ask = ask;
    this.log = [];        // この局で自分が受け取ったメッセージ
    this.decisions = [];  // この局の判断 { at, kind, p, hule:和了できたか, choice, ms:考えた時間, pip:動画を見ながらか }
  }

  action(msg, callback) {
    if (msg.qipai) { this.log = []; this.decisions = [] }
    if (!msg.kaiju && !msg.hule && !msg.pingju && !msg.jieju) this.log.push(JSON.parse(JSON.stringify(msg)));
    super.action(msg, callback);
  }

  get seat() { return { id: this._id, qijia: this._model.qijia, len: this._rule['場数'] } }

  _decide(req) {
    const at = this.log.length, t0 = Date.now(), cb = this._callback;
    let done = false;
    this._ask(req, (reply, extra = {}) => {
      if (done) return;
      done = true;
      this.decisions.push({ at, kind: req.kind, p: req.p, hule: !!req.hule, choice: reply, ms: extra.away ? 0 : Date.now() - t0, pip: !!extra.pip });
      cb(reply);
    });
  }

  action_zimo(zimo, gangzimo) {
    if (zimo.l != this._menfeng) return this._callback();
    const sp = this.shoupai;
    const req = {
      kind: 'zimo',
      hule: this.allow_hule(sp, null, gangzimo),
      pingju: this.allow_pingju(sp),
      gang: this.get_gang_mianzi(sp) || [],
      lizhi: this.allow_lizhi(sp) || [],
      dapai: this.get_dapai(sp),
    };
    // リーチ後、和了もカンもできないなら自動でツモ切り
    if (sp.lizhi && !req.hule && !req.gang.length) return this._callback({ dapai: req.dapai[0] });
    this._decide(req);
  }

  action_dapai(dapai) {
    if (dapai.l == this._menfeng) return this._callback();
    const sp = this.shoupai;
    const p = dapai.p.slice(0, 2) + DIR[(4 + this._model.lunban - this._menfeng) % 4];
    const req = {
      kind: 'fulou', p,
      hule: this.allow_hule(sp, p),
      gang: this.get_gang_mianzi(sp, p) || [],
      peng: this.get_peng_mianzi(sp, p) || [],
      chi:  this.get_chi_mianzi(sp, p) || [],
    };
    if (!req.hule && !req.gang.length && !req.peng.length && !req.chi.length) return this._callback();
    this._decide(req);
  }

  action_fulou(fulou) {
    if (fulou.l != this._menfeng || /^[mpsz]\d{4}/.test(fulou.m)) return this._callback();
    this._decide({ kind: 'zimo', hule: false, pingju: false, gang: [], lizhi: [], dapai: this.get_dapai(this.shoupai) });
  }

  action_gang(gang) {
    if (gang.l == this._menfeng || /^[mpsz]\d{4}$/.test(gang.m)) return this._callback();
    const p = gang.m[0] + gang.m.slice(-1) + DIR[(4 + this._model.lunban - this._menfeng) % 4];
    if (!this.allow_hule(this.shoupai, p, true)) return this._callback();
    this._decide({ kind: 'qianggang', p, hule: true, gang: [], peng: [], chi: [] });
  }

  action_hule(hule)     { this._ask({ kind: 'end', hule },   () => this._callback()) }
  action_pingju(pingju) { this._ask({ kind: 'end', pingju }, () => this._callback()) }
  action_jieju(paipu)   { this._ask({ kind: 'over', paipu }, () => this._callback()) }
}

module.exports = Human;
