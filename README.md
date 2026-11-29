# Our Kitchen

Private household dinner planner, mobile-first installable PWA. Plain HTML/CSS/JavaScript, no build step, no paid APIs required. Hosted at https://offloadapps.github.io/our-kitchen/.

## Run and deploy
Serve the repository root over HTTP locally (e.g. python -m http.server 8000). GitHub Pages: Settings > Pages > Deploy from branch main, root. Install via Safari Add to Home Screen on iOS or supported Android browser. HTTPS is needed for production service workers.

## Shared household setup
Create a Supabase project, run supabase.sql once on a fresh database, create the household users in Authentication > Users and insert their UUIDs into kitchen_members using the example in the SQL. Configure the project URL and public publishable key in index.html. Never commit a service-role key, passwords, household data or database dumps. The public key is not a secret; RLS is the access boundary. The baseline schema places these initial users in the existing kitchen when migration 002 runs. Verify policies and auth settings before use.

The existing deployment uses an external Supabase project and a pinned Supabase JS CDN import. Local browser mode and shared offline cache are not backups.

## Handoff
Read AGENTS.md, FEATURES.md, ARCHITECTURE.md, BACKUP.md, TESTING.md and CHANGELOG.md. Source is authoritative for actual behaviour; docs describe intent and known gaps. Start with a read-only audit. No live credentials or production data are needed for source review.

## Audit-fix rollout

Run node --test before deploying. For atomic shared writes, apply migrations/001_compare_and_write_kitchen_items.sql after supabase.sql and verify on a disposable project. The release remains compatible with the original schema during migration, with client-side conflict checks only until the new function is installed. Deploy the static assets together and verify a cold and warm reload. See TESTING.md and BACKUP.md.


## Multi-household beta rollout

1. Verify recovery before altering the live schema. For a new database, apply the baseline and migrations 001 and 002. For the existing deployment, apply only migration 002. The migration snapshots the original items and memberships inside a private schema before assigning them to the legacy kitchen. The snapshots stay inside the project and are inaccessible to app accounts. Public signup starts paused.
2. Deploy the kitchen-register Edge Function with its kitchen-account.mjs dependency from the repository root. The route accepts requests before sign-in and enforces a server-side registration gate. Keep the service-role key in the runtime. The default production origin is https://offloadapps.github.io. Use a separate project and origin for staging. No Auth email settings need changing.
3. Publish the static app after the migration. Verify the existing kitchen first. The previous client can read and save the existing kitchen by using migration 001's original RPC signature.
4. In the existing kitchen open **Household → People with access → Public signup**. Choose **Allow new kitchens**, then copy the signup link. The existing kitchen's owners operate the beta by default. A developer can set admin_user_id on kitchen_private.beta_settings to designate a single operator. **Pause new kitchens** stops new kitchens while existing accounts and unused household invites continue to work.

New testers use a username and password. The registration function creates the underlying Auth account without sending mail. The username maps to an internal Auth address and is shown as a username in the app. Existing email-and-password accounts remain supported. There is no email password recovery for the username accounts.

Owners create one-time join links in **People with access** and share them directly. Anyone holding an unused invite link can redeem it once, so share it only with the intended person. Joining a kitchen does not create a meal attendee.
