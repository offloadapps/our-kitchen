# Backup and recovery

Repository contains code and schema, not household accounts or live data. Never commit private exports to this public repository.

Use Supabase dashboard backup facilities where available or an authorised database export of kitchen_items and kitchen_members, plus secure record of project/auth configuration. Store encrypted outside GitHub. Verify backup availability for the actual plan; do not assume automatic backups. Record export date and schema version. Authentication users require separate supported auth migration or recreation; do not export passwords or expose tokens. On a new project run supabase.sql once, recreate users, map new UUIDs into kitchen_members, restore validated kitchen_items using authorised admin tooling, configure public URL/key, test with disposable data before switching production. Do not overwrite live data without explicit approval and verified backup.

In-app export/import is not implemented or verified. Recommended future work: versioned JSON household export, validation, preview and explicit confirmation, safe merge/replace, no auth secrets. Browser offline cache is not a durable backup.

Before a release with SQL changes, create and verify a current backup, then rehearse the migration and restore in a separate project. Run the baseline schema only on a fresh database, then run each numbered migration in order. The first migration adds a function and grants without rewriting household records. Verify the function and permissions after restoring.


After migration 002, include kitchen_households and kitchen_private.beta_settings in the recovery plan, as well as kitchen_members and kitchen_items. Preserve household IDs and reconnect membership and operator IDs to restored Auth accounts. Pending invitations can be reissued after a restore.
