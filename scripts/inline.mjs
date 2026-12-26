// 1) sw.js に先読み一覧を書く  2) 全部入りの1ファイル版 single/index.html を作る
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const all = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => `${f.parentPath ?? f.path}/${f.name}`.replace(/\\/g, '/').replace(/^dist\//, ''));
const files = all.filter(f => f !== 'sw.js' && f !== 'index.html');
const ver = 'neon-battle-' + createHash('sha1').update(all.filter(f => f !== 'sw.js').map(f => readFileSync('dist/' + f)).reduce((a, b) => Buffer.concat([a, b]), Buffer.alloc(0))).digest('hex').slice(0, 10);
writeFileSync('dist/sw.js', readFileSync('dist/sw.js', 'utf8').replace('__VERSION__', ver).replace('__FILES__', () => JSON.stringify(['./', ...files.map(f => './' + f)])));
let h = readFileSync('dist/index.html', 'utf8');
const js = readFileSync('dist/' + h.match(/src="\.\/(assets\/[^"]+\.js)"/)[1], 'utf8').replace(/<\/script/gi, '<\\/script'), css = readFileSync('dist/' + h.match(/href="\.\/(assets\/[^"]+\.css)"/)[1], 'utf8');
h = h.replace(/\s*<script type="module"[^>]*><\/script>/, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace(/\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace('<html lang="ja">', '<html lang="ja" data-single="1">').replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
mkdirSync('single', { recursive: true }); writeFileSync('single/index.html', h);
console.log(ver, files.length + 1, 'files,', Math.round(h.length / 1024), 'KB single');
