# Changelog / handoff history

Unreleased, November 2026. Historical summary, not exhaustive release tags.
- Local-first PWA, shared Supabase auth/RLS/realtime and offline pending queue; tombstone deletion fix.
- Household dietary variants, attendance/portion scaling, cookbook editor, calendar and planner drafts, shopping credits and undo.
- Native-style meal picker, history ordering, custom meals, onboarding, pantry staples, visual polish.
- f54cb71: flexible ingredient groups and per-day selection.
- 91c91ee: empty calendar dates no longer highlighted as planned; actual saved meal count.
- afee4d4: full-row shopping ticks, edit mode, ordering and display overrides.

Recent changes passed JavaScript syntax checks only; live mobile, drag, sync and full regression testing outstanding. See ARCHITECTURE.md and TESTING.md. Documentation handoff does not certify production readiness.

## Unreleased audit fixes

- Validate new recipe servings and household portions, handle common GF/DF spellings, and flag flexible choices for review after options or dietary requirements change.
- Credit numeric shopping quantities in the recipe unit. Scope collection and display edits to the current date range, shop and requirements. Add skipped-item recovery and preserve shopping history and dated credits.
- Keep Planner date drafts on the active tab, show pending attendance changes, and retain past meal names when deleting a recipe.
- Preserve forms through refresh, clear shared runtime and cache on sign-out, page shared snapshots and rebase known disjoint edits. Add an optional atomic write migration for stale snapshots.
- Start local mode independently of the network SDK. Add installation icons, tighter service-worker caching, focus retention and mobile shopping fixes.


## Unreleased household beta

- Added public account and kitchen setup, private household boundaries, owner-issued join links, and an operator switch for new kitchens. Existing records and memberships migrate to one legacy kitchen.
