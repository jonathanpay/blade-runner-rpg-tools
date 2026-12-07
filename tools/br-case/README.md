# Case File

A case board for the Blade Runner RPG. Plain HTML, CSS and JS; no build step.

- **Cards**: clue, suspect, location, lead and evidence. Drag by the header; link two cards with *Link* then *Link here*. Links are also listed below the board, so they work without a pointer.
- **Shift clock**: four Shifts a day. Count investigation Shifts; Downtime is flagged after three. Set a deadline in total Shifts or days.
- **Replicant Rebellion cases**: a Heat meter (1 to 6, falls one a Shift) and Cover Status (Secure to Redacted).
- **Campaign**: share a case, and add characters, NPCs, locations, clues and VK tests from the other tools as linked cards (`/tools/br-campaign.js`).
- **Summary**: a plain-text case summary to read, download or print.
- Saved in your browser (`br-case-v1`). Back up and restore from the side panel.

## Data file (optional)

The page holds no book text. To see what each Heat level does, a crime table and Cover notes, import a JSON file in format `br-case-data/1` (`heat`, `heatIncrease`, `coverStatus`). `data/sample.json` shows the layout with invented words. Your real file stays in the private data repo.
