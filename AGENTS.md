# auton-web: instructions for AI agents

The Auton product console. Frontend first: every screen reads data through typed functions that call `mock()` today and the real API later. The design system is the git submodule `vendor/auton-design` (one source of truth); follow `vendor/auton-design/AGENTS.md` for every design rule.

## Before you build a screen
1. Read the requirement and flow: `node scripts/req.mjs <ID>` (e.g. `A2`, `P4`, `M3`) prints the section, its requirements and the flow chart, plus open decisions.
2. Read the pattern in `vendor/auton-design/knowledge/patterns/` and the component specs you will use.
3. Use components from `@auton/ui` only (inventory: `vendor/auton-design/knowledge/components/ui-manifest.json`, examples in `vendor/auton-design/apps/gallery/src/demos/`). Never rebuild or restyle one. If something is missing, compose existing ones and say so in your report.
4. Skills to apply: the Auton skills in `vendor/auton-design/skills/` (auton, auton-patterns, auton-components, auton-code, auton-content, auton-rtl-arabic, auton-accessibility, auton-ux-review, auton-data-viz, auton-motion), plus emil-design-eng, web-design-guidelines, tufte (any chart), wcag-audit-patterns, nielsen-heuristics-audit.

## Code shape
- One folder per area: `src/features/<area>/` with `index.ts` exporting `feature: Feature` (nav, routes, screens), `api.ts` (typed functions using `mock`/`mutate`), `types.ts`, `fixtures.ts`, screens in `*.tsx`. Never edit another area's folder; shared code in `src/app`, `src/lib`, `src/api` changes only through the lead.
- Shared fixtures: `src/api/fixtures/` (people, teams, groups, orgs, connectors, agents). Reuse these ids so areas link to each other (`/admin/people/p_sara`, `/agents/a_invoice`).
- Every screen is wrapped in `<Shell title breadcrumbs>`; data through `useApi` and `<Async>` from `src/lib/query.tsx`, which render loading, error, offline, permission and empty states. Add `?state=empty|error|denied|loading|stale|partial|offline|first_use` to any URL to check them.
- Copy: `const t = useT(); t('English', 'العربية')`. Fixture text is `{ en, ar }` read with `useBi()`. Arabic is written by meaning, Western digits, `Money` for amounts, `RelativeTime` for times.
- Roles (D5): everyone signed in is a business user; roles are builder, team_admin, admin, auditor, fde. Gate routes with `roles` and actions with `useSession().has(...)`.

## Rules that fail review
Tokens only (`text-fg-*`, `bg-canvas`, `p-s4`, `hover-fine:`), no hex or default palette classes, no em or en dash, no eyebrows, minimal copy, fewer boxes (spacing, type, hairlines; boxes only for dialogs, popovers, sheets, menus), one primary action per view, every state designed, agent-prepared items show evidence, uncertainty, cost and undo, every agent has one owner, English and Arabic RTL, light and dark, WCAG 2.2 AA, 44px touch targets, phones work.

## Checks
`npm run check` (typecheck, auton-lint, build). `npm run capture` writes the review screenshots for every `screens` entry.
