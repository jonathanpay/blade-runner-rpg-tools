# Blade Runner RPG tools

Browser-based prep and play tools for the *Blade Runner* tabletop RPG. Unofficial and unaffiliated — bring your own book. Everything runs in the browser, and what you save stays in it.

Published at https://jonathanpay.com/tools/ under the Tabletop Tools heading. This repository is the source; the site vendors a tagged release into its own `tools/` at build time, as it does for `jonathanpay/coriolis-tools`.

**Status: v1 built.** All four tools and the data page are in. The repository also holds the spec (`_notes/br-tools-prd.md`) and the private-data guard.

## The tools

| Path | What it does |
|---|---|
| `tools/br-sheets/` | Sheets. Editable, printable character, NPC and spinner sheets. |
| `tools/br-case/` | Case File board. Clues, suspects and locations linked on a board, with a Shift clock, and Heat and Cover for Replicant Rebellion. |
| `tools/br-vk/` | Voight-Kampff and Baseline runner. Both tests, the escalation track, and a record of each. |
| `tools/br-screen/` | Table screen. Dice tray with push, Chinyen ledger, Heat tracker and generators. |
| `tools/br-op/` | Operations. Roll a Replicant Rebellion operation, then run it Shift by Shift with Heat, Cover and events. |
| `tools/br-data/` | Not a tool: the page explaining the data files, with one empty template to fill in from your own books. |

### Shared

`tools/br-campaign.js` is the campaign store the tools share. `tools/br-dice.js` holds the dice logic. Pages load them with absolute paths (`/tools/br-campaign.js`), so they must be served from `/tools/`.

## Private data

Several tools read tables transcribed from the printed rulebook. **That data is never committed here, and no tool ships with a pack.** It lives in the private `jonathanpay/blade-runner-rpg` repository under `Tools Data/`, as `*.private.json`, and is imported in the browser, where it is held in that device's localStorage only. Nothing is fetched from the network.

A tool with no pack still works for editing, printing, backup and sharing a campaign; only generation is off, and it says so.

`tests/private-data.test.mjs` is the guard. It fails if a tracked file declares a book-derived format, if a tracked file is named `*.private.*`, or if `.gitignore` loses its `*.private.json` or `/private/` rule. When a tool gains a data file, add its format to `BOOK_FORMATS` there.

`_notes/br-tools-prd.md` is the spec. It names rules by section number and carries no rulebook text. Keep it that way.

## Tests

    node --test "tests/*.test.mjs"

Node 22 or later, no dependencies. Tests that check a real pack against the book skip unless the private data is to hand: set `BR_DATA` to the directory holding it, or keep a `blade-runner-rpg` clone beside this one.

## Releasing to the site

Commit, tag, push the tag, then bump `BLADE_RUNNER_TOOLS_REF` in the site's `deploy.yml`.

    git tag -a v1.0.0 -m "What changed"
    git push origin v1.0.0

This repository is public, so the site's workflow reads it with `github.token`; no secret is needed.
