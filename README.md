# Our Kitchen

Private single-household dinner planner, mobile-first installable PWA. Plain HTML/CSS/JavaScript, no build step, no paid APIs required. Hosted at https://offloadapps.github.io/our-kitchen/.

## Run and deploy
Serve the repository root over HTTP locally (e.g. python -m http.server 8000). GitHub Pages: Settings > Pages > Deploy from branch main, root. Install via Safari Add to Home Screen on iOS or supported Android browser. HTTPS is needed for production service workers.

## Shared household setup
Create a Supabase project, run supabase.sql once on a fresh database, create the household users in Authentication > Users and insert their UUIDs into kitchen_members using the example in the SQL. Configure the project URL and public publishable key in index.html. Never commit a service-role key, passwords, household data or database dumps. The public key is not a secret; RLS is the access boundary. All allowlisted users share one household. Verify policies and auth settings before use.

The existing deployment uses an external Supabase project and a pinned Supabase JS CDN import. Local browser mode and shared offline cache are not backups.

## Handoff
Read AGENTS.md, FEATURES.md, ARCHITECTURE.md, BACKUP.md, TESTING.md and CHANGELOG.md. Source is authoritative for actual behaviour; docs describe intent and known gaps. Start with a read-only audit. No live credentials or production data are needed for source review.

## Audit-fix rollout

Run node --test before deploying. For atomic shared writes, apply migrations/001_compare_and_write_kitchen_items.sql after supabase.sql and verify on a disposable project. The release remains compatible with the original schema during migration, with client-side conflict checks only until the new function is installed. Deploy the static assets together and verify a cold and warm reload. See TESTING.md and BACKUP.md.
