# Interactive stories — a quick guide

Interactive stories are stories your readers **play**: they make choices, roll against stats, type their
name — and the characters, places and things of your world change *in their playthrough*. Your wiki always
stays canon.

## Find them

- **Home** of your world → the **Stories** card lists every story with Play / Read / Edit, plus
  “Interactive story” and “Manuscript” buttons.
- **Manuscript** (feather tab) → your shelf. Interactive stories carry a cyan **Interactive** ribbon; the big
  **New interactive story** tile starts one.
- **⌘K** → type “interactive”, “play …” or the story's title.
- **Public wiki** → the **Stories** link in the header, the Stories section on the home page, the
  `/wiki/<world>/stories` page, and **Appears in** on every card a story features.
- Readers play at `/play/<story>` (old `/read/<story>` links forward there).

## Create

1. Manuscript → **New interactive story** (or turn a manuscript into one: story menu → *Make interactive…* — each
   chapter becomes a scene).
2. **Map**: double-click to add a scene. Drag from a choice's dot to another scene to link them, or into
   empty space to create the next scene. **Auto-arrange** lays everything out left-to-right, one lane per
   chapter (undo with ⌘Z).
3. **Write**: the scene text readers see. `@` mentions a card (it unlocks in the reader's codex),
   `{{Your name}}` or `{{Oren Duskmere.Trust}}` shows a value, **Conditional text** shows a passage only
   when a condition holds.
4. **Inspector** (right): scene settings (start scene, ending: good / bad / neutral / milestone, effects when
   the reader arrives, a timer) and **choices**:
   - *Choice* — a button, optionally locked behind conditions (shown greyed with a hint, or hidden).
   - *Stat check* — d20, 2d6, a chance curve or a plain threshold against a stat; success and failure go to
     different scenes.
   - *Reader input* — the reader types a name or number into a variable.
   - *Redirect* — jumps automatically when its conditions hold (great for “if trust ≥ 5…” branches).
   - *Effects* — change numbers, set flags, change a card property (e.g. a city's Status → “Burning”), unlock
     a codex entry, give or take an item.
5. **Variables** tab: stats, flags, text, lists, **relationship meters** (Trust / Affection … per character)
   and values that **start from a card property** — readers begin with the world's value; the story changes
   only their copy.
6. The **Issues** badge checks the story as you write: unreachable scenes, dead ends, missing targets,
   conditions that can never be true.

## Playtest

**Playtest** plays the unpublished story exactly like readers will. Debug mode shows hidden choices and why
a choice is locked, lets you edit variables live and start from any scene (“Play from here” in Write).

## Publish & share

Switch the bottom bar to **Publish** → **Publish**. Secrets (GM-only blocks, hidden text, author notes) are
removed and only cards visible on your wiki are included. Copy the link to share it; your world's wiki lists
it under **Stories** (make the wiki Public or Unlisted in the Wiki tab so readers can reach it). Edits stay
private until you press **Update published version**.

Readers get: a book-like reading flow, a character sheet with meters, a codex of the world as their
playthrough knows it, a map of the paths they explored, an endings collection, three save slots plus
autosave, “undo last choice”, and “read my path as a book”.
