PRD — Blade Runner RPG tools
============================

Started 2026-12-07. Sections 1–7 are the plan. **Section 8 is empty and must be filled in by a rules pass, from the user's own copy of the book, before any tool logic is built.**

Readers:

1. The rules session reads the book and settles section 8, and writes the private data files in section 6a.
2. The build session builds the tools from this document once section 8 is filled in.

This file is in a repository that will be public. It carries no rulebook text, no table contents and no effect wording. It names rules by section or page number and gives numbers and structure only. Keep it that way when you edit it.

1. Goal
-------

Prep-and-play tools for the Blade Runner RPG in the shape of the Coriolis tools (`jonathanpay/coriolis-tools`). The game is an investigation game, so the centre of gravity is the case, the Voight-Kampff test and the character, not travel or exploration.

2. Principles
-------------

Carried over from the Coriolis tools.

- The page carries machinery; a data file carries the book's words. Dice, roll ranges, counts, thresholds, arithmetic and table ids go on the page. Table entries, descriptions, question text and any other prose come from a JSON file the user writes from their own copy of the book and imports on a Data tab. It is stored in that browser's localStorage and never uploaded.
- Without a data file every tool still works. It rolls dice, keeps state, and says which table and row to read.
- No book text in the public repo: pages, READMEs, tests, fixtures, sample data and this note. Demo data uses invented placeholder words.
- Self-contained pages. Plain HTML, CSS and JavaScript, no build step, no dependencies beyond Google Fonts and the shared scripts in `/tools/`.
- Everything saves in the browser, with JSON export and import for backups. Nothing leaves the browser.
- Unofficial. Each README and page footer carries a not-affiliated notice. No publisher or film logos, stills or trade dress.

3. Scope
--------

In scope for v1: shared plumbing (4), Sheets (5), Case File board (6), Voight-Kampff runner (7), Table screen (7), the data page and site hookup (9).

Out of scope for v1: crew or precinct sheets, combat resolution (the tools prompt and record; they do not play), full gear catalogues, adventure and event builders.

4. Shared plumbing
------------------

4.1 `tools/br-campaign.js`. Port of `ctgd-campaign.js` from the Coriolis repo: same API, `KEY = "br-campaign-v1"`, `FORMAT = "br-campaign/1"`. Entity kinds: `character`, `npc`, `case`, `clue`, `location`, `spinner`, `vk-test`. Named entities, stable ids, links, plain JSON-safe values, size limits, prototype-pollution guards, no network. Test: port of `tests/ctgd-campaign.test.mjs`.

4.2 `tools/br-dice.js`. Pure, seedable. Depends on section 8.1 to 8.2.

4.3 Naming. Folders and keys use the `br-` prefix. Storage keys do not collide with the Coriolis `ctth-*`, `ctgd-*` or `gd-*` keys.

5. Sheets (`tools/br-sheets/`)
------------------------------

Character, NPC and spinner sheets; A4 print; backup and import; writes to the campaign store. Generation from tables only with a pack imported. Sheet fields depend on section 8.3 to 8.5.

6. Case File board (`tools/br-case/`)
--------------------------------------

Cards (clue, suspect, location, lead, evidence), typed links, drag to arrange, SVG connections, a shift clock with an event log, links to campaign NPCs, locations and VK tests, export and import, a printable summary. Clock mechanics depend on section 8.6.

7. Voight-Kampff runner and Table screen
----------------------------------------

7.1 `tools/br-vk/`. Pick a subject, step through the questions, record each roll and reading, show the running result against the thresholds in section 8.7. Prompts come from the pack; without one, numbered slots. Saves a `vk-test` entity.

7.2 `tools/br-screen/`. Dice tray with history and push, Chinyen ledger per character, street and district generator (rolls and table ids on the page, words in the pack), reference panel filled only from the pack.

7.3 Not decided: where the Year Zero Engine's shared dice behaviour ends and this game's begins. Settle in 8.1.

6a. Private data files
---------------------

Held in the private `jonathanpay/blade-runner-rpg` repo under `Tools Data/`.

| File | Format | Read by |
|---|---|---|
| `br-sheets-tables.private.json` | `br-sheets-tables/1` | br-sheets |
| `br-case-data.private.json` | `br-case-data/1` | br-case |
| `br-vk-data.private.json` | `br-vk-data/1` | br-vk |
| `br-screen-data.private.json` | `br-screen-data/1` | br-screen |

Row shape, table ids and the import validator follow `tools/ctth-sheets/` and `tools/ctgd-delve/` in the Coriolis repo. The rules pass fixes the table ids once section 8 exists.

8. Verification table — TO BE FILLED IN BY THE RULES PASS
---------------------------------------------------------

Each row: the rule, its book section or page, and the numbers only. No wording.

| # | Item | Book ref | Settled value |
|---|---|---|---|
| 8.1 | Die sizes for ratings A to E, success threshold, what counts as a double success | | |
| 8.2 | Push: who may push, what it costs, how Humans and Replicants differ | | |
| 8.3 | Derived Health and Resolve | | |
| 8.4 | Promotion and Humanity Points: earned, spent, limits | | |
| 8.5 | Archetypes: attribute and skill steps, starting Chinyen | | |
| 8.6 | Shifts per day, case deadline expression, event-clock mechanics | | |
| 8.7 | VK procedure: question count, what each roll measures, thresholds, outcomes | | |
| 8.8 | Table ids, dice and ranges for every generator in 5 and 7.2 | | |

9. Milestones and release
-------------------------

M0b campaign store. M0c dice. M1 Sheets. M2 Case File. M3 VK. M4 Table screen. M5 `tools/br-data/` page and empty `br-data-template.json`, tag `v1.0.0`, and the site hookup in `jonathanpay.github.io`: `scripts/vendor-br-tools.sh`, `BLADE_RUNNER_TOOLS_REF` and a vendor step in `deploy.yml`, `.gitignore` entries, cards in the Tabletop Tools section of `tools/index.html`. One PR per milestone.
