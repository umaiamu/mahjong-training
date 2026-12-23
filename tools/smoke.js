/*
 * 出来上がった公開ページを本物のブラウザーで開き、1局打って振り返るところまで自動で動かす。
 * ソースのテストが通っても、まとめたあとのページで動かないことがあるため。
 *   node tools/smoke.js      Chrome か Edge が要る。場所は環境変数 CHROME で指定できる
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, execFile } = require('child_process');
const { page } = require('./site');

const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ...['C:/Program Files', 'C:/Program Files (x86)'].flatMap(d => [d + '/Google/Chrome/Application/chrome.exe', d + '/Microsoft/Edge/Application/msedge.exe'])].find(f => fs.existsSync(f));
if (!chrome) { console.error('Chrome が見つかりません。環境変数 CHROME に場所を入れてください'); process.exit(1) }

// ページの中で動く、打つ人の代わり
function driver() {
  const errors = [], seen = {}, $ = s => document.querySelector(s);
  addEventListener('error', e => errors.push(String(e.message)));
  addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
  document.addEventListener('securitypolicyviolation', e => errors.push('読み込み制限: ' + e.violatedDirective + ' ' + e.blockedURI));
  const press = s => { const b = [...document.querySelectorAll(s)].filter(b => !b.disabled).at(-1); if (b) b.click(); return !!b };
  addEventListener('load', () => {
    const t0 = Date.now(), timer = setInterval(() => {
      const at = document.body.dataset.screen;
      if (at == 'home' && !seen.play) { seen.title = $('#lead h1').textContent; press('#opt-speed-05'); seen.play = press('#start-1') }
      else if (at == 'play') { if (!press('#to-review')) press('#sheet:not([hidden]) #to-next') || press('[data-act=hule]') || press('[data-act=pass]') || press('[data-act=tsumogiri]') || press('#hand button') }
      else if (at == 'review' && !seen.review) { seen.review = $('#review').textContent.length; press('#step-next'); press('#review-done') }
      // 自分の番が来る前に九種九牌などで終わった局には、振り返る場面がない(1000局に2局ほど)。別の局を打つ。5局続けて出なければ、振り返りが壊れている
      else if (at == 'home' && !seen.review && (seen.games = (seen.games || 1) + 1) <= 5) press('#start-1');
      else if (at == 'home') seen.log = $('#record .log')?.children.length || 0;
      if (seen.log == null && Date.now() - t0 < 600000) return;
      clearInterval(timer);
      const out = document.createElement('pre'); out.id = 'smoke'; out.textContent = JSON.stringify({ ...seen, errors, keys: Object.keys(localStorage) }); document.body.append(out);
    }, 50);
  });
}

function run(name, html, key) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mahjong-training-')), file = path.join(dir, 'index.html');
  fs.writeFileSync(file, html.replace('<title>', () => `<script>(${driver})()</script><title>`));
  const args = ['--headless=new', '--disable-gpu', '--mute-audio', '--no-first-run', '--user-data-dir=' + path.join(dir, 'u'), '--virtual-time-budget=900000', '--dump-dom', 'file:///' + file.replace(/\\/g, '/').replace(/^\//, '')];
  if (process.env.CI) args.unshift('--no-sandbox');
  return new Promise(done => execFile(chrome, args, { maxBuffer: 1 << 26, timeout: 90000 }, (e, out = '') => {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
    const m = /<pre id="smoke">(.*?)<\/pre>/s.exec(out), r = m && JSON.parse(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    const bad = !r ? ['最後まで動かなかった ' + (e?.message.split('\n')[0] || '')] : [...r.errors, !r.review && '振り返りが出ない', !r.log && '対局が記録に残らない', !r.keys.includes(key) && `保存先が ${key} でない(${r.keys})`].filter(Boolean);
    if (bad.length && process.env.CI) console.log(`::error::${name}: ${bad.join(' / ')}`);      // 理由を、ログインしなくても実行の画面で読めるように出す
    console.log(`${name}: ${bad.length ? 'NG ' + bad.join(' / ') : 'OK(1局打って振り返り、記録まで)'}`);
    done(!bad.length);
  }));
}

execFileSync(process.execPath, [path.join(__dirname, 'build.js')]);
const html = fs.readFileSync(path.join(__dirname, '../dist/index.html'), 'utf8');
Promise.all([run('安定版', page(html), 'mahjong-training.v1'), run('試作版', page(html, 'テスト'), 'mahjong-training.v1.next')]).then(ok => { process.exitCode = ok.every(Boolean) ? 0 : 1 });
