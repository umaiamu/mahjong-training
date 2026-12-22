/*
 * 公開ページ(GitHub Pages)の中身を作る。
 *   node tools/site.js [安定版のhtml] [試作版のhtml] [試作版の名札]
 *     site/index.html       安定版
 *     site/next/index.html  試作版。記録の保存先を分け、題名の横に札を出す
 */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');

// ページが読み込めるものを、ページ自身と文字のフォントだけに絞る。記録を外へ送る処理が紛れ込んでも動かない
const CSP = ["default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com', 'img-src data:', "base-uri 'none'", "form-action 'none'"].join('; ');

function once(html, from, to) {
  if (html.split(from).length != 2) throw new Error('差し込む場所が1つに決まらない: ' + from);
  return html.replace(from, () => to);
}
function page(html, label) {
  let head = `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`;
  if (label != null) {
    head += `\n<script>globalThis.STORE_KEY='mahjong-training.v1.next'</script>`;
    html = once(html, '<title>麻雀1局トレーニング</title>', '<title>麻雀1局トレーニング（試作版）</title>');
    html = once(html, '</head>', `<style>#lead h1::after,#go-home::after{content:${JSON.stringify(('試作版 ' + label).trim())};display:inline-block;vertical-align:middle;margin-left:.6em;padding:3px 10px;border-radius:99px;background:var(--ink);color:var(--hi);font:700 13px/1.4 "Zen Kaku Gothic New",sans-serif}@media(max-width:600px){#go-home::after{display:none}}</style>\n</head>`);
  }
  return once(html, '<meta charset="utf-8">', head);
}

if (require.main == module) {
  const [stable = 'dist/index.html', next = 'dist/index.html', label = ''] = process.argv.slice(2);
  fs.mkdirSync(path.join(root, 'site/next'), { recursive: true });
  fs.writeFileSync(path.join(root, 'site/index.html'), page(fs.readFileSync(path.resolve(root, stable), 'utf8')));
  fs.writeFileSync(path.join(root, 'site/next/index.html'), page(fs.readFileSync(path.resolve(root, next), 'utf8'), label));
  console.log('site/index.html と site/next/index.html を作りました');
}
module.exports = { page };
