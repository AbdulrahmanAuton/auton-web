#!/usr/bin/env node
// Screenshots every `screens` entry of every feature in English and Arabic (light theme, 1440x900),
// plus each listed state, into captures/<segment>/<flow>/ and writes captures/index.json for the review gallery.
//   npm run capture                    all screens (needs the dev server: npm run dev)
//   npm run capture -- --only A2,P4    some flows
//   --dark  also capture dark theme   --phone  also a 390x844 capture
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:5500';
const OUT = process.env.OUT || 'captures';
const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const dark = args.includes('--dark'), phone = args.includes('--phone');
// --extras-first: dark and phone only for the first screen of each flow (keeps the review set small).
const extrasFirst = args.includes('--extras-first');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const browser = await chromium.launch();
const ctx0 = await browser.newContext();
const p0 = await ctx0.newPage();
await p0.goto(`${BASE}/__screens`);
await p0.waitForSelector('[data-screens]');
const screens = (await p0.evaluate(() => window.__SCREENS)).filter((s) => !only || only.includes(s.flow));
await ctx0.close();

const out = [];
const variantsFor = (full) => {
  const v = [];
  for (const lang of ['en', 'ar']) {
    v.push({ lang, theme: 'light', w: 1440, h: 900 });
    if (full && (dark || extrasFirst)) v.push({ lang, theme: 'dark', w: 1440, h: 900 });
    if (full && (phone || extrasFirst)) v.push({ lang, theme: 'light', w: 390, h: 844 });
  }
  return v;
};
const firstOfFlow = new Set();
for (const s of [...screens].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) if (!firstOfFlow.has(s.flow)) firstOfFlow.add(s.flow) && (s._first = true);
let n = 0, failed = 0;
const tasks = [];
for (const s of screens) for (const state of [null, ...(s.states || [])]) for (const v of variantsFor(!state && (!extrasFirst || s._first))) tasks.push({ s, state, v });
const WORKERS = Number(process.env.WORKERS || 4);
async function run({ s, state, v }) {
  const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(([lang, theme, as]) => {
    localStorage.setItem('auton-lang', lang); localStorage.setItem('auton-theme', theme);
    if (as !== 'signed-out') localStorage.setItem('auton-session', JSON.stringify({ personId: as, orgId: 'org_rf' }));
    else localStorage.removeItem('auton-session');
  }, [v.lang, v.theme, s.as || 'p_noura']);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const url = `${BASE}${s.path}${state ? (s.path.includes('?') ? '&' : '?') + 'state=' + state : ''}`;
  const dir = `${OUT}/${s.segment}/${s.flow}`;
  mkdirSync(dir, { recursive: true });
  const file = `${dir}/${String(s.order ?? 0).padStart(2, '0')}-${slug(s.title.en)}${state ? '-' + state : ''}-${v.lang}-${v.theme}${v.w < 600 ? '-phone' : ''}.jpg`;
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 25000 });
    await page.waitForTimeout(state === 'loading' ? 300 : 900);
    if (s.click) { await page.click(typeof s.click === 'string' ? s.click : s.click[v.lang], { timeout: 5000 }); await page.waitForTimeout(700); }
    await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
    out.push({ ...s, state, lang: v.lang, theme: v.theme, phone: v.w < 600, file, errors });
    n++;
  } catch (e) { failed++; console.error(`failed ${url} (${v.lang}${v.w < 600 ? ' phone' : ''}): ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
let next = 0;
await Promise.all(Array.from({ length: WORKERS }, async () => { while (next < tasks.length) { const t = tasks[next++]; await run(t); if ((n + failed) % 100 === 0) console.log(`${n + failed} of ${tasks.length}`); } }));
await browser.close();
// Merge with earlier runs (other flows), replacing entries for the flows captured now.
let prev = [];
try { prev = JSON.parse(readFileSync(`${OUT}/index.json`, 'utf8')); } catch { /* first run */ }
const done = new Set(out.map((o) => o.flow));
writeFileSync(`${OUT}/index.json`, JSON.stringify([...prev.filter((o) => !done.has(o.flow)), ...out], null, 1));
console.log(`${n} screenshots, ${failed} failed, ${out.filter((o) => o.errors.length).length} with page errors`);
