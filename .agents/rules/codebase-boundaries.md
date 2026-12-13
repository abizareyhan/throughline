# Codebase Boundaries & Data Separation Rules

## 1. Strict Separation of Codebase vs. User World Data
- **The codebase is the software application** (Throughline / Throughline engine, components, server, standard kit sample worlds).
- **User worlds and personal lore are user data/content**: User-created worlds, characters, personal romance arcs, storylines, and custom world lore must **NEVER** be committed, hardcoded, or stored inside the repository codebase.
- Never add strings, mock data, character profiles, or narrative canon rules relating to the user's personal worlds into `app/`, `scripts/`, or `.agents/`.

## 2. No World-Specific Scripts or Character Batches
- Do not create ad-hoc inspection, update, or mutation scripts for specific user worlds in the repository's `scripts/` directory (e.g., no scripts targeting specific character IDs, custom timelines, or personal pairings).
- Do not add batch data files, radar block injectors, or character seeding scripts for personal worlds into source control.
- If one-off operational scripting is ever needed, keep it strictly in ephemeral scratchpad directories (`scripts/scratch/` or assistant scratch) and discard it immediately after use.

## 3. Tooling and CLI Must Remain Agnostic
- All codebase scripts, seeds, migrations, and CLI tools must remain completely world-agnostic.
- Never hardcode specific user world names or world IDs as defaults in any script or configuration.

## 4. No World Backups or Personal Uploads in Git
- Do not store user world JSON dumps or backup archives in the repository.
- Do not commit user-uploaded media files or personal world assets into source control.
