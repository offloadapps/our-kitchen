# Product requirements and behaviour

- Household: members have name, dietary needs and portion multiplier; per-day attendance, guests and guest dietary needs. Household includes gluten-free and dairy-free requirements; no personal identifiers needed in repo.
- Cookbook: recipes with base servings, standard ingredient rows (name, quantity, unit), complete GF, DF and GFDF variants, verified naturally GF/DF flag, search, favourites, edit/remove/view. Preserve stored instructions but no cooking workflow. Optional flexible ingredient groups with title and multiple ingredient options, quantities and units.
- Planner: inclusive date range up to 60 days, immediate preview, drafts saved only by Set plan; partial plans allowed, empty dates not planned. Choose compatible meals; oldest previously planned first, never planned first, alphabetical ties. Custom meals (takeaway, eating out, holiday, leftovers, no meal needed, custom name) count as intentional plans without shopping ingredients. Selecting flexible recipe prompts for at least one option per group; choices saved per day, reopen to edit. Calendar allows direct saved edits, shows actual planned meals, not blank dates as plans.
- Shopping: aggregate saved meals in range, scale by portions and compatible variants, warn and omit incompatible meals. Flexible selections included. Manual extras, aisle grouping, purchased ticks, complete shop and undo with per-meal purchase credits. Pantry staples are reusable independent of recipes, never automatically added or excluded. Search/manage staples.
- Shopping interaction: entire row tappable, 56px targets, haptics, stable positions, collected styling. Edit mode separates rename, quantity, remove, aisle assignment, row and aisle reorder (drag and arrows), save as staple. Shared persistent order. Recipe item overrides should affect current shop only, not cookbook. Actual implementation currently uses date-range scoped display overrides; audit lifecycle and purchase-credit semantics.
- Onboarding: six-step tutorial and help replay; offline use and shared sync. Mobile installation and reduced motion support.

These are intended behaviours; verify actual code and edge cases. No guarantee of allergen safety. Flexible options are shared across dietary variants and manually verified.

## Unreleased shopping and flexible choice refinements

Editing a recipe shopping row records an amount in its displayed unit. Completing the shop credits up to the outstanding amount, earliest planned dates first. Remaining quantities stay on the list. A changed date range, completed shop or modified requirement resets the applicable recipe ticks and display overrides. Skipped items can be restored. Manual extras remain separate. Undo restores the last completion's credits and, where the same shop and requirements still apply, its row edits.

Review a flexible choice when the options or attending dietary requirements change. Ingredients from stale or unreviewed flexible selections are omitted with a warning. The household still verifies individual products, substitutions and cross-contact manually.

Recipe items aggregate across case and spacing differences and compatible metric units (g/kg and ml/l). Ingredient qualifiers stay part of their identity. Existing dated credits still use the original recipe units.


## Multi-household beta

- One public signup link lets testers create a username and password and start an empty private kitchen without email.
- An account belongs to one kitchen. A kitchen owner can create and revoke pending one-time invitations in **People with access** and share links themselves. Invitations expire in seven days. Joining a shared kitchen never adds a meal attendee automatically.
- The beta operator can pause creation of new kitchens. Existing members can sign in and valid household invitations can still be accepted.
