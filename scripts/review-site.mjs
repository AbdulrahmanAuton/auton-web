#!/usr/bin/env node
// Builds the review gallery from captures/index.json: every screenshot grouped by user segment, then by requirement
// flow, English and Arabic side by side. Click an image for full size; arrow keys move through every image in order.
//   node scripts/review-site.mjs   writes review/index.html and review/img/
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const REPO = 'https://github.com/AbdulrahmanAuton/auton-web';
const DESIGN = 'https://github.com/AbdulrahmanAuton/auton-design';
const ctx = { window: {} }; vm.createContext(ctx);
for (const f of ['requirements/data.js', 'requirements/flows.js']) vm.runInContext(readFileSync(f, 'utf8'), ctx);
const { SEGMENTS, FLOWS } = ctx.window;
const shots = JSON.parse(readFileSync('captures/index.json', 'utf8'));

rmSync('review', { recursive: true, force: true });
mkdirSync('review/img', { recursive: true });
for (const s of shots) {
  const rel = s.file.replace(/^captures\//, '');
  mkdirSync(`review/img/${rel.split('/').slice(0, -1).join('/')}`, { recursive: true });
  cpSync(s.file, `review/img/${rel}`);
  s.src = `img/${rel}`;
}

const sectionTitle = {};
for (const seg of SEGMENTS) for (const sec of seg.sections) sectionTitle[sec.id] = { t: sec.t, s: sec.s, seg: seg.id, reqs: (sec.r || []).length };
const flowOf = Object.fromEntries(FLOWS.map((f) => [f.id, f]));
const SEG_ORDER = ['member', 'builder', 'admin', 'access', 'fde', 'system'];
const SEG_NAME = Object.fromEntries(SEGMENTS.map((s) => [s.id, s.name]));
const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true });

// segment -> flow -> screen (title+state) -> variants
const tree = SEG_ORDER.map((seg) => {
  const flows = [...new Set(shots.filter((s) => s.segment === seg).map((s) => s.flow))].sort(natural).map((flow) => {
    const list = shots.filter((s) => s.segment === seg && s.flow === flow);
    const screens = [];
    for (const s of list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
      const key = `${s.title.en}|${s.state || ''}`;
      let g = screens.find((x) => x.key === key);
      if (!g) screens.push((g = { key, title: s.title, state: s.state, order: s.order ?? 0, v: [] }));
      g.v.push({ src: s.src, lang: s.lang, theme: s.theme, phone: s.phone });
    }
    const info = sectionTitle[flow] || {};
    return { flow, title: flowOf[flow]?.title || info.t || flow, summary: flowOf[flow]?.summary || info.s || '', actor: flowOf[flow]?.actor || '', screens };
  });
  return { seg, name: SEG_NAME[seg] || seg, flows };
}).filter((s) => s.flows.length);

const total = shots.length;
const flowCount = tree.reduce((n, s) => n + s.flows.length, 0);
const allFlows = Object.keys(sectionTitle).length;
const missing = SEG_ORDER.flatMap((seg) => (SEGMENTS.find((s) => s.id === seg)?.sections || []).map((x) => x.id)).filter((id) => !tree.some((s) => s.flows.some((f) => f.flow === id)));

const STATE = { empty: 'Empty', error: 'Error', denied: 'No access', loading: 'Loading', stale: 'Stale', partial: 'Partial', offline: 'Offline', first_use: 'First use' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Auton console review</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,500&family=Inter:wght@400;500&family=Geist+Mono&display=swap" rel="stylesheet">
<style>
:root{--canvas:#f1ece4;--surface:#fbf8f3;--ink:#1d1b17;--fg2:#5c574e;--fg3:#8a8478;--line:#e0d9cd;--hover:#e8e1d6;--accent:#c8f05a;--ease:cubic-bezier(.23,1,.32,1)}
*{box-sizing:border-box}html{scroll-padding-top:24px}body{margin:0;background:var(--canvas);color:var(--ink);font:14px/1.5 Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}h1,h2,h3{font-family:"DM Sans",Inter,sans-serif;font-weight:500;margin:0}
.layout{display:grid;grid-template-columns:272px 1fr;min-height:100vh}
nav{position:sticky;top:0;height:100vh;overflow:auto;padding:24px 16px;border-inline-end:1px solid var(--line);background:#ece6dc;scrollbar-width:thin}
nav h1{font-size:18px;margin:0 8px 4px}nav .meta{color:var(--fg3);font-size:12px;margin:0 8px 16px}
nav .links{display:flex;flex-direction:column;gap:2px;margin:0 0 20px}
nav a{display:block;text-decoration:none;padding:5px 8px;border-radius:6px;color:var(--fg2)}
@media (hover:hover) and (pointer:fine){nav a:hover{background:var(--hover);color:var(--ink)}}
nav .seg{margin-top:14px;color:var(--ink);font-weight:500}nav .flow{padding-inline-start:20px;font-size:13px}nav .flow span{font-family:"Geist Mono",monospace;color:var(--fg3);font-size:11px;margin-inline-end:6px}
main{padding:32px 40px 120px;max-width:1500px}
.top{display:flex;align-items:end;justify-content:space-between;gap:24px;flex-wrap:wrap;padding-bottom:24px;border-bottom:1px solid var(--line)}
.top h2{font-size:28px}.facts{display:flex;gap:32px;margin-top:12px;color:var(--fg2)}.facts b{display:block;color:var(--ink);font-weight:500;font-variant-numeric:tabular-nums;font-size:16px}
.filters{display:flex;gap:4px;align-items:center}.filters button{font:inherit;border:0;background:none;padding:6px 12px;border-radius:6px;color:var(--fg2);cursor:pointer}
.filters button[aria-pressed=true]{background:var(--ink);color:var(--surface)}
@media (hover:hover) and (pointer:fine){.filters button[aria-pressed=false]:hover{background:var(--hover);color:var(--ink)}}
.segment{margin-top:48px}.segment>h2{font-size:22px;padding-bottom:8px}
.flowsec{padding:28px 0;border-top:1px solid var(--line)}.flowsec h3{font-size:17px;display:flex;gap:10px;align-items:baseline}.flowsec h3 code{font:12px "Geist Mono",monospace;color:var(--fg3)}
.flowsec p{margin:4px 0 16px;color:var(--fg2);max-width:760px}
.screen{margin:18px 0 8px}.screen h4{font:500 13px Inter,sans-serif;margin:0 0 8px;color:var(--ink)}.screen h4 .st{color:var(--fg3);font-weight:400;margin-inline-start:8px}
.shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
figure{margin:0}figure button{display:block;width:100%;padding:0;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--surface);cursor:zoom-in;transition:transform 160ms var(--ease)}
figure button:active{transform:scale(.98)}figure img{display:block;width:100%;height:auto;aspect-ratio:1440/900;object-fit:cover;object-position:top}
figure.phone img{aspect-ratio:390/844;width:46%;margin:0 auto}figcaption{font-size:12px;color:var(--fg3);margin-top:6px}
.missing{color:var(--fg2);margin-top:24px}
.lb{position:fixed;inset:0;background:rgba(20,18,15,.92);display:none;flex-direction:column;z-index:10}.lb.open{display:flex}
.lb .bar{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:12px 20px;color:#eee}.lb .bar .cap{font-size:13px}.lb .bar .cap b{font-weight:500;color:#fff}
.lb .stage{flex:1;display:flex;align-items:center;justify-content:center;min-height:0;padding:0 72px 24px}.lb img{max-width:100%;max-height:100%;border-radius:6px;box-shadow:0 10px 40px rgba(0,0,0,.4)}
.lb .nav{position:absolute;top:50%;transform:translateY(-50%);width:48px;height:48px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:22px;cursor:pointer}
.lb .prev{inset-inline-start:16px}.lb .next{inset-inline-end:16px}.lb .close{border:0;background:rgba(255,255,255,.12);color:#fff;border-radius:6px;padding:6px 12px;font:inherit;cursor:pointer}
.lb kbd{font:11px "Geist Mono",monospace;border:1px solid rgba(255,255,255,.3);border-radius:4px;padding:1px 5px;margin:0 2px}
@media (max-width:900px){.layout{grid-template-columns:1fr}nav{position:static;height:auto;border:0}main{padding:24px 16px}.lb .stage{padding:0 8px 16px}.lb .nav{display:none}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style>
</head>
<body>
<div class="layout">
<nav aria-label="Flows">
  <h1>Auton console</h1>
  <p class="meta">Review of every built screen</p>
  <div class="links"><a href="${REPO}">auton-web repo</a><a href="${DESIGN}">auton-design repo</a></div>
  ${tree.map((s) => `<a class="seg" href="#seg-${s.seg}">${esc(s.name)}</a>${s.flows.map((f) => `<a class="flow" href="#flow-${f.flow}"><span>${f.flow}</span>${esc(f.title)}</a>`).join('')}`).join('')}
</nav>
<main>
  <div class="top">
    <div>
      <h2>Every screen, by user and flow</h2>
      <div class="facts"><div><b>${total}</b>screenshots</div><div><b>${flowCount} of ${allFlows}</b>flows</div><div><b>${tree.length}</b>user groups</div></div>
    </div>
    <div class="filters" role="group" aria-label="Language">
      <button type="button" data-lang="all" aria-pressed="true">Both</button>
      <button type="button" data-lang="en" aria-pressed="false">English</button>
      <button type="button" data-lang="ar" aria-pressed="false">العربية</button>
    </div>
  </div>
  ${tree.map((s) => `<section class="segment" id="seg-${s.seg}"><h2>${esc(s.name)}</h2>
    ${s.flows.map((f) => `<section class="flowsec" id="flow-${f.flow}"><h3><code>${f.flow}</code>${esc(f.title)}</h3>${f.summary ? `<p>${esc(f.summary)}</p>` : ''}
      ${f.screens.map((sc) => `<div class="screen"><h4>${esc(sc.title.en)}${sc.state ? `<span class="st">${STATE[sc.state] || sc.state}</span>` : ''}</h4><div class="shots">
        ${sc.v.map((v) => `<figure class="${v.phone ? 'phone' : ''}" data-lang="${v.lang}"><button type="button" data-src="${v.src}" data-cap="${esc(`${f.flow} ${f.title} · ${sc.title.en}${sc.state ? ' · ' + (STATE[sc.state] || sc.state) : ''} · ${v.lang === 'ar' ? 'Arabic' : 'English'}${v.theme === 'dark' ? ' · Dark' : ''}${v.phone ? ' · Phone' : ''}`)}"><img loading="lazy" src="${v.src}" alt="${esc(`${sc.title.en}, ${v.lang === 'ar' ? 'Arabic' : 'English'}`)}"></button><figcaption>${v.lang === 'ar' ? 'العربية' : 'English'}${v.theme === 'dark' ? ' · Dark' : ''}${v.phone ? ' · Phone' : ''}</figcaption></figure>`).join('')}
      </div></div>`).join('')}
    </section>`).join('')}
  </section>`).join('')}
  ${missing.length ? `<p class="missing">Not captured yet: ${missing.join(', ')}</p>` : ''}
</main>
</div>
<div class="lb" role="dialog" aria-modal="true" aria-label="Screenshot">
  <div class="bar"><div class="cap"><b class="t"></b> <span class="n"></span></div><div><kbd>←</kbd><kbd>→</kbd> to move <kbd>Esc</kbd> to close <button type="button" class="close">Close</button></div></div>
  <div class="stage"><img alt=""></div>
  <button type="button" class="nav prev" aria-label="Previous">‹</button><button type="button" class="nav next" aria-label="Next">›</button>
</div>
<script>
const lb=document.querySelector('.lb'),img=lb.querySelector('img'),cap=lb.querySelector('.t'),num=lb.querySelector('.n');
let list=[],i=0,opener=null;
const visible=()=>[...document.querySelectorAll('figure button')].filter(b=>b.closest('figure').style.display!=='none');
function show(){const b=list[i];img.src=b.dataset.src;img.alt=b.dataset.cap;cap.textContent=b.dataset.cap;num.textContent=(i+1)+' of '+list.length;
  [list[i+1],list[i-1]].forEach(n=>{if(n){const p=new Image();p.src=n.dataset.src}})}
function open(b){list=visible();i=list.indexOf(b);opener=b;lb.classList.add('open');document.body.style.overflow='hidden';show();lb.querySelector('.close').focus()}
function close(){lb.classList.remove('open');document.body.style.overflow='';opener&&opener.focus()}
const step=d=>{i=(i+d+list.length)%list.length;show()};
document.addEventListener('click',e=>{const b=e.target.closest('figure button');if(b)open(b)});
lb.querySelector('.prev').onclick=()=>step(-1);lb.querySelector('.next').onclick=()=>step(1);lb.querySelector('.close').onclick=close;
lb.querySelector('.stage').addEventListener('click',e=>{if(e.target!==img)close()});
document.addEventListener('keydown',e=>{if(!lb.classList.contains('open'))return;if(e.key==='ArrowRight'||e.key==='ArrowDown')step(1);else if(e.key==='ArrowLeft'||e.key==='ArrowUp')step(-1);else if(e.key==='Escape')close();else return;e.preventDefault()});
let x0=null;lb.addEventListener('touchstart',e=>x0=e.touches[0].clientX,{passive:true});lb.addEventListener('touchend',e=>{if(x0==null)return;const dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>40)step(dx<0?1:-1);x0=null});
document.querySelectorAll('.filters button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.filters button').forEach(x=>x.setAttribute('aria-pressed',x===b));const l=b.dataset.lang;
  document.querySelectorAll('figure').forEach(f=>f.style.display=(l==='all'||f.dataset.lang===l)?'':'none')});
</script>
</body>
</html>
`;
writeFileSync('review/index.html', html);
console.log(`review/index.html: ${total} screenshots, ${flowCount} of ${allFlows} flows; missing: ${missing.join(' ') || 'none'}`);
