'use strict';
// 牌の絵。画像を使わずSVGで描き、<symbol>で使い回す
const { tileName } = require('../grade');

const RED = '#b3131b', BLU = '#1c3f86', GRN = '#14653a', INK = '#1d1712';
const KAN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

const txt = (s, x, y, size, fill) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" class="tf">${s}</text>`;

function coin(x, y, r, c) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * .68}" fill="#fffaf0"/><circle cx="${x}" cy="${y}" r="${r * .42}" fill="${c}"/>`;
}
function pin(n, red) {
  if (n == 1) {
    const petals = [...Array(8)].map((_, i) => `<ellipse cx="30" cy="27" rx="4" ry="8" fill="${BLU}" transform="rotate(${i * 45} 30 41)"/>`).join('');
    return `<circle cx="30" cy="41" r="23" fill="${RED}"/><circle cx="30" cy="41" r="19.5" fill="#fffaf0"/>${petals}<circle cx="30" cy="41" r="5" fill="${RED}"/>`;
  }
  const L = 17, C = 30, R = 43;
  const P = {
    2: [[C, 22, GRN], [C, 60, BLU]], 3: [[16, 19, BLU], [C, 41, RED], [44, 63, GRN]],
    4: [[L, 22, BLU], [R, 22, GRN], [L, 60, GRN], [R, 60, BLU]],
    5: [[L, 19, BLU], [R, 19, GRN], [C, 41, RED], [L, 63, GRN], [R, 63, BLU]],
    6: [[L, 18, GRN], [R, 18, GRN], [L, 43, RED], [R, 43, RED], [L, 64, RED], [R, 64, RED]],
    7: [[14, 14, GRN], [C, 21, GRN], [46, 28, GRN], [L, 47, RED], [R, 47, RED], [L, 66, RED], [R, 66, RED]],
    8: [12, 31, 51, 70].flatMap(y => [[L + 1, y, BLU], [R - 1, y, BLU]]),
    9: [[14, GRN], [41, RED], [68, BLU]].flatMap(([y, c]) => [[13, y, c], [30, y, c], [47, y, c]]),
  }[n];
  const r = { 2: 13, 3: 11.5, 4: 11.5, 5: 10.5, 6: 10, 7: 8.8, 8: 8.8, 9: 8 }[n];
  return P.map(([x, y, c]) => coin(x, y, r, red ? RED : c)).join('');
}
function stick(x, y, c, h = 22, rot = 0) {
  const t = rot ? ` transform="rotate(${rot} ${x} ${y})"` : '';
  return `<g${t}><rect x="${x - 3.4}" y="${y - h / 2}" width="6.8" height="${h}" rx="3" fill="${c}"/><rect x="${x - 4.6}" y="${y - 1.6}" width="9.2" height="3.2" rx="1.4" fill="${c}"/><rect x="${x - .8}" y="${y - h / 2 + 3}" width="1.6" height="${h - 6}" fill="#fffaf0" opacity=".55"/></g>`;
}
function sou(n, red) {
  if (n == 1) return `<path d="M30 66C18 66 14 54 18 44c3-8 9-10 9-18 0-7 5-11 10-9 4 1 6 5 5 9l7 2-7 3c-1 5 4 8 4 17 0 11-6 18-16 18z" fill="${GRN}"/><path d="M19 47c-6 2-9 8-10 15 6 0 11-3 14-7M25 62c-2 5-6 8-11 10 6 2 13 0 17-6" fill="${BLU}"/><path d="M25 44c5-2 12 0 14 6-5 5-13 4-16-1z" fill="${RED}"/><circle cx="36" cy="23" r="2" fill="#fffaf0"/><path d="M33 66v8M27 74h11" stroke="${RED}" stroke-width="2.4" fill="none"/>`;
  const A = 16, B = 30, C = 44;
  const P = {
    2: [[B, 24, GRN], [B, 58, GRN]], 3: [[B, 24, GRN], [19, 58, GRN], [41, 58, GRN]], 4: [[19, 24, GRN], [41, 24, GRN], [19, 58, GRN], [41, 58, GRN]],
    5: [[A, 24, GRN], [C, 24, GRN], [B, 41, RED], [A, 58, GRN], [C, 58, GRN]],
    6: [A, B, C].flatMap(x => [[x, 24, GRN], [x, 58, GRN]]),
    7: [[B, 17, RED, 19], ...[A, B, C].flatMap(x => [[x, 41, GRN, 19], [x, 65, GRN, 19]])],
    9: [[A, GRN], [B, RED], [C, GRN]].flatMap(([x, c]) => [17, 41, 65].map(y => [x, y, c, 19])),
  }[n];
  if (n == 8) return [[12, 24, 0], [48, 24, 0], [23.5, 24, 28], [36.5, 24, -28], [12, 58, 0], [48, 58, 0], [23.5, 58, -28], [36.5, 58, 28]].map(([x, y, r]) => stick(x, y, GRN, 22, r)).join('');
  return P.map(([x, y, c, h]) => stick(x, y, red ? RED : c, h || 24)).join('');
}
function face(p) {
  const s = p[0], n = +p[1] || 5, red = p[1] == '0';
  if (s == 'm') return txt(KAN[n], 30, 37, 36, red ? RED : INK) + txt('萬', 30, 73, 34, RED);
  if (s == 'p') return pin(n, red);
  if (s == 's') return sou(n, red);
  if (n == 5)  return `<rect x="12" y="16" width="36" height="50" rx="3" fill="none" stroke="${BLU}" stroke-width="3.4"/><rect x="17" y="21" width="26" height="40" rx="1" fill="none" stroke="${BLU}" stroke-width="1.4"/>`;
  return txt(['', '東', '南', '西', '北', '', '發', '中'][n], 30, 58, 48, n == 6 ? GRN : n == 7 ? RED : INK);
}

function defs() {
  const all = [];
  for (const s of 'mps') for (let n = 0; n <= 9; n++) all.push(s + n);
  for (let n = 1; n <= 7; n++) all.push('z' + n);
  return all.map(p => `<symbol id="t-${p}" viewBox="0 0 60 82"><rect x="1" y="1" width="58" height="80" rx="7" fill="#fffaf0"/><rect x="1" y="74" width="58" height="7" rx="3.5" fill="#e3cf9d"/><rect x="1" y="1" width="58" height="80" rx="7" fill="none" stroke="#a5823a" stroke-width="1.6"/>${p[1] == '0' ? `<circle cx="52" cy="9" r="4" fill="${RED}"/>` : ''}<g transform="translate(0 -2)">${face(p)}</g></symbol>`).join('')
    + `<linearGradient id="gback" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0ae"/><stop offset=".45" stop-color="#e0ac2f"/><stop offset="1" stop-color="#9c6a10"/></linearGradient>`
    + `<symbol id="t-_" viewBox="0 0 60 82"><rect x="1" y="1" width="58" height="80" rx="7" fill="url(#gback)" stroke="#6f4a08" stroke-width="1.6"/><path d="M30 22l12 19-12 19-12-19z" fill="none" stroke="#7d560d" stroke-width="2"/></symbol>`;
}

// 牌1枚のHTML。cls: side(横向き) dim(暗く) など
function tile(p, cls = '') {
  const id = p && p != '_' ? p.slice(0, 2) : '_';
  return `<span class="t ${cls}"><svg role="img" aria-label="${id == '_' ? '伏せ牌' : tileName(id)}"><use href="#t-${id}"/></svg></span>`;
}
const tiles = (a, cls) => a.map(p => tile(p, cls)).join('');

// 副露・暗槓
function meld(m) {
  const s = m[0], ds = m.slice(1);
  if (/^\d{4}$/.test(ds)) return `<span class="meld">${tile('_')}${tile(s + ds[1])}${tile(s + ds[2])}${tile('_')}</span>`;
  const a = []; let added = null;
  const mm = ds.match(/^(\d+)([+=\-])(\d*)$/);
  const before = mm[1], after = mm[3], isRun = new Set([...(before + after).replace(/0/g, '5')]).size > 1;
  if (!isRun && after) added = after;                       // 加槓
  const taken = before.slice(-1), own = isRun ? [...before.slice(0, -1), ...after] : [...before.slice(0, -1)];
  const turned = `<span class="turn">${tile(s + taken, 'side')}${added ? tile(s + added, 'side') : ''}</span>`;
  own.forEach(n => a.push(tile(s + n)));
  a.splice(mm[2] == '-' ? 0 : mm[2] == '=' ? 1 : a.length, 0, turned);
  return `<span class="meld">${a.join('')}</span>`;
}

// 手牌(Shoupai)を左から並べた配列に
function handTiles(sp) {
  const a = [];
  for (const s of 'mpsz') {
    const b = sp._bingpai[s]; let red = s == 'z' ? 0 : b[0];
    for (let n = 1; n < b.length; n++) for (let i = 0; i < b[n]; i++) a.push(s + (n == 5 && s != 'z' && red-- > 0 ? 0 : n));
  }
  for (let i = 0; i < sp._bingpai._; i++) a.push('_');
  let zimo = sp._zimo && sp._zimo.length == 2 ? sp._zimo : null;
  if (zimo) a.splice(a.indexOf(zimo), 1);
  return { hand: a, zimo };
}

module.exports = { defs, tile, tiles, meld, handTiles };
