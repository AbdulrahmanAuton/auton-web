import { chromium } from 'playwright';
const b = await chromium.launch(); const ctx = await b.newContext(); let p = await ctx.newPage();
await p.goto('http://localhost:5503/'); await p.evaluate(() => localStorage.setItem('auton-session', JSON.stringify({ personId: 'p_noura', orgId: 'org_rf' })));
const routes = ['/access','/access/scopes/s_fin_ap','/access/scopes/s_fin_ap?tab=autonomy','/access/scopes/s_fin_ap?tab=reach','/access/scopes/s_fin_ap?tab=assign','/access/scopes/s_fin_ap?tab=versions','/access/scopes/new','/access/layers','/access/check','/access/check?mode=rights','/access/check?mode=compare','/access/check?mode=compare&a=s_fin_ap@4&b=s_fin_ap','/access/check?mode=chain','/access/requests','/access/requests/rq_6','/access/requests?tab=ending','/access/reviews','/access/reviews/rv_q4','/access/reviews/rv_q4?tab=all','/access/reviews/rv_q4?tab=reviewers','/access/reviews/rv_q4?tab=cleanup','/access/reviews/rv_pay','/access/changes','/access/changes?tab=revokes','/access/changes?tab=expiry','/access/changes?tab=ledger','/access/changes/revokes/rvk_2'];
for (const r of (process.argv[2] ? process.argv[2].split(' ') : routes)) {
  await p.close(); p = await ctx.newPage();
  const errs = [];
  const h1 = e => errs.push('pageerror: ' + e.message.slice(0, 200)); const h2 = m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { if (!/createRoot/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); } };
  p.on('pageerror', h1); p.on('console', h2);
  try { await p.goto('http://localhost:5503' + r, { waitUntil: 'networkidle' }); } catch (e) { errs.push('nav ' + e.message.slice(0,80)); } await p.waitForTimeout(900);
  const alert = await p.locator('text=/Something went wrong|Couldn.t load/').count();
  console.log(r, errs.length || alert ? 'ERR ' + alert + ' ' + errs.join(' | ') : 'ok');
  p.off('pageerror', h1); p.off('console', h2);
}
await b.close();
