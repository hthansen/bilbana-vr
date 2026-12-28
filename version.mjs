// Ger alla egna filer ett versionsnummer, så att webbläsaren aldrig blandar gamla och nya filer efter en uppdatering.
// Kör `npm run version` före varje push. `node version.mjs --check` säger till om det är glömt.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const files = readdirSync('js').filter(f => f.endsWith('.js')).sort(), h = createHash('sha256'); for (const f of ['css.css', ...files.map(f => 'js/' + f)]) h.update(readFileSync(f));
const v = h.digest('hex').slice(0, 8), map = JSON.stringify({ imports: { three: './lib/three.module.min.js', ...Object.fromEntries(files.map(f => ['./js/' + f, `./js/${f}?v=${v}`])) } }); let old = 0;
for (const p of ['index.html', 'skarm.html']) {
  const s = readFileSync(p, 'utf8'), n = s.replace(/<script type="importmap">.*?<\/script>/s, () => `<script type="importmap">${map}</script>`).replace(/href="css\.css[^"]*"/, `href="css.css?v=${v}"`).replace(/src="js\/(main|screen)\.js[^"]*"/, (_, f) => `src="js/${f}.js?v=${v}"`);
  if (n !== s) { old++; if (!process.argv.includes('--check')) writeFileSync(p, n); }
}
if (old && process.argv.includes('--check')) { console.error('Versionen är gammal, kör npm run version'); process.exit(1); } console.log('version', v);
