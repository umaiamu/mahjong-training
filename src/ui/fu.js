'use strict';
const { Majiang } = require('../majiang');
const { tileName } = require('../grade');

// 和了イベントにはロン牌も入っている。いったん外し、同じ条件で最高点を再現する。
function breakdown(u, zhuangfeng, baopai = [], rule = Majiang.rule()) {
  if (!u.fu || u.damanguan || u.fanshu >= 13) return;
  const has = name => u.hupai.some(y => y.name == name);
  const sp = Majiang.Shoupai.fromString(u.shoupai);
  let ron = null;
  if (u.baojia != null) {
    ron = sp._zimo + '_+=-'[(4 + u.baojia - u.l) % 4];
    sp.dapai(sp._zimo);
  }
  const param = Majiang.Util.hule_param({
    rule, zhuangfeng, menfeng: u.l, baopai, fubaopai: u.fubaopai,
    lizhi: has('ダブル立直') ? 2 : +has('立直'), yifa: has('一発'),
    haidi: has('海底摸月') ? 1 : has('河底撈魚') ? 2 : 0,
    lingshang: has('嶺上開花'), qianggang: has('槍槓')
  });
  const best = Majiang.Util.hule(sp, ron, param);
  if (!best || best.defen !== u.defen || best.fanshu !== u.fanshu || best.fu !== u.fu
      || best.hupai.length !== u.hupai.length || best.hupai.some((y,i) =>
        y.name !== u.hupai[i].name || y.fanshu !== u.hupai[i].fanshu)) return;
  if (has('七対子')) return [['七対子は切り上げず、一律', 25]];

  // core 1.4.1 は点・翻・符まで同じなら先の候補を残す。
  // 牌の総数や字牌の組は分け方で変わらない。変わり得る役だけを照合する。
  for (const groups of Majiang.Util.hule_mianzi(sp, ron)) {
    if (groups.length != 5 || !matchesSets(groups, has)) continue;
    const rows = describe(groups, param, has, !!ron);
    if (rows && rows.reduce((n, [,fu]) => n + fu, 0) === u.fu) return rows;
  }
}

function matchesSets(groups, has) {
  const sequences = [], triples = [];
  for (const m of groups.slice(1)) {
    const clean = m.replace(/[+_!=-]/g, '');
    (clean[1] == clean[2] ? triples : sequences).push(clean.slice(0, 2));
  }
  const threeSuits = list => list.some(p => [...'mps'].every(s => list.includes(s + p[1])));
  const straight = [...'mps'].some(s => [...'147'].every(n => sequences.includes(s + n)));
  const outside = sequences.length > 0 && groups.every(m => /[19z]/.test(m));
  const closed = groups.every(m => !/[+=-](?!!)/.test(m));
  const doubles = closed ? [...new Set(sequences)].reduce((n, p) =>
    n + Math.floor(sequences.filter(q => q == p).length / 2), 0) : 0;
  return has('三色同順') === threeSuits(sequences) && has('三色同刻') === threeSuits(triples)
    && has('一気通貫') === straight && has('対々和') === (triples.length == 4)
    && (has('混全帯幺九') || has('純全帯幺九')) === outside
    && has('一盃口') === (doubles == 1) && has('二盃口') === (doubles == 2);
}

function describe([pair, ...sets], { rule, menfeng, zhuangfeng }, has, ron) {
  const rows = [['基本', 20]];
  const closed = sets.every(m => !/[+=-](?!!)/.test(m));
  let concealed = 0, wait = pair.includes('!') ? '単騎' : '両面';
  for (const m of sets) {
    const digits = m.replace(/\D/g, '');
    const name = tileName(m.slice(0, 2));
    if (digits[0] != digits[1]) {
      rows.push([name + 'からの順子', 0]);
      if (/\d\d.[!]\d/.test(m)) wait = 'カンチャン';
      if (/123.[!]|7.[!]89/.test(m)) wait = 'ペンチャン';
      continue;
    }
    const open = /[+=-]/.test(m), kan = digits.length == 4;
    if (!open) concealed++;
    if (m.includes('!')) wait = 'シャンポン';
    const label = !open ? '自分でそろえた' : m.includes('!') ? 'ロンでそろえた' : '鳴いた';
    rows.push([label + name + (kan ? 'のカン' : 'の刻子'),
      (open ? 2 : 4) * (/[19z]/.test(m) ? 2 : 1) * (kan ? 4 : 1)]);
  }
  if (has('三暗刻') !== (concealed == 3)) return;
  const head = pair.slice(0, 2);
  const winds = [zhuangfeng, menfeng].filter(w => head == 'z' + (w + 1)).length;
  rows.push([tileName(head) + 'の雀頭', /^z[567]/.test(head) ? 2 : rule['連風牌は2符'] && winds == 2 ? 2 : winds * 2]);
  rows.push([wait + '待ち', ['両面','シャンポン'].includes(wait) ? 0 : 2]);
  const sum = () => rows.reduce((n, [,fu]) => n + fu, 0);
  const pinfu = closed && sum() == 20;
  if (has('平和') !== pinfu) return;
  if (!ron) rows.push(pinfu ? ['平和のツモは加算なし', 0] : ['ツモ', 2]);
  else if (closed) rows.push(['鳴かずにロン', 10]);
  else if (sum() == 20) rows.push(['鳴いてロンで20符なら30符に調整', 10]);
  else rows.push(['鳴いてロン', 0]);
  if (sum() % 10) rows.push(['10符単位に切り上げ', 10 - sum() % 10]);
  return rows;
}

function fuHTML(u, model, rule) {
  const rows = breakdown(u, model.zhuangfeng, model.shan.baopai, rule);
  if (!rows) return '';
  return `<details class="fu"><summary>符の内訳</summary><ul class="yaku">${rows.map(([label, fu], i) =>
    `<li><span>${label}</span><b>${i ? '＋' : ''}${fu}符</b></li>`).join('')}</ul><b>合計 ${u.fu}符</b></details>`;
}

module.exports = { breakdown, fuHTML };
