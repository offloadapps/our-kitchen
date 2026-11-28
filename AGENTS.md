# Agent instructions

Read README.md, FEATURES.md, ARCHITECTURE.md, TESTING.md, BACKUP.md and CHANGELOG.md before changing code. Inspect actual source; do not assume documented intent is implemented correctly. Preserve existing user data and backward compatibility. Audit first, report evidence and proposed changes, await approval for implementation.

## Product constraints
Private family dinner planner, not a commercial multi-tenant product. UK terminology, mobile-first Android and iOS, simple shared experience, minimal ongoing costs. No unnecessary frameworks, build tooling, paid services, cooking mode, photos, avatars or decorative clutter. Warm cream/forest-green palette, serif headings, clear card separation, compact accessible controls. No em dashes in user-facing copy. Preserve existing features unless explicitly asked to remove them.

Dietary compatibility is critical: never silently substitute incompatible ingredients or claim allergen safety. Flexible choices currently require manual dietary verification. Preserve draft vs saved plans, per-day attendance, portions, and shopping purchase credits. Do not expose private data or use live household accounts for testing. Never reset production or run destructive SQL. Keep changes small, validate and document limitations; do not claim browser tests without running them.
