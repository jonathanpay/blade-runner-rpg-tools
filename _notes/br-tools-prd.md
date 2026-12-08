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

2a. Look
--------

Decided 2026-12-07 from page spreads the user supplied (not stored in the repo). Two themes on the existing theme switch, both light-on-dark:

- **Amber:** tan and orange accents on near-black. Default.
- **Cyan:** blue accents on near-black.

Keep from the spreads: dark ground, thin ruled panels with a small tracked-caps label, tables as ruled rows with the die in the first column, a narrow top strip for navigation. Do not copy: the illustrations, logos, film imagery, the publisher's type or exact colours, or page furniture such as the chapter tab strip. Fonts come from Google Fonts and are chosen to suit, not to match. Print stays black on white (A4), as in the Coriolis sheets.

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

7.2a `tools/br-op/`. Replicant Rebellion operation companion: roll the theme (8.10), a hook per theme and the activation, then run the operation with the shift clock, Heat, Operation, Cover and Downtime event rolls, and per-character Cover Status written back to the sheet. Built on the `br-case` model; words from the table screen and case data files, none of its own.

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
| 8.3 | Decided | 04; user, 2026-12-07 | Chapter 04 of the transcription disagrees with chapter 02 (it equates Health and Resolve with a single attribute). The user decided: **use chapter 02.** Replicant Rebellion ch. 02 gives the same formula. |
| 8.3 | Attribute range | 02 Attributes | A to D, starting at C in all four. Key attribute must end at B or higher. Dropping one C to D buys one extra increase. Replicants get one extra increase, which must go on Strength or Agility. |
| 8.3 | Skills | 02 Skills | Start at D. Key skills (3 per archetype) must end at C or higher. |
| 8.3 | Downtime | 02 Downtime; 09 | One Shift of Downtime is needed after three Shifts of investigation, or stress starts. Downtime heals damage and stress. A Case File allows about 2 to 4 Downtime Shifts. Downtime event table is a D8. |
| 8.3 | Stress (printed p. 74) | 04 Stress and Resolve, from the page spread | Stress is suffered by pushing an Intelligence or Empathy roll (1 per 1 rolled; Replicants also when pushing Strength or Agility), by going over three Shifts without Downtime, and from stressful events with a Stress Factor of 1 to 3 (3+ for the most extreme). For an event: roll Insight (not an action); each success removes one point of the factor; a push risks more. Stress at or above Resolve means Broken by Stress: roll one die of the Empathy rating on the critical stress table for the character's kind (human or Replicant). **This replaces the transcription's chapter 04 stress rules.** The Stress Factor list and tables go in the private pack. |
| 8.3 | Downtime events (printed p. 77) | 09 Downtime | D8, two columns (home, street). 1-2 nothing; 3 to 8 are events. Confirms 8.3. |
| 8.4 | Years on the force | 02 Years on the Force | D12 table, four bands. Rookie (1-2): +4 attribute increases, +8 skill increases, 0 specialties, Promotion D3, Chinyen -1. Seasoned (3-6): +3, +10, 1, D6, 0. Veteran (7-10): +2, +12, 2, D8, +1. Old-Timer (11-12): +1, +14, 3, D10, +2. Replicants are always Rookies, with one less starting Promotion and Chinyen, minimum 0. |
| 8.4 | Promotion | 02 Promotion Points | Starting amount from the band. Three or more in one session earns a distinction (the printed page; the transcription said five). A specialty costs 5. May swap one Promotion for one Chinyen per Case File with a Connections roll. Losing one on misconduct needs a Connections roll to avoid disciplinary action. |
| 8.4 | Humanity | 02 Humanity Points | Awarded for using or touching the key memory, touching the key relationship, or (Replicants) failing a Baseline Test. Skill increase cost: D to C 5, C to B 10, B to A 15. One step at a time, in a Downtime Shift. Attributes cannot be raised. |
| 8.5 | Archetypes | 02 Archetypes | Seven. Each has one key attribute, three key skills and a Chinyen die (D6, D8, D10 or D12). Human/Replicant archetype D12 table. Details in the private pack. |
| 8.5 | Chinyen | 02 Chinyen Points | Starting Chinyen is the archetype's die plus the years-band modifier. Big purchases cost Chinyen Points plus a Connections roll. |
| 8.6 | Time | 01; 09 Tracking Time | Four Shifts a day (Morning, Day, Evening, Night). Each PC visits one Location per Shift. |
| 8.6 | Countdown | 09 The Countdown | About 5 events per Case File, each tied to a Shift. The pace is adjusted for group size. The GM may move them. |
| 8.7 | Voight-Kampff mode | 08 Voight-Kampff Machine | An opposed roll over one Shift: Blade Runner rolls Insight, the subject rolls Manipulation with disadvantage. A win identifies the subject; a tie or a loss is inconclusive and the test is repeated. The core text says Nexus-9 models need a Baseline Test instead. |
| 8.7 | Baseline mode | 08 Baseline Test; 02 | Insight roll. Pass: no action. First failure: warning. Second: Recalibration (all stress healed, max Resolve -1). Third: flagged for retirement. A pass after a first or second failure resets the track. A failure gives the Replicant player a Humanity Point. Required at 0 Promotion Points or when the Case File says so. Takes one Shift. |
| 8.8 | Generators | 01 to 09 | Table ids and dice are settled when the sheets and screen tools are specified. The ones seen: archetype (D12), years (D12), Downtime event (D8), specialty and appearance and name per archetype (D3). Word lists go in the private pack. |
| 8.9 | Archetype count | 00 vs 02 | Contents page says eight (with a Replicant track); chapter 02 has seven, the Doxie reserved for Replicants. Seven. Replicant Rebellion adds its own six (8.10). |
| 8.10 | Rebellion origin | Replicant Rebellion 02 Human or Replicant | D6: 1-2 Human, 3-4 N-8, 5-6 N-9. Attribute increases +2 / +4 / +5; skill increases +12 / +10 / +8; specialties 2 / 1 / 0; Chinyen +1 / -2 / -1. N-8 and N-9 put at least one attribute increase in Strength or Agility. No years-on-the-force band. |
| 8.10 | Rebellion Health/Resolve | RR 02 Health and Resolve | Same formula as 8.3. Bonus: N-9 +2 Health and -2 Resolve; N-8 +1 and -1; Human none. |
| 8.10 | Rebellion archetypes | RR 02 Archetypes | Six, one D10 table per origin class. Doctor is human only and Siren replicant only. Each has one key attribute, three key skills and a Chinyen die (D6, D8, D10 or D12). Words in the private pack. |
| 8.10 | Rebel and Cover Points | RR 02 | Replace Promotion and Humanity. Rebel Points buy skill increases at 5 / 10 / 15, Downtime only; attributes cannot rise. Cover Points buy a specialty at 5 and a Shift of training. A Cover Point is lost when cover is degraded or the handler is called during an Operation. |
| 8.10 | Cover Status | RR 03 Cover Status | Five states in order: Secure, Marked, Flagged, Compromised, Redacted. Start Secure. One Shift a day to maintain, or it drops one step. Improve one step by laying low a full day (four Shifts), by key relationship (Manipulation roll), or by handler (a Cover Point). Compromised means Off-Grid. |
| 8.10 | Heat | RR 03 Heat | Scale 1 to 6, visible to all. Falls one step per Shift unless something raises it; never above 6. Increases from a crime table, +0 to +4 in five bands. Level effects and the crime list are in the private pack. |
| 8.10 | Rebellion generators | RR 04 | Activation Scenes D10, Operation Events D6, Downtime Events D10 (home and street columns), Cover Events D8, Operation Theme D6. Read for `br-op`: see the next four rows. |
| 8.10 | Operation theme | RR 04 Creating Operations | D6: 1 to 4 pick one of four themes in order; 5 or 6 roll twice and combine. Each theme has its own D8 hook table. |
| 8.10 | Activation | RR 04 Activation Scenes | D10 sets preparation time: 1-2 early (more time), 3-6 standard, 7-9 under pressure (limited), 10 emergency (none). |
| 8.10 | Event effects | RR 04 Operation Events, Cover Events | Operation Event 6 raises Heat by 1. Cover Event 6 drops Cover Status one step. Other rows are words only. |
| 8.10 | Downtime | RR 04 Downtime | Taken between Operations; D10 Downtime Events in a home and a street column. |

**Decision: VK and Baseline are one tool, two modes.** The user treats them as the same family of test; the books describe two procedures (core ch. 08, and the adventures list "subjected to a Voight-Kampff test" apart from "failed a Baseline Test"). `br-vk` has a VK mode and a Baseline mode and saves either as a `vk-test` entity with a `mode` field.

**Decision: ruleset switch.** Every character and case carries `ruleset`: `core` or `rebellion`. See 8.10.

9. Milestones and release
-------------------------

M0b campaign store. M0c dice. M1 Sheets. M2 Case File. M3 VK. M4 Table screen. M5 `tools/br-data/` page and empty `br-data-template.json`, tag `v1.0.0`, and the site hookup in `jonathanpay.github.io`: `scripts/vendor-br-tools.sh`, `BLADE_RUNNER_TOOLS_REF` and a vendor step in `deploy.yml`, `.gitignore` entries, cards in the Tabletop Tools section of `tools/index.html`. One PR per milestone.

Status: M0b to M4 are built and merged. M6 (`br-op`, the Operation companion) follows v1.0.0. M5, part one: `tools/br-data/` explains the four data formats and carries `br-data-template.json`, a single file with one blank section per format (the guard checks every string in it is empty apart from format names, dice, chain ids and the page's own Cover Status names). Not in v1: the core main-NPC generator and per-sector location tables, a Voight-Kampff private pack, and the Case File reading Heat from the Table Screen.
