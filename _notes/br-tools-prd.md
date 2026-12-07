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

8. Verification table (rules pass, 2026-12-07)
---------------------------------------------

Source: the user's transcription of the core rulebook, chapters 01 to 09. References are chapter numbers and headings in that transcription, not page numbers. Numbers and structure only. Words live in the private pack.

**Corrections to the plan.** Ratings run **A to D**, not A to E. There are **seven** archetypes in the chapter (the contents page says eight; see 8.9). Both change the earlier sketch of the dice and sheets tools.

| # | Item | Ref | Settled value |
|---|---|---|---|
| 8.1 | Rating to die | 02 Attributes; 03 Rolling Dice | A=D12, B=D10, C=D8, D=D6. Same map for attributes and skills. An unrated skill is D. |
| 8.1 | Success | 03 The Meaning of Success | A die showing 6 or more is one success; 10 or more (D10, D12 only) is two. Roll succeeds on 1 or more. 2 or more total successes is a critical success. Extra successes beyond that matter in combat only (+1 damage each). |
| 8.1 | Dice pool | 03 Rolling Dice | Two Base Dice: the attribute die and the skill die. Driving uses the vehicle's Maneuverability as its attribute. 13 core skills, 12 tied to one of four attributes. |
| 8.1 | Advantage | 03 Advantage and Disadvantage | Add a third die, the same type as the lower of the two. Disadvantage: remove the lower die (one die left). One advantage cancels one disadvantage; after cancelling, at most one of either counts. |
| 8.1 | Help | 03 Help from Others | Gives advantage, but the extra die is the helper's skill die (not their attribute die). Declared before rolling. |
| 8.1 | Opposed | 03 Opposed Rolls | Winner has more successes. Each opposing success cancels one of the active party's. Only the active party may push. A tie fails the active party in most cases; re-roll to break a tie that must be broken. |
| 8.1 | Key memory | 03 Key Memories | Once per session: advantage, and may be called after the first roll but before a push. Failing despite it (and pushing) costs 1 stress. |
| 8.2 | Push | 03 Pushing Your Roll | Re-roll every Base Die not showing a 1. A die already showing a success may be re-rolled too (D10/D12 for more). All dice count after, kept or re-rolled. Cannot revert. Active rolls only; no pushing passive rolls. |
| 8.2 | Push cost | 03 Pushing | 1 point per 1 on the Base Dice, counting 1s from the first roll. Damage if the roll was Strength or Agility; stress if Intelligence or Empathy. Broken from this takes effect after the action resolves. |
| 8.2 | Human vs Replicant | 03 Replicants | Humans push once. Replicants push twice and always take stress, never damage, from pushing. |
| 8.2 | Probabilities | 03 Chance of Success | Tables of initial and pushed odds exist for every pair of die sizes, for test cases. Transcribed values go in the private checks, not here. |
| 8.2 | D3 | 01 Rolling Dice | Roll D6, halve, round up. |
| 8.3 | Health | 02 Health and Resolve | ceil((Strength die size + Agility die size) / 4). Replicant: +2. |
| 8.3 | Resolve | 02 Health and Resolve | ceil((Intelligence die size + Empathy die size) / 4). Replicant: -2. |
| 8.3 | **Conflict** | 04 Damage and Health; Stress and Resolve | Chapter 04 of the transcription says Health equals the Strength score and Resolve equals the Empathy score, and describes a different stress roll and Broken effects. It contradicts chapter 02. The tools use chapter 02 and the user should check chapter 04 against the printed book. |
| 8.3 | Attribute range | 02 Attributes | A to D, starting at C in all four. Key attribute must end at B or higher. Dropping one C to D buys one extra increase. Replicants get one extra increase, which must go on Strength or Agility. |
| 8.3 | Skills | 02 Skills | Start at D. Key skills (3 per archetype) must end at C or higher. |
| 8.3 | Downtime | 02 Downtime; 09 | One Shift of Downtime is needed after three Shifts of investigation, or stress starts. Downtime heals damage and stress. A Case File allows about 2 to 4 Downtime Shifts. Downtime event table is a D8. |
| 8.4 | Years on the force | 02 Years on the Force | D12 table, four bands. Rookie (1-2): +4 attribute increases, +8 skill increases, 0 specialties, Promotion D3, Chinyen -1. Seasoned (3-6): +3, +10, 1, D6, 0. Veteran (7-10): +2, +12, 2, D8, +1. Old-Timer (11-12): +1, +14, 3, D10, +2. Replicants are always Rookies, with one less starting Promotion and Chinyen, minimum 0. |
| 8.4 | Promotion | 02 Promotion Points | Starting amount from the band. Five or more in one session earns a distinction. A specialty costs 5. May swap one Promotion for one Chinyen per Case File with a Connections roll. Losing one on misconduct needs a Connections roll to avoid disciplinary action. |
| 8.4 | Humanity | 02 Humanity Points | Awarded for using or touching the key memory, touching the key relationship, or (Replicants) failing a Baseline Test. Skill increase cost: D to C 5, C to B 10, B to A 15. One step at a time, in a Downtime Shift. Attributes cannot be raised. |
| 8.5 | Archetypes | 02 Archetypes | Seven. Each has one key attribute, three key skills and a Chinyen die (D6, D8, D10 or D12). Human/Replicant archetype D12 table. Details in the private pack. |
| 8.5 | Chinyen | 02 Chinyen Points | Starting Chinyen is the archetype's die plus the years-band modifier. Big purchases cost Chinyen Points plus a Connections roll. |
| 8.6 | Time | 01; 09 Tracking Time | Four Shifts a day (Morning, Day, Evening, Night). Each PC visits one Location per Shift. |
| 8.6 | Countdown | 09 The Countdown | About 5 events per Case File, each tied to a Shift. The pace is adjusted for group size. The GM may move them. |
| 8.7 | Voight-Kampff | 08 Voight-Kampff Machine | An opposed roll over one Shift: Blade Runner rolls Insight, the subject rolls Manipulation with disadvantage. A win identifies the subject; a tie or a loss is inconclusive and the test is repeated. **The transcription says Nexus-9 models cannot be told this way and need a Baseline Test.** |
| 8.7 | Baseline Test | 08 Baseline Test; 02 | Insight roll. Pass: no action. First failure: warning. Second: Recalibration (all stress healed, max Resolve -1). Third: flagged for retirement. A pass after a first or second failure resets the track. A failure gives the Replicant player a Humanity Point. Required at 0 Promotion Points or when the Case File says so. Takes one Shift. |
| 8.8 | Generators | 01 to 09 | Table ids and dice are settled when the sheets and screen tools are specified. The ones seen: archetype (D12), years (D12), Downtime event (D8), specialty and appearance and name per archetype (D3). Word lists go in the private pack. |
| 8.9 | **Open** | 00 vs 02 | Contents page says eight archetypes plus a Replicant track; chapter 02 has seven, with the Doxie reserved for Replicants. Treat as seven. |

Questions for the user are listed in the PR description.

9. Milestones and release
-------------------------

M0b campaign store. M0c dice. M1 Sheets. M2 Case File. M3 VK. M4 Table screen. M5 `tools/br-data/` page and empty `br-data-template.json`, tag `v1.0.0`, and the site hookup in `jonathanpay.github.io`: `scripts/vendor-br-tools.sh`, `BLADE_RUNNER_TOOLS_REF` and a vendor step in `deploy.yml`, `.gitignore` entries, cards in the Tabletop Tools section of `tools/index.html`. One PR per milestone.
