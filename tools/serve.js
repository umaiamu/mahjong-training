// 開発用の確認サーバー。開くたびに作り直すので、保存して再読み込みするだけでよい
// /?fake で開くと、claude.ai上の保存先と質問の代わり(fake-claude.js)を差し込む
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

http.createServer((q, r) => {
  const [url, query] = q.url.split('?');
  if (url != '/') { r.writeHead(404); return r.end() }
  try {
    execFileSync(process.execPath, [path.join(__dirname, 'build.js')]);
    let html = fs.readFileSync(path.join(__dirname, '../dist/index.html'), 'utf8');
    if (query == 'fake') html = html.replace('<head>', () => `<head><script>${fs.readFileSync(path.join(__dirname, 'fake-claude.js'), 'utf8')}</script>`);
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    r.end(html);
  } catch (e) { r.writeHead(500); r.end(String(e.stderr || e)) }
}).listen(5173, '127.0.0.1', () => console.log('http://localhost:5173'));
