# Blade Runner Sheets

Editable Blade Runner, NPC and spinner sheets for the Blade Runner RPG, with a core / Replicant Rebellion switch. Plain HTML, CSS and JS; no build step.

- **Saved in your browser** (`br-sheets-v1`). Back up and restore from the side panel.
- **Derived values** follow PRD §8: Health = ceil((Strength die + Agility die) / 4), Resolve = ceil((Intelligence die + Empathy die) / 4), with the Replicant adjustments for each ruleset.
- **Build advice** compares your increases with the starting budget. It warns and never blocks.
- **The campaign**: share a sheet and the other Blade Runner tools can read it (`/tools/br-campaign.js`).
- **Print**: A4 portrait, black on white.

## Tables file (optional)

The page holds no book text. To get archetype lists, random names and so on, import a JSON file in format `br-sheets-tables/1`. It stays in this browser. `data/sample.json` shows the layout with invented words. Your real file lives in the private data repo and is never committed here.

Layout: `tables` (`{ id: { dice, rows: [{ lo, hi, n }] } }`, e.g. `archetype.core.human`) and `archetypes` (`core` / `rebellion`, each `{ Name: { keyAttribute, keySkills, chinyenDie, coverTypes, tables: { specialty, appearance, name, gear, home } } }`).
