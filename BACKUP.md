# Backup and recovery

Repository contains code and schema, not household accounts or live data. Never commit private exports to this public repository.

Use Supabase dashboard backup facilities where available or an authorised database export of kitchen_items and kitchen_members, plus secure record of project/auth configuration. Store encrypted outside GitHub. Verify backup availability for the actual plan; do not assume automatic backups. Record export date and schema version. Authentication users require separate supported auth migration or recreation; do not export passwords or expose tokens. On a new project run supabase.sql once, recreate users, map new UUIDs into kitchen_members, restore validated kitchen_items using authorised admin tooling, configure public URL/key, test with disposable data before switching production. Do not overwrite live data without explicit approval and verified backup.

In-app export/import is not implemented or verified. Recommended future work: versioned JSON household export, validation, preview and explicit confirmation, safe merge/replace, no auth secrets. Browser offline cache is not a durable backup.
