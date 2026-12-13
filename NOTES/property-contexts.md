# Property contexts

A second axis for card property values, next to periods. A value can depend on **when** (period) and **in which
context** (Public, Private, With family, …). For example, "Friendly" can read "warm" in public and "guarded" in
private during the same period, and either can change in a later period.

Contexts are **per card and dynamic**: two cards of the same type can use different contexts or share some.
They aren't tied to the type. They are also not Looks: Looks vary the cover and gallery, contexts vary
property values.

## Model

- **Registry**: `contexts` table (id, world, name, colour, sort), next to `epochs`. It makes "the same context"
  on two cards the same id, so renames propagate and MCP can name contexts. Names are unique per world, case-insensitive
  (create-by-name returns the existing one; renaming onto another name is refused, so merge instead).
- **Per card**: Y meta key `contexts`, the ordered context ids the card uses. It is mirrored into
  `documents.meta.contexts` by `server/collab.ts`, `applyOffline` and `mirrorColumns` (`app/lib/collab.server.ts`).
- **Per property**: `PropertyEntry.contexts?: ContextValue[]`. Each entry is `{ contextId, value?, temporal? }`,
  the context's own baseline plus its own timeline. `value` / `temporal` on the property stay the default
  context, so code that doesn't know about contexts shows the default value.

### Resolution (`app/lib/contexts.ts`)

`valueIn(p, contextId, pos, idx)` returns the first of these that applies:

1. The context's override in effect at `pos`.
2. The context's own baseline.
3. The default timeline at `pos` (`valueAt`).

`latestValueIn` / `baselineIn` mirror `latestValue` / `p.value`.

A context **carries its value forward**. Private set to "guarded" stays "guarded" after the default changes in
a later period. To rejoin the default, give the override an `untilEpochId` (the period editor's reset), or
remove the context's values for that property ("Reset to default").

Other helpers:
- `withContext` / `withoutContext` edit one entry, dropping empty entries and the key when none are left.
- `mapAllValues` touches every value: default, over time, and per context. card ↔ cards conversion uses it.
- `countInContext` gives the chip counts.

## Where it shows

- **Card** (`Properties.tsx`, `ContextStrip.tsx`):
  - With contexts, a chip strip `Default · <card's contexts> · +` sits above the properties. Without any, there
    is a "Contexts" button next to "Add property".
  - The selected chip is local "viewing as" state. Rows show that context's value; inherited values are muted.
    Edits write the context's baseline, or its latest override when the type shows the latest value and one
    exists. A row with its own values gets "Reset to default".
  - The clock expander (`TemporalValues`, now taking `list` / `resolve`) edits the context's own timeline;
    inherited rows fall back to the default timeline.
  - The strip is hidden while translating; translations are of the default values only, as with periods.
- **World settings → Contexts** (`ContextSection.tsx`): add, rename, recolour, reorder, merge, delete, with usage
  counts.
- **Graph hover card**: under each property, up to 3 muted sub-rows for contexts whose value differs from the
  shown one, resolved at the slider's date (or latest/baseline, as on the card).
- **MCP**:
  - Read: `get_document` → card `contexts` (names), and per property `overTime` and `contexts[]` (with names).
    The Markdown resource lists them inline.
  - World overview: `get_world` → `contexts`.
  - Write: `update_card` `contexts` (replace the card's list; values in dropped contexts go) and
    `contextProperties` (`{ name, context, period?, value?, clear? }`; unknown context names are created and
    added to the card).
  - Tools: `list_contexts`, `edit_contexts`.
- **Backup / export**: `throughline.json` carries `contexts`; restore matches them by name (ids inside
  documents are remapped). Vault Markdown frontmatter adds `Property (Context)` keys for context baselines.

## Lifecycle

- `forgetContext` (delete) drops the context from every card's list and every property, live through
  `applyDocPatch`. `mergeContext` moves values into the target first (target values win) and then deletes.
- `forgetEpoch` also strips a deleted period from context timelines.
- Type re-sync keeps `contexts` like it keeps `temporal` (`syncProps` in `app/routes/api/types.ts`,
  `mergeTypeProps` in `TypeMenu.tsx`).

## Deliberately default-only (for now)

- **Published wiki**: only the default value. Context values can be private by nature (spoilers, secrets), so
  showing them publicly needs a product decision, e.g. a per-context "show on wiki" flag.
- **Derived links from card/cards properties** (`derive.ts`, `referenceRuns`): only from the default timeline.
  Context-specific references would need a context column in the `links` key, or the context folded into
  `label`. Decide when there's a real need.
- **Graph**: there is no context selector; the hover card lists the differing values instead.

## Schema

The table was created with an additive `CREATE TABLE` matching the Drizzle definition (constraint name
`contexts_world_id_worlds_id_fk`), so a later `npm run db:push` sees no diff.
