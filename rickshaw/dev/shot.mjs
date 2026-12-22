// Headless screenshots and tests.
//   node dev/shot.mjs out.png "q=high&only=rickshaw&at=bandh2,70" [--size 960x540] [--eval "js"] [--run file.js] [--more out2.png "js" ...]
// The page loads with ?headless=1: nothing runs until the eval calls
// __game.debug.advance(seconds) and __game.debug.frame(). A frame is always
// drawn before the screenshot. --more takes further shots without reloading.
// The value of --eval is printed as JSON. Page errors and console errors are printed too.
import { createRequire } from 'node:module';
import { mkdirSync, rmdirSync, readFileSync, statSync } from 'node:fs';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const args = process.argv.slice(2), out = args.shift(), query = args[0] && !args[0].startsWith('--') ? args.shift() : '';
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const [w, h] = opt('size', '960x540').split('x').map(Number);
const code = opt('run') ? readFileSync(opt('run'), 'utf8') : opt('eval', '');
const more = [];
{ const i = args.indexOf('--more'); if (i >= 0) for (let k = i + 1; k < args.length; k += 2) more.push([args[k], args[k + 1] || '']); }

// Rendering is done on the CPU here, so only a few may run at once.
const SLOTS = Number(process.env.SHOT_SLOTS || 3), lockDir = '/tmp/rickshaw-shot-lock';
let slot = -1;
const t0 = Date.now();
while (slot < 0) {
  for (let i = 0; i < SLOTS && slot < 0; i++) {
    try { mkdirSync(`${lockDir}-${i}`); slot = i; } catch { try { if (Date.now() - statSync(`${lockDir}-${i}`).mtimeMs > 420000) rmdirSync(`${lockDir}-${i}`); } catch { /* taken by another */ } }
  }
  if (slot < 0) await new Promise((r) => setTimeout(r, 700));
  if (Date.now() - t0 > 560000) { console.error('no free render slot'); process.exit(2); }
}
const release = () => { if (slot >= 0) { try { rmdirSync(`${lockDir}-${slot}`); } catch { /* gone */ } slot = -1; } };
process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(1));

const { server, port } = await serve();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code_ = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const seen = new Set();
  const say = (s) => { if (!seen.has(s) && seen.size < 40) { seen.add(s); console.log(s); } };
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') say(`[${m.type()}] ${m.text().slice(0, 1800)}`); });
  page.on('pageerror', (e) => say(`[pageerror] ${e.stack || e}`));
  page.setDefaultTimeout(400000);
  const t1 = Date.now();
  await page.goto(`http://localhost:${port}/?headless=1&${query}`);
  await page.waitForFunction(() => window.__game?.ready || /Could not start|switched off/.test(document.getElementById('load-text')?.textContent || ''), null, { timeout: 400000, polling: 300 });
  console.log(`loaded in ${((Date.now() - t1) / 1000).toFixed(1)}s (waited ${((t1 - t0) / 1000).toFixed(0)}s for a slot)`);
  await page.addStyleTag({ content: '#loading{display:none!important}' });
  const shoot = async (file, js) => {
    if (js) { const r = await page.evaluate(`(async()=>{const G=window.__game,D=G.debug;${js}\n})()`); if (r !== undefined) console.log(JSON.stringify(r)); }
    if (file && file !== '-') {
      const t2 = Date.now(), st = await page.evaluate(() => { const G = window.__game; G.debug.frame(); return { calls: G.stats.calls, tris: G.stats.triangles, allCalls: G.stats.totalCalls, geos: G.renderer.info.memory.geometries, tex: G.renderer.info.memory.textures, texMB: Math.round(G.baker.bytes / 1e6), pending: G.chunks.pending }; });
      await page.screenshot({ path: file, timeout: 120000 });
      console.log(`${file} ${JSON.stringify(st)} ${((Date.now() - t2) / 1000).toFixed(1)}s`);
    }
  };
  await shoot(out, code);
  for (const [f, js] of more) await shoot(f, js);
} catch (e) { console.error('shot failed:', e.message); code_ = 1; }
await browser.close(); server.close(); release(); process.exit(code_);
