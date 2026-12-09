#!/usr/bin/env node
// Prints a requirement section, its flow and related open decisions: node scripts/req.mjs A2 [M1 ...]
// Source: the requirements data shipped in requirements/ (copied from the research site).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx);
for (const f of ['requirements/data.js', 'requirements/flows.js']) vm.runInContext(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), ctx);
const W = ctx.window;
const ids = process.argv.slice(2);
if (!ids.length) { for (const s of W.SEGMENTS) console.log(`${s.id}: ${s.name}\n  ${s.sections.map((x) => `${x.id} ${x.t}`).join(' | ')}`); process.exit(0); }
for (const id of ids) {
  for (const seg of W.SEGMENTS) for (const sec of seg.sections) if (sec.id === id) {
    console.log(`# ${sec.id} ${sec.t} (${seg.name})\n`);
    console.log(JSON.stringify(sec, null, 1).slice(0, 12000));
  }
  const fl = W.FLOWS.find((f) => f.id === id);
  if (fl) console.log(`\n## Flow ${fl.id}: ${fl.title} (${fl.actor})\n${fl.summary}\n\n${fl.mermaid}\n`);
  const d = W.DECISIONS.filter((x) => x[3] && x[3].split(/,\s*/).some((r) => r.startsWith(id + '.') || r === id));
  if (d.length) console.log('## Open decisions\n' + d.map((x) => `- ${x[0]} ${x[1]}: ${x[2]}`).join('\n'));
}
