'use strict';
// ホームの絵。金屏風の前に、貯まった分だけ金塊を積む(100gで1本、最大45本)
function ingot(x, y, i) {
  return `<g transform="translate(${x} ${y})"><path d="M7 9 15 1h46l-8 8z" fill="#fff3b5"/><path d="M53 9l8-8 7 20-8 8z" fill="#8d5b0a"/><path d="M7 9h46l7 20H0z" fill="${i % 3 ? '#e0a829' : '#ebb93c'}"/><path d="M11 12h34l1.5 4H9.6z" fill="#ffe48a" opacity=".8"/><path d="M0 29h60l-.9-3H1z" fill="#a66f0f"/></g>`;
}

function art(gold, lv) {
  const W = 1000, H = 400, n = Math.min(45, Math.floor(gold / 100));
  const floor = 318, pw = 150, x0 = 50;

  const panels = [...Array(6)].map((_, i) => {
    const x = x0 + i * pw, up = i % 2 ? 0 : 12, dn = i % 2 ? 12 : 0;
    const seams = lv >= 1
      ? [1, 2, 3].map(k => `<path d="M${x} ${52 + up + k * 66}L${x + pw} ${52 + dn + k * 66}"/>`).join('') + `<path d="M${x + pw / 2} 46V${floor}"/>`
      : '';
    return `<path d="M${x} ${40 + up}L${x + pw} ${40 + dn}V${floor + dn / 2}L${x} ${floor + up / 2}z" fill="url(#${i % 2 ? 'pa' : 'pb'})" stroke="#5b1016" stroke-width="5"/><g stroke="#8a5a0a" stroke-opacity=".35" fill="none">${seams}</g>`;
  }).join('');

  const cloud = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 30c-20 0-20-26 4-26 6-20 40-22 48-4 16-14 44-6 42 14 24-4 30 20 10 24h60c12 0 12 14 0 14H-20c-12 0-10-14 2-14h50z" fill="#fff6cf" stroke="#c08c1c" stroke-width="2"/>`;
  const at = a => `${(500 + 620 * Math.cos(a)).toFixed(0)} ${(250 + 620 * Math.sin(a)).toFixed(0)}`;
  const rays = [...Array(18)].map((_, i) => `<path d="M500 250L${at(i * Math.PI / 9)}L${at(i * Math.PI / 9 + .16)}z"/>`).join('');
  const crane = `<g transform="translate(640 70)"><path d="M0 60c30-40 80-62 130-58-24 10-38 22-46 38 22-4 38 0 52 12-30 0-54 10-78 24-22 12-44 8-58-16z" fill="#fffaf0"/><path d="M84 40c10-16 22-28 46-38-40-4-70 8-96 30z" fill="#2a1604" opacity=".85"/><path d="M0 60c-22 2-40-6-56-22 8 22 26 36 54 38z" fill="#fffaf0"/><circle cx="-54" cy="37" r="6" fill="#b3131b"/><path d="M-58 38l-20-4 20 10z" fill="#2a1604"/><path d="M60 78l44 30M52 82l36 34" stroke="#2a1604" stroke-width="3"/></g>`;

  // 下の段ほど多い山。端数は一番上の段に中央寄せで置く
  let k = 0; while (k * (k + 1) / 2 < n) k++;
  let left = n, pile = '', c = 0;
  const step = 62, rowH = 22, base = 356;
  for (let r = 0; r < k && left > 0; r++) {
    const m = Math.min(left, k - r);
    for (let i = 0; i < m; i++) pile += ingot(500 - m * step / 2 + i * step, base - 29 - r * rowH, c++);
    left -= m;
  }
  const cushion = `<path d="M240 374c-14-2-16-24 0-26 170-11 350-11 520 0 16 2 14 24 0 26-170 11-350 11-520 0z" fill="#5b1016"/><path d="M240 367c-12-2-12-17 0-19 170-11 350-11 520 0 12 2 12 17 0 19-170 10-350 10-520 0z" fill="#b3262f"/><g fill="#ffe089"><circle cx="240" cy="367" r="7"/><circle cx="760" cy="367" r="7"/></g>`;

  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" role="img" aria-label="金屏風の前に金塊が${n}本積まれている">
    <defs><linearGradient id="pa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe089"/><stop offset="1" stop-color="#d59c20"/></linearGradient><linearGradient id="pb" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3cb55"/><stop offset="1" stop-color="#c2881a"/></linearGradient><clipPath id="scr"><path d="M${x0} 40h${pw * 6}v${floor - 40}H${x0}z"/></clipPath></defs>
    <path d="M-900 300h2800v120H-900z" fill="#8f1822"/><path d="M-900 300h2800v8H-900z" fill="#6d0f18"/>
    ${panels}
    <g clip-path="url(#scr)">${lv >= 4 ? `<g fill="#fff6cf" opacity=".55">${rays}</g>` : ''}${lv >= 3 ? cloud(110, 90, 1.2) + cloud(700, 170, 1.4) + cloud(330, 60, .9) : ''}${lv >= 5 ? crane : ''}</g>
    ${cushion}${pile}</svg>`;
}

module.exports = { art };
