# Agent Guidelines & Repository Boundaries

## Strict Separation of Codebase vs. User World Data
- **This codebase is the software engine**: It contains the application code, UI components, server, and generic starter kit samples.
- **User worlds are external content**: Personal worlds, characters, custom lore, and story arcs are strictly user content and must **NEVER** be committed, hardcoded, or stored in this repository.
- **No world-specific scripts**: Do not place ad-hoc inspection, mutation, or character update scripts for personal worlds in `scripts/`.
- **No world backups or batch data**: Do not commit personal world JSON dumps, character batch files, or user uploads to this repository.
- **Agnostic tooling**: All CLI utilities and seed scripts must remain completely agnostic of any specific user world.
