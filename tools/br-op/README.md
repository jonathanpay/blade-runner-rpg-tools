# Operations

A companion for Replicant Rebellion operations in the Blade Runner RPG. Plain HTML, CSS and JS; no build step.

- **Set-up**: roll the Operation theme (D6; 5 or 6 rolls twice and combines two different themes), a hook (D8) for each theme, and the activation (D10), which sets how much preparation the crew gets. Reroll the theme and hooks, a single hook, or the activation.
- **Run**: Day and Shift counter (four Shifts a day), a Heat meter (1 to 6, one step lower each Shift), crime buttons that raise Heat, and Downtime once three investigation Shifts have passed. The Shift button says when a new day begins, as Cover needs a maintenance Shift a day.
- **Events**: Operation Event (D6; a 6 raises Heat by one), Cover Event (D8; a 6 drops Cover one step, for the crew member you pick), and the Downtime Events (D10, home or street). Every roll goes in the log.
- **Crew and Cover**: add Rebellion characters from the campaign and move their Cover Status along Secure, Marked, Flagged, Compromised, Redacted. The change is written to the character sheet's Cover Status.
- **Campaign**: *Share with the campaign* lists the operation as a case (Heat, Cover, Shift) for the other tools.
- Saved in your browser (`br-op-v1`); back up and restore from the side panel.

## Words

The page holds the dice and the arithmetic only. It reads the data files you imported elsewhere, and works without them (it then names the table to roll on in your book):

- **Table Screen data** (`br-screen-data/1`): the text for the theme hooks, activation, events and Downtime tables. Table ids are in `model.js` (`TABLE`, `hookTable`).
- **Case File data** (`br-case-data/1`): what each Heat level means, and the crime table.

Hook text is copied into the operation when you roll, so you can edit it. Nothing here has its own data file format.

## Assumptions

- A theme result of 5 or 6 rolls twice; a second roll that lands on 5 or 6 is rolled again, and the two themes are made different, so a combined operation has two themes.
- A Cover Event applies to the crew member chosen beside the button, or to the operation's shared Cover if none is chosen.

Rules numbers are in PRD section 8.10.
