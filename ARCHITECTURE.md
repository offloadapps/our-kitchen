# Architecture

index.html contains UI, CSS, state, event delegation and Supabase integration. manifest.json and icon.svg provide PWA metadata; sw.js caches shell and CDN requests, network-first. No build step. Supabase JS imported from esm.sh pinned to 2.49.4.

State: people, recipes, days, extras, checks, shop, start, count. Recipes store ingredient strings as quantity | unit | name, newline separated, plus variants and flex groups. Days store attendance, guests, recipe ID (custom: prefix for custom meals), and flexible selection snapshots. Draft range and draftDays are in-memory Planner edits. Calendar writes directly. Shopping aggregates outstanding requirements by ingredient/unit and purchase credits per date/recipe/key. checks also stores pantry, aisle assignments, ordering, overrides and undo metadata.

Original Supabase baseline: kitchen_members allowlist and kitchen_items(kind,item_id,value JSONB) primary key. RLS permits authenticated allowlisted members to read/insert/update all household records. Migration 002 replaces this with household-scoped access. Flatten state into individual records; tombstones use {__deleted:true}; pending queue and remote map merge, local cache, realtime subscription. Same-record concurrent edits can conflict. No production verification implied. SQL is fresh-install oriented, not an idempotent migration framework.

Audit risks: stale remote refresh during editing, conflict handling, offline retry and service-worker update lifecycle; dietary variants and flex safety; shopping override quantity is display-only while purchase credits use underlying requirements; hidden overrides may persist when range reused; reorder across aisles, drag on touch, undo interaction, orphaned records, escaping and accessibility. Keep schema backward compatible. External dependencies: GitHub Pages settings, Supabase project/auth/data, CDN availability.

## Unreleased audit fixes

kitchen-rules.mjs holds pure dietary, flexible choice, shopping credit and record comparison functions. The shell starts without the Supabase SDK and attempts shared mode after local render. The service worker precaches the versioned local shell and allows runtime caching for the existing SDK host.

Shopping cycle and demand signatures scope edits and ticks independently of dated credits and global aisle preferences. Legacy shopping ticks and display-only overrides are ignored by the new shop. Historical credits and definitions remain readable. A flexible selection stores its verified dietary tag set, and stale or unreviewed options are omitted from shopping with a warning.

The sync layer pages the snapshot and buffers live changes through initial load, preserves local edits during refresh, and stores a base value with each queued record. Disjoint fields can merge. Known same-field conflicts require a choice. With migration 001 installed, the server rejects a stale batch atomically. Older databases still accept ordinary upserts and retain their short race window. Old open clients also use their original write semantics until refreshed. There is no tombstone retention policy yet.


## Household boundaries

Migration 002 adds a household key to memberships and items. The item primary key is (household_id, kind, item_id). Read RLS and scoped atomic writes enforce membership in the database. The old write signature is limited to the original household. Realtime subscriptions and client caches carry the household ID. Use application tombstones for item removal. Physical deletes of published records need separate Realtime review before an administrative cleanup.

Owners and the beta operator are separate roles. Privileged RPC helpers live in the non-exposed kitchen_private schema with explicit identity or role checks. The private invites table stores token hashes, never raw invite tokens. Invite redemption requires a signed-in account and possession of an unused token. The registration function creates username accounts with internal Auth addresses and uses a bounded database gate. No email is sent by the beta flow. The operator can manage the public signup flag without access to other household data through the app.
