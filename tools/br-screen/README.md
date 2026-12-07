# Table Screen

A table screen for the Blade Runner RPG. Plain HTML, CSS and JS; no build step.

- **Dice tray**: attribute and skill ratings (A to D), advantages, disadvantages and help, with the chance of a success. Push re-rolls every die that isn't a 1; humans push once, Replicants twice and always take stress; passive rolls cannot be pushed. Quick D6 to D12 buttons too. Uses `/tools/br-dice.js`.
- **Generators**: roll on any table in your data file. A row can send the roll on to another table (case theme → assignment) or ask for more rolls. Pin results to keep them in view.
- **Chinyen ledger**: a running balance per character shared by Sheets (it starts from the sheet's figure and can write the balance back), or a table purse.
- **Heat**: a 1 to 6 tracker for Replicant Rebellion; one click lets a Shift pass and drops it a step.
- **Roll log** and **quick reference** notes from your data file.
- Saved in your browser (`br-screen-v1`); back up and restore from the side panel.

## Data file (optional)

The page holds no book text. Import a JSON file in format `br-screen-data/1`: `tables` (`{ id: { title, group, dice, rows: [{ lo, hi, n, then?, again? }] } }`) and `reference` (`[{ title, text }]`). Rows should cover every number on the die; the tool tells you if they don't. `data/sample.json` shows the layout with invented words. Your real file lives in the private data repo.
