# Build brief: auton-web wave 1 and 2

Read `AGENTS.md` here and `vendor/auton-design/AGENTS.md` first. This brief says who owns what so builders working in parallel never collide.

## Inspiration (from the product owner)
Two videos, contact sheets in `vendor/auton-design/knowledge/inspiration/videos/`:
- **Resizable mail sidebar**: dense, quiet lists; one-line rows (name, subject, preview, time) grouped under date headers (Today, Yesterday, Earlier this week); list and detail side by side with a draggable divider (`Resizable`).
- **Tree sidebar with blur reveal**: a calm tree nav with expand and collapse all, staggered reveal, a page header with a facts row (Date, Type, Version) under the title (`PageHeader` facts, `FactsRow`), cross-fade between pages.
Take the feel, not the content: quiet type, hairlines, no boxes, lists before cards, detail beside the list on wide screens and as a page on phones.

## Ownership (folder, routes, flows)
| Area folder | Routes (prefix) | Requirement flows | Nav section, order range |
|---|---|---|---|
| `auth` | `/sign-in*`, `/signed-out`, `/session-expired`, `/invite/:token`, `/me`, `/me/sessions`, `/admin/sso`, `/fde/access*` | M1, A1, S1, F1 (+ D1 to D4 stand-ins) | settings 900-909 (SSO) |
| `people` | `/admin/people*`, `/admin/groups*`, `/admin/roles*`, `/admin/building-rights` | A2, P1, P2, P3, A12, S21 (effective permission display) | access 300-339 |
| `scopes` | `/access/*` | P4, P5, P6, P7, P8, P9, S16, S22 | access 340-399 |
| `settings` | `/settings/*`, `/admin/releases*` | A11, A13, A10, P10, P11, P12, S10, S12, S23 | settings 910-999 |
| `registry` | `/admin/agents*`, `/admin/policies*`, `/admin/lifecycle`, `/admin/linking`, `/admin/external*` | A3, A4, A14, A15, A16, S3, S15 | govern 200-249 |
| `ops` | `/admin` (overview), `/admin/connections*`, `/admin/knowledge*`, `/admin/tools*`, `/admin/models*`, `/admin/spend*`, `/admin/incidents*`, `/audit*` | A5, A6, A7, A8, A9, S2, S5, S11, S17 | govern 250-299 |
| `work` | `/inbox*`, `/decisions/:id`, `/ask*`, `/work*`, `/history*`, `/notifications*`, `/agents/:id` (owner view), `/me/deputy` | M2 to M9, S4, S6, S7, S8, S9, S14 | work 100-199 |
| `build` | `/build`, `/build/agents*` | B1 to B17, S13, S14 | build 400-459 |
| `compose` | `/build/workflows*`, `/build/linked*`, `/runs/:id` (multi-agent run) | B18 to B26, S18, S19, S20 | build 460-499 |
| `fde` | `/fde*` except `/fde/access*` | F2 to F10 | work 500-599 (FDE only) |

Link between areas with these paths even before the other area exists (the shell shows not found until it does).

## Each screen
- PageHeader (title, facts, one primary action), then content. Lists use `DataTable` (dense, sortable, bulk actions) or `ListRow` lists grouped by date; detail uses `Resizable` list and detail on wide screens, a page on phones.
- Every state through `<Async>` plus the domain states from the pattern. Destructive actions use `Dialog` with what will happen, who is affected, and undo or the reason it cannot be undone. Changes that need a second person show the pending change (`ChangeReview`).
- Anything an agent prepared carries: prepared by (Orb avatar via `Avatar kind="agent"`), evidence, confidence, cost, undo.
- Register screens in `feature.screens` for the review gallery: every flow you own gets at least its main screens in the order a person meets them, with `states` for the important non-happy states (empty, error, denied, stale, first_use as fits), `as` for the right person (ids in `src/api/fixtures/people.ts`: p_noura admin, p_omar admin and builder, p_sara team admin, p_lama builder, p_faisal business user, p_huda auditor, p_fde_ali FDE, `signed-out` for public screens), and `click` to open a dialog or sheet worth showing. Set `segment` when the flow belongs to another segment (M1 is member, F1 is fde, S* is system).

## Checking your work
1. `npm run check` must pass (typecheck, lint, build).
2. Run your own dev server on your port (`npx vite --port <yours>`), then `BASE=http://localhost:<yours> node scripts/capture.mjs --only <your flow ids> --dark --phone` and look at the PNGs in `captures/`. Fix what looks wrong: spacing, alignment, overflow, Arabic, dark theme, phone.
3. For interactions, use at most one browser tab (Chrome DevTools MCP) on your port and close it when done.
4. Run the reviews the skills describe on your screens: auton-ux-review (states, heuristics, polish rules), web-design-guidelines, wcag-audit-patterns, and tufte for charts. Fix what they find.
5. Stop your dev server. Do not commit; the lead commits. Report: screens built per flow, requirement IDs covered and any not covered with why, deviations, shared-code requests, open questions.
