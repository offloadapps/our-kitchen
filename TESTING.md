# Regression checklist

Use disposable data/local or separate test Supabase project. Never alter live household data. Record environment, actual results and failures. Syntax checks alone do not establish functionality.

- Load via HTTP, inspect console, PWA install on Android Chrome and iOS Safari; offline reload after initial visit, reconnect, update cache.
- Login allowed/denied accounts; verify anonymous and nonmember cannot access records; two authorised sessions sync add/edit/delete; offline pending edits, reconnect, conflicts, sign out and account separation.
- Household add/edit/delete, attendance, guests and fractional portions. GF, DF, GFDF and missing variants; no silent unsafe fallback.
- Recipe CRUD, favourites/search, ingredient validation, variant copy, flexible group CRUD and multiple choices, cancellation and reselect, old recipes without flex.
- Planner range boundaries, partial/empty plans, discard drafts, saved vs pending indicators, history sort, custom meals, calendar edits, date highlights.
- Shopping aggregation, quantities, credits, partial completion and undo, extras, pantry, flexible choices, missing variant warnings. Tick anywhere with either hand, stable order, hide/reset, edit mode, rename/quantity/remove without cookbook mutation, aisle and row reorder via touch and arrows, cross-device persistence. Test override scope, completion/undo and reused ranges.
- Tutorial, keyboard navigation, focus, labels, contrast, reduced motion, narrow screens and large text.

Automated test coverage has not been established. Add isolated tests for pure functions (dates, variants, scaling, credits, flex, ordering, flatten/apply) and browser integration tests after audit. Prefer minimal dependencies; do not restructure production solely to satisfy tests without approval.

## Audit fixes regression checks

Run node --test from the repository root. The suite covers dietary aliases and variant selection, flexible ingredient review, purchase allocation and tick identity, shared record rebasing, and positive quantity validation. No package installation is required.

For browser checks, serve the app over HTTP with a disposable profile and mock the shared transport or point a separate test checkout at a disposable Supabase project. Existing production credentials must never be used. For PostgreSQL integration, apply supabase.sql and then migrations/001_compare_and_write_kitchen_items.sql to a fresh test project. Verify membership grants, concurrent stale batch rejection and all-or-nothing writes, reconnect and conflict review, plus backup and restore before any production migration.


## Household beta tests

Run psql -X -f tests/private-households.sql against an empty disposable PostgreSQL cluster. The test creates stub Auth roles, applies the baseline and migrations, and checks legacy data continuity, signup permissions, invitation redemption, household isolation and atomic writes. For staging, also confirm that username accounts can be created with no mail configuration and verify that two signed-in browser profiles receive Realtime updates only for their own household.
