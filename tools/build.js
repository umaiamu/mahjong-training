/*
 * src/ と依存ライブラリを1枚の index.html にまとめる(外部ファイルなしで動く)。
 *   node tools/build.js  →  dist/index.html
 */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');

const ids = new Map(), mods = [];
function add(file) {
  if (ids.has(file)) return ids.get(file);
  const id = ids.size; ids.set(file, id);
  const src = fs.readFileSync(file, 'utf8').replace(/require\((['"])(.+?)\1\)/g, (_, q, name) =>
    `require(${add(require.resolve(name, { paths: [path.dirname(file)] }))})`);
  mods[id] = `/* ${path.relative(root, file).replace(/\\/g, '/')} */ function(module,exports,require){${src}\n}`;
  return id;
}
const entry = add(path.join(root, 'src/ui/main.js'));
const js = `(()=>{const M=[${mods.join(',\n')}],C=[];const R=i=>{if(!C[i]){C[i]={exports:{}};M[i](C[i],C[i].exports,R)}return C[i].exports};R(${entry})})();`;

const lic = ['majiang-core', 'majiang-ai'].map(n => `@kobalab/${n}\n${read(`node_modules/@kobalab/${n}/LICENSE`)}`).join('\n');
const html = read('src/ui/index.html')
  .replace('/*CSS*/', () => read('src/ui/style.css'))
  .replace('<!--LICENSE-->', () => `<!--\n${lic}\n-->`)
  .replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)}KB (${mods.length} modules)`);
